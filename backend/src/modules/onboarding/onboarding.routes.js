const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const env = require('../../config/env');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const { uuid, money } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { sha256, randomToken } = require('../../utils/crypto');
const { record } = require('../audit/audit.service');
const { DISTRIBUTOR_ROLE } = require('../../config/modules');
const { sendMail } = require('../jobs/mailer');

router.use(authenticate);

// Approve a website application: creates the distributor, its login, and a set-password link (emailed by the worker)
router.post('/applications/:id/approve', authorize('distributors', 'APPROVE'), validate({ params: idParam, body: z.object({ tierId: uuid.optional(), creditLimit: money.default(0) }) }), asyncHandler(async (req, res) => {
  const app = await prisma.distributorApplication.findUnique({ where: { id: req.params.id } });
  if (!app) throw ApiError.notFound('Application not found');
  if (app.status === 'APPROVED') throw ApiError.badRequest('This application is already approved');
  const email = app.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw ApiError.conflict('A user with this email already exists');
  const role = await prisma.role.findUnique({ where: { name: DISTRIBUTOR_ROLE } });
  if (!role) throw new ApiError(500, 'Distributor role missing. Run the seed.');
  const tier = req.body.tierId ? await prisma.priceTier.findUnique({ where: { id: req.body.tierId } }) : await prisma.priceTier.findUnique({ where: { name: 'Standard' } });
  const token = randomToken();
  const link = `${env.CLIENT_URL.split(',')[0].trim()}/reset-password?token=${token}`;

  const result = await createWithNumber({ prefix: 'DST', model: 'distributor', field: 'code', year: false, pad: 3 }, (code) => transact(async (tx) => {
    const d = await tx.distributor.create({ data: { code, name: app.companyName, tin: app.tin, contactName: app.contactName, phone: app.phone, email, region: app.region, tierId: tier ? tier.id : null, creditLimit: req.body.creditLimit } });
    const u = await tx.user.create({ data: { email, fullName: app.contactName, type: 'DISTRIBUTOR', distributorId: d.id, passwordHash: await bcrypt.hash(randomToken(), 12), roles: { create: [{ roleId: role.id }] } } });
    await tx.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 86400000) } });
    await tx.distributorApplication.update({ where: { id: app.id }, data: { status: 'APPROVED', reviewedById: req.user.id } });
    return d;
  }));
  if (env.NODE_ENV !== 'production') console.log('[DEV] Distributor set-password link:', link);
  await record(req, { action: 'APPROVE_APPLICATION', entity: 'DistributorApplication', entityId: app.id, after: { distributor: result.code } });
  // Send the email now (nothing runs the queue every minute online). The same text is returned so the approver can send it by SMS.
  const base = env.CLIENT_URL.split(',')[0].trim();
  const text = `Hello ${app.contactName}, your FAF distributor account is approved.\nDistributor ID: ${result.code}\nLogin: ${result.code} or ${email}\nSet your password (valid 7 days): ${link}\nThen log in: ${base}/login`;
  const mail = { to: email, subject: 'Your FAF distributor account', text };
  let emailed = false;
  if (process.env.SMTP_HOST) {
    try { await sendMail(mail); emailed = true; } catch (e) { console.error('Approval email failed:', e.message); }
  }
  res.status(201).json({ data: { distributorId: result.id, code: result.code, email, share: { text, emailed, phone: app.phone, email, subject: mail.subject } } });
}));

const { parsePagination, pageMeta } = require('../../utils/pagination');
const { pagingShape } = require('../../utils/schemas');
const AS = ['NEW', 'REVIEWING', 'SHORTLISTED', 'APPROVED', 'REJECTED', 'HIRED'];

router.get('/applications', authorize('distributors', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(AS).optional() }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = req.query.status ? { status: req.query.status } : {};
  const [total, rows] = await Promise.all([
    prisma.distributorApplication.count({ where }),
    prisma.distributorApplication.findMany({ where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows, meta: pageMeta(total, paging) });
}));

router.post('/applications/:id/reject', authorize('distributors', 'APPROVE'), validate({ params: idParam, body: z.object({ comment: z.string().trim().max(500).optional() }) }), asyncHandler(async (req, res) => {
  const a = await prisma.distributorApplication.findUnique({ where: { id: req.params.id } });
  if (!a) throw ApiError.notFound('Application not found');
  if (a.status === 'APPROVED') throw ApiError.badRequest('This application is already approved');
  await prisma.distributorApplication.update({ where: { id: a.id }, data: { status: 'REJECTED', reviewedById: req.user.id, decisionNote: req.body.comment || null } });
  await record(req, { action: 'REJECT_APPLICATION', entity: 'DistributorApplication', entityId: a.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}));
module.exports = router;