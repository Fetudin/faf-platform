const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { str, optStr } = require('../../utils/zodx');
const { record } = require('../audit/audit.service');
const { notifyDistributor } = require('../notifications/notify.service');

router.use(authenticate);
const A = authorize;
const inc = { distributor: { select: { name: true, code: true } }, createdBy: { select: { fullName: true } }, assignedTo: { select: { fullName: true } } };
const shape = (r) => ({
  id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject, body: r.body, createdAt: r.createdAt, updatedAt: r.updatedAt,
  distributor: r.distributor && r.distributor.name, code: r.distributor && r.distributor.code, by: r.createdBy.fullName, assignedTo: r.assignedTo && r.assignedTo.fullName, attachments: (r.payload && r.payload.attachments) || [],
});
const base = { distributorId: { not: null } };

router.get('/', A('requests', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED']).optional(), type: z.enum(['NEW_ORDER', 'RETURN', 'COMPLAINT', 'PRICE_QUOTE', 'SAMPLE', 'SUPPORT']).optional(), search: str(60).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = { ...base, ...(q.status ? { status: q.status } : {}), ...(q.type ? { type: q.type } : {}), ...(q.search ? { OR: [{ number: { contains: q.search, mode: 'insensitive' } }, { subject: { contains: q.search, mode: 'insensitive' } }] } : {}) };
  const [total, rows] = await Promise.all([prisma.request.count({ where }), prisma.request.findMany({ where, include: inc, orderBy: { updatedAt: 'desc' }, skip: paging.skip, take: paging.limit })]);
  res.json({ data: rows.map(shape), meta: pageMeta(total, paging) });
}));
router.get('/:id', A('requests', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const r = await prisma.request.findFirst({ where: { id: req.params.id, ...base }, include: { ...inc, messages: { include: { author: { select: { fullName: true, type: true } } }, orderBy: { createdAt: 'asc' } } } });
  if (!r) throw ApiError.notFound('Request not found');
  res.json({ data: { ...shape(r), messages: r.messages.map((m) => ({ id: m.id, by: m.author.fullName, fromStaff: m.author.type === 'STAFF', body: m.body, createdAt: m.createdAt })) } });
}));

async function load(req) {
  const r = await prisma.request.findFirst({ where: { id: req.params.id, ...base } });
  if (!r) throw ApiError.notFound('Request not found');
  return r;
}
router.post('/:id/assign', A('requests', 'EDIT'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const r = await load(req);
  await prisma.request.update({ where: { id: r.id }, data: { assignedToId: req.user.id, status: r.status === 'OPEN' ? 'IN_REVIEW' : r.status } });
  await record(req, { action: 'ASSIGN', entity: 'Request', entityId: r.id });
  res.json({ data: { ok: true } });
}));
router.post('/:id/reply', A('requests', 'EDIT'), validate({ params: idParam, body: z.object({ body: str(3000, 1) }) }), asyncHandler(async (req, res) => {
  const r = await load(req);
  if (r.status === 'CLOSED') throw ApiError.badRequest('This request is closed');
  await prisma.$transaction([
    prisma.requestMessage.create({ data: { requestId: r.id, authorId: req.user.id, body: req.body.body } }),
    prisma.request.update({ where: { id: r.id }, data: { assignedToId: r.assignedToId || req.user.id, status: r.status === 'OPEN' ? 'IN_REVIEW' : r.status } }),
  ]);
  await notifyDistributor(r.distributorId, { title: `Reply on ${r.number}`, body: req.body.body.slice(0, 80), link: '/app/portal/requests' });
  res.status(201).json({ data: { ok: true } });
}));
async function decide(req, res, status) {
  const r = await load(req);
  if (['CLOSED', 'APPROVED', 'REJECTED'].includes(r.status)) throw ApiError.badRequest(`This request is already ${r.status}`);
  await prisma.$transaction([
    prisma.request.update({ where: { id: r.id }, data: { status, assignedToId: r.assignedToId || req.user.id } }),
    ...(req.body.comment ? [prisma.requestMessage.create({ data: { requestId: r.id, authorId: req.user.id, body: req.body.comment } })] : []),
  ]);
  await notifyDistributor(r.distributorId, { title: `Request ${r.number}: ${status.toLowerCase()}`, body: req.body.comment || r.subject, link: '/app/portal/requests' });
  await record(req, { action: status, entity: 'Request', entityId: r.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}
const cm = z.object({ comment: optStr(500) });
router.post('/:id/approve', A('requests', 'APPROVE'), validate({ params: idParam, body: cm }), asyncHandler((req, res) => decide(req, res, 'APPROVED')));
router.post('/:id/reject', A('requests', 'APPROVE'), validate({ params: idParam, body: cm }), asyncHandler((req, res) => decide(req, res, 'REJECTED')));
router.post('/:id/close', A('requests', 'EDIT'), validate({ params: idParam, body: cm }), asyncHandler((req, res) => decide(req, res, 'CLOSED')));

module.exports = router;