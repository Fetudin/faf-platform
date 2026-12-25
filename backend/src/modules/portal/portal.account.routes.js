// Mounted inside portal.routes.js AFTER authenticate + portalOnly, so req.user and req.dist are always set
// and every query below is filtered by the logged-in distributor (never by anything in the request).
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authorize } = require('../../middleware/auth');
const { idParam, pagingShape, emailSchema, passwordSchema, phoneSchema } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { DISTRIBUTOR_ROLE } = require('../../config/modules');
const { record } = require('../audit/audit.service');

const MAX_TEAM = 10;
const pretty = (s) => String(s || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/* ---------------------------- payment history ---------------------------- */
router.get('/payments', validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { status: 'COMPLETED', invoice: { distributorId: req.dist.id } };
  const [total, rows] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where, orderBy: { paidAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { invoice: { select: { number: true } } },
    }),
  ]);
  res.json({
    data: rows.map((p) => ({ id: p.id, paidAt: p.paidAt, invoice: p.invoice.number, amount: num(p.amount), method: p.method, reference: p.reference })),
    meta: pageMeta(total, paging),
  });
}));

/* --------------------------- account statement --------------------------- */
// Debit = invoice issued, credit = payment received. Balance > 0 means the distributor owes money.
router.get('/statement', validate({ query: z.object({ from: z.coerce.date().optional() }) }), asyncHandler(async (req, res) => {
  const [inv, pay] = await Promise.all([
    prisma.invoice.findMany({
      where: { distributorId: req.dist.id, status: { notIn: ['DRAFT', 'VOID'] } },
      select: { number: true, issueDate: true, total: true },
    }),
    prisma.payment.findMany({
      where: { status: 'COMPLETED', invoice: { distributorId: req.dist.id, status: { not: 'VOID' } } },
      select: { amount: true, method: true, reference: true, paidAt: true, invoice: { select: { number: true } } },
    }),
  ]);
  const all = [
    ...inv.map((i) => ({ date: i.issueDate, text: `Invoice ${i.number}`, debit: num(i.total), credit: 0 })),
    ...pay.map((p) => ({
      date: p.paidAt, text: `Payment for ${p.invoice.number} (${pretty(p.method)})${p.reference ? ' ref ' + p.reference : ''}`,
      debit: 0, credit: num(p.amount),
    })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date));

  let bal = 0;
  all.forEach((r) => { bal = r2(bal + r.debit - r.credit); r.balance = bal; });

  const from = req.query.from || null;
  let opening = 0;
  let rows = all;
  if (from) {
    const before = all.filter((r) => new Date(r.date) < from);
    opening = before.length ? before[before.length - 1].balance : 0;
    rows = all.filter((r) => new Date(r.date) >= from);
  }
  res.json({ data: { opening, closing: bal, rows } });
}));

/* ----------------------------- company profile ----------------------------- */
router.get('/profile', asyncHandler(async (req, res) => {
  const d = req.dist;
  res.json({
    data: {
      code: d.code, name: d.name, tin: d.tin, email: d.email, region: d.region,
      contactName: d.contactName, phone: d.phone, address: d.address, city: d.city,
      tier: d.tier ? d.tier.name : null, creditLimit: num(d.creditLimit),
    },
  });
}));

const profileBody = z.object({
  contactName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  address: z.string().trim().max(250).optional(),
  city: z.string().trim().max(80).optional(),
});
// Only these four fields can be changed from the portal. Name, TIN, tier and credit limit stay with FAF staff.
router.patch('/profile', authorize('portal', 'EDIT'), validate({ body: profileBody }), asyncHandler(async (req, res) => {
  if (!Object.keys(req.body).length) throw ApiError.badRequest('Nothing to update');
  const d = req.dist;
  const before = { contactName: d.contactName, phone: d.phone, address: d.address, city: d.city };
  await prisma.distributor.update({ where: { id: d.id }, data: req.body });
  await record(req, { action: 'PORTAL_PROFILE', entity: 'Distributor', entityId: d.id, before, after: req.body });
  res.json({ data: { ok: true } });
}));

/* ---------------------------------- team ---------------------------------- */
router.get('/team', asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { distributorId: req.dist.id, deletedAt: null }, orderBy: { createdAt: 'asc' },
    select: { id: true, fullName: true, email: true, isActive: true, lastLoginAt: true },
  });
  res.json({ data: users.map((u) => ({ ...u, you: u.id === req.user.id })), meta: { max: MAX_TEAM } });
}));

const teamBody = z.object({ fullName: z.string().trim().min(2).max(120), email: emailSchema, password: passwordSchema });
router.post('/team', authorize('portal', 'CREATE'), validate({ body: teamBody }), asyncHandler(async (req, res) => {
  const b = req.body;
  const count = await prisma.user.count({ where: { distributorId: req.dist.id, deletedAt: null } });
  if (count >= MAX_TEAM) throw ApiError.badRequest(`A distributor account can have at most ${MAX_TEAM} users`);
  const role = await prisma.role.findUnique({ where: { name: DISTRIBUTOR_ROLE } });
  if (!role) throw new ApiError(500, 'The Distributor role is missing. Please contact FAF.', 'MISSING_ROLE');
  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: b.email, fullName: b.fullName, passwordHash: await bcrypt.hash(b.password, 12),
        type: 'DISTRIBUTOR', distributorId: req.dist.id, roles: { create: [{ roleId: role.id }] },
      },
      select: { id: true, email: true },
    });
  } catch (e) {
    if (e.code === 'P2002') throw ApiError.badRequest('An account with this email already exists');
    throw e;
  }
  await record(req, { action: 'PORTAL_TEAM_ADD', entity: 'User', entityId: user.id, after: { email: user.email } });
  res.status(201).json({ data: { id: user.id } });
}));

router.post('/team/:id/toggle-active', authorize('portal', 'EDIT'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw ApiError.badRequest('You cannot disable your own account');
  const t = await prisma.user.findFirst({ where: { id: req.params.id, distributorId: req.dist.id, deletedAt: null } });
  if (!t) throw ApiError.notFound('User not found');
  const u = await prisma.user.update({ where: { id: t.id }, data: { isActive: !t.isActive }, select: { id: true, isActive: true } });
  await record(req, { action: u.isActive ? 'PORTAL_TEAM_ENABLE' : 'PORTAL_TEAM_DISABLE', entity: 'User', entityId: t.id });
  res.json({ data: u });
}));

module.exports = router;