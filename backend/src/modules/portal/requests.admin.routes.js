const router = require('express').Router();
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const validate = require('../../middleware/validate');
const { authenticate, authorize, can } = require('../../middleware/auth');
const { idParam } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { record } = require('../audit/audit.service');
const { notifyDistributor } = require('../notifications/notify.service');
const v = require('./portal.validator');

router.use(authenticate);

router.get('/', authorize('requests', 'VIEW'), validate({ query: v.adminQuery }), asyncHandler(async (req, res) => {
  const q = req.query;
  const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) {
    where.OR = [
      { number: { contains: q.search, mode: 'insensitive' } },
      { subject: { contains: q.search, mode: 'insensitive' } },
      { distributor: { name: { contains: q.search, mode: 'insensitive' } } },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.request.count({ where }),
    prisma.request.findMany({
      where, orderBy: { updatedAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: {
        distributor: { select: { code: true, name: true } },
        assignedTo: { select: { fullName: true } },
        _count: { select: { messages: true } },
      },
    }),
  ]);
  res.json({
    data: rows.map((r) => ({
      id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject,
      distributor: r.distributor, assignedTo: r.assignedTo ? r.assignedTo.fullName : null,
      messages: r._count.messages, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })),
    meta: pageMeta(total, paging),
  });
}));

router.get('/:id', authorize('requests', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const r = await prisma.request.findUnique({
    where: { id: req.params.id },
    include: {
      distributor: { select: { code: true, name: true } },
      createdBy: { select: { fullName: true } },
      messages: { orderBy: { createdAt: 'asc' }, include: { author: { select: { fullName: true, type: true } } } },
    },
  });
  if (!r) throw ApiError.notFound('Request not found');
  res.json({
    data: {
      id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject, orderId: r.orderId,
      distributor: r.distributor, createdAt: r.createdAt,
      first: { body: r.body, at: r.createdAt, who: r.createdBy ? r.createdBy.fullName : '-', side: 'distributor' },
      messages: r.messages.map((m) => ({
        id: m.id, body: m.body, at: m.createdAt, who: m.author.fullName,
        side: m.author.type === 'DISTRIBUTOR' ? 'distributor' : 'staff',
      })),
    },
  });
}));

router.post('/:id/messages', authorize('requests', 'EDIT'), validate({ params: idParam, body: v.message }), asyncHandler(async (req, res) => {
  const r = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Request not found');
  if (r.status === 'CLOSED') throw ApiError.badRequest('This request is closed');
  await transact(async (tx) => {
    await tx.requestMessage.create({ data: { requestId: r.id, authorId: req.user.id, body: req.body.body } });
    await tx.request.update({
      where: { id: r.id },
      data: { ...(r.status === 'OPEN' ? { status: 'IN_REVIEW' } : {}), ...(r.assignedToId ? {} : { assignedToId: req.user.id }) },
    });
  });
  await notifyDistributor(r.distributorId, { title: `New reply on ${r.number}`, body: req.body.body.slice(0, 120), link: '/app/portal/requests' });
  await record(req, { action: 'REPLY', entity: 'Request', entityId: r.id, after: { number: r.number } });
  res.status(201).json({ data: { ok: true } });
}));

router.post('/:id/status', authorize('requests', 'EDIT'), validate({ params: idParam, body: v.adminStatus }), asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  const r = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Request not found');
  if (r.status === 'CLOSED') throw ApiError.badRequest('This request is already closed');
  if ((status === 'APPROVED' || status === 'REJECTED') && !can(req.user, 'requests', 'APPROVE')) {
    throw ApiError.forbidden('You need approval permission to approve or reject requests');
  }
  await transact(async (tx) => {
    await tx.request.update({ where: { id: r.id }, data: { status, ...(r.assignedToId ? {} : { assignedToId: req.user.id }) } });
    if (note) await tx.requestMessage.create({ data: { requestId: r.id, authorId: req.user.id, body: note } });
  });
  await notifyDistributor(r.distributorId, {
    title: `Request ${r.number}: ${status.replace('_', ' ').toLowerCase()}`, body: note || '', link: '/app/portal/requests',
  });
  await record(req, { action: `REQUEST_${status}`, entity: 'Request', entityId: r.id, before: { status: r.status }, after: { status } });
  res.json({ data: { id: r.id, status } });
}));

module.exports = router;