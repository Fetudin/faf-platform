const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize, can } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { uuid, str, optStr, dateOpt } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { record } = require('../audit/audit.service');
const { notifyUsers, notifyPermission } = require('../notifications/notify.service');

router.use(authenticate);
const A = authorize;
const PRI = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

router.get('/people', A('my_space', 'VIEW'), asyncHandler(async (req, res) => {
  res.json({ data: await prisma.user.findMany({ where: { type: 'STAFF', isActive: true, deletedAt: null, NOT: { id: req.user.id } }, select: { id: true, fullName: true, email: true }, orderBy: { fullName: 'asc' } }) });
}));

// ---------- tasks ----------
const taskInc = { assignee: { select: { fullName: true } }, creator: { select: { fullName: true } } };
const shapeTask = (t) => ({ id: t.id, title: t.title, description: t.description, status: t.status, priority: t.priority, dueDate: t.dueDate, assignee: t.assignee.fullName, assigneeId: t.assigneeId, creator: t.creator.fullName, creatorId: t.creatorId });
router.get('/tasks', A('tasks', 'VIEW'), validate({ query: z.object({ ...pagingShape, scope: z.enum(['mine', 'all']).default('mine'), status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  if (q.scope === 'all' && !can(req.user, 'tasks', 'APPROVE')) throw ApiError.forbidden();
  const where = { ...(q.scope === 'mine' ? { OR: [{ assigneeId: req.user.id }, { creatorId: req.user.id }] } : {}), ...(q.status ? { status: q.status } : {}) };
  const [total, rows] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({ where, include: taskInc, orderBy: [{ status: 'asc' }, { dueDate: 'asc' }], skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeTask), meta: pageMeta(total, paging) });
}));
router.post('/tasks', A('tasks', 'CREATE'), validate({ body: z.object({ title: str(150, 2), description: optStr(1000), assigneeId: uuid, dueDate: dateOpt, priority: z.enum(PRI).default('MEDIUM') }) }), asyncHandler(async (req, res) => {
  const b = req.body;
  if (!(await prisma.user.findFirst({ where: { id: b.assigneeId, type: 'STAFF', isActive: true, deletedAt: null } }))) throw ApiError.badRequest('Assignee not found');
  const t = await prisma.task.create({ data: { ...b, creatorId: req.user.id }, include: taskInc });
  await notifyUsers([b.assigneeId], { title: 'New task assigned', body: b.title, link: '/app/my-space' });
  await record(req, { action: 'CREATE', entity: 'Task', entityId: t.id, after: { title: b.title, assigneeId: b.assigneeId } });
  res.status(201).json({ data: shapeTask(t) });
}));
router.patch('/tasks/:id', A('tasks', 'EDIT'), validate({ params: idParam, body: z.object({ status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(), title: str(150, 2).optional(), description: optStr(1000), priority: z.enum(PRI).optional(), dueDate: dateOpt }) }), asyncHandler(async (req, res) => {
  const t = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!t) throw ApiError.notFound('Task not found');
  const manager = req.user.isSuperAdmin || t.creatorId === req.user.id || can(req.user, 'tasks', 'APPROVE');
  if (!manager && t.assigneeId !== req.user.id) throw ApiError.forbidden();
  const data = manager ? req.body : { status: req.body.status };
  const row = await prisma.task.update({ where: { id: t.id }, data, include: taskInc });
  await record(req, { action: 'UPDATE', entity: 'Task', entityId: t.id, before: { status: t.status }, after: data });
  res.json({ data: shapeTask(row) });
}));
router.delete('/tasks/:id', A('tasks', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const t = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!t) throw ApiError.notFound('Task not found');
  if (!req.user.isSuperAdmin && t.creatorId !== req.user.id && !can(req.user, 'tasks', 'APPROVE')) throw ApiError.forbidden();
  await prisma.task.delete({ where: { id: t.id } });
  await record(req, { action: 'DELETE', entity: 'Task', entityId: t.id, before: { title: t.title } });
  res.json({ data: { message: 'Deleted' } });
}));

// ---------- direct messages ----------
router.get('/messages', A('my_space', 'VIEW'), validate({ query: z.object({ ...pagingShape, box: z.enum(['inbox', 'sent']).default('inbox') }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = q.box === 'inbox' ? { recipientId: req.user.id } : { senderId: req.user.id };
  const [total, rows] = await Promise.all([
    prisma.directMessage.count({ where }),
    prisma.directMessage.findMany({ where, include: { sender: { select: { fullName: true } }, recipient: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map((m) => ({ id: m.id, from: m.sender.fullName, to: m.recipient.fullName, body: m.body, read: !!m.readAt, createdAt: m.createdAt })), meta: pageMeta(total, paging) });
}));
router.post('/messages', A('my_space', 'CREATE'), validate({ body: z.object({ recipientId: uuid, body: str(2000, 1) }) }), asyncHandler(async (req, res) => {
  if (req.body.recipientId === req.user.id) throw ApiError.badRequest('Choose another person');
  if (!(await prisma.user.findFirst({ where: { id: req.body.recipientId, type: 'STAFF', isActive: true, deletedAt: null } }))) throw ApiError.badRequest('Recipient not found');
  const m = await prisma.directMessage.create({ data: { senderId: req.user.id, recipientId: req.body.recipientId, body: req.body.body } });
  await notifyUsers([req.body.recipientId], { title: `Message from ${req.user.fullName}`, body: req.body.body.slice(0, 80), link: '/app/messages' });
  res.status(201).json({ data: { id: m.id } });
}));
router.post('/messages/:id/read', A('my_space', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  await prisma.directMessage.updateMany({ where: { id: req.params.id, recipientId: req.user.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ data: { ok: true } });
}));

// ---------- documents ----------
router.get('/documents', A('documents', 'VIEW'), asyncHandler(async (req, res) => {
  const all = can(req.user, 'documents', 'CREATE');
  let where = {};
  if (!all) {
    const emp = await prisma.employee.findFirst({ where: { userId: req.user.id, deletedAt: null }, select: { departmentId: true } });
    where = { OR: [{ isCompanyWide: true }, ...(emp ? [{ departmentId: emp.departmentId }] : [])] };
  }
  const rows = await prisma.document.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ data: rows.map((d) => ({ id: d.id, title: d.title, category: d.category, url: d.fileId, isCompanyWide: d.isCompanyWide, departmentId: d.departmentId, createdAt: d.createdAt })) });
}));
router.post('/documents', A('documents', 'CREATE'), validate({ body: z.object({ title: str(150, 2), category: optStr(60), url: z.string().trim().max(600).regex(/^https?:\/\//i, 'Upload a file first'), departmentId: uuid.optional(), isCompanyWide: z.boolean().default(false) }) }), asyncHandler(async (req, res) => {
  const { url, ...rest } = req.body;
  const d = await prisma.document.create({ data: { ...rest, fileId: url, uploadedById: req.user.id } });
  await record(req, { action: 'CREATE', entity: 'Document', entityId: d.id, after: { title: d.title } });
  res.status(201).json({ data: { id: d.id } });
}));
router.delete('/documents/:id', A('documents', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const d = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!d) throw ApiError.notFound('Document not found');
  await prisma.document.delete({ where: { id: d.id } });
  await record(req, { action: 'DELETE', entity: 'Document', entityId: d.id, before: { title: d.title } });
  res.json({ data: { message: 'Deleted' } });
}));

// ---------- support tickets (staff) ----------
const tkWhere = (req) => ({ type: 'SUPPORT', distributorId: null, ...(can(req.user, 'tickets', 'EDIT') ? {} : { createdById: req.user.id }) });
const shapeTk = (t) => ({ id: t.id, number: t.number, subject: t.subject, body: t.body, status: t.status, createdAt: t.createdAt, by: t.createdBy.fullName, assignedTo: t.assignedTo && t.assignedTo.fullName });
const tkInc = { createdBy: { select: { fullName: true } }, assignedTo: { select: { fullName: true } } };
router.get('/tickets', A('tickets', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['OPEN', 'IN_REVIEW', 'CLOSED']).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = { ...tkWhere(req), ...(q.status ? { status: q.status } : {}) };
  const [total, rows] = await Promise.all([
    prisma.request.count({ where }),
    prisma.request.findMany({ where, include: tkInc, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeTk), meta: pageMeta(total, paging) });
}));
router.post('/tickets', A('tickets', 'CREATE'), validate({ body: z.object({ subject: str(150, 3), body: str(3000, 3) }) }), asyncHandler(async (req, res) => {
  const row = await createWithNumber({ prefix: 'TKT', model: 'request' }, (number) =>
    prisma.request.create({ data: { number, type: 'SUPPORT', subject: req.body.subject, body: req.body.body, createdById: req.user.id }, include: tkInc }));
  await notifyPermission('tickets', 'EDIT', { title: `New ticket ${row.number}`, body: row.subject, link: '/app/erp/internal/tickets' });
  res.status(201).json({ data: shapeTk(row) });
}));
router.get('/tickets/:id', A('tickets', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const t = await prisma.request.findFirst({ where: { id: req.params.id, ...tkWhere(req) }, include: { ...tkInc, messages: { include: { author: { select: { fullName: true } } }, orderBy: { createdAt: 'asc' } } } });
  if (!t) throw ApiError.notFound('Ticket not found');
  res.json({ data: { ...shapeTk(t), messages: t.messages.map((m) => ({ id: m.id, by: m.author.fullName, body: m.body, createdAt: m.createdAt })) } });
}));
router.post('/tickets/:id/messages', A('tickets', 'CREATE'), validate({ params: idParam, body: z.object({ body: str(3000, 1) }) }), asyncHandler(async (req, res) => {
  const t = await prisma.request.findFirst({ where: { id: req.params.id, ...tkWhere(req) } });
  if (!t) throw ApiError.notFound('Ticket not found');
  if (t.status === 'CLOSED') throw ApiError.badRequest('This ticket is closed');
  await prisma.requestMessage.create({ data: { requestId: t.id, authorId: req.user.id, body: req.body.body } });
  await notifyUsers([t.createdById === req.user.id ? t.assignedToId : t.createdById], { title: `Reply on ${t.number}`, body: req.body.body.slice(0, 80), link: '/app/erp/internal/tickets' });
  res.status(201).json({ data: { ok: true } });
}));
router.post('/tickets/:id/status', A('tickets', 'EDIT'), validate({ params: idParam, body: z.object({ status: z.enum(['OPEN', 'IN_REVIEW', 'CLOSED']) }) }), asyncHandler(async (req, res) => {
  const t = await prisma.request.findFirst({ where: { id: req.params.id, type: 'SUPPORT', distributorId: null } });
  if (!t) throw ApiError.notFound('Ticket not found');
  await prisma.request.update({ where: { id: t.id }, data: { status: req.body.status, assignedToId: t.assignedToId || req.user.id } });
  await notifyUsers([t.createdById], { title: `Ticket ${t.number}: ${req.body.status.toLowerCase().replace('_', ' ')}`, body: t.subject, link: '/app/erp/internal/tickets' });
  await record(req, { action: `TICKET_${req.body.status}`, entity: 'Ticket', entityId: t.id, before: { status: t.status } });
  res.json({ data: { ok: true } });
}));

// ---------- announcements ----------
router.get('/announcements', A('announcements', 'VIEW'), asyncHandler(async (req, res) => {
  const rows = await prisma.announcement.findMany({ where: { publishedAt: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 50 });
  res.json({ data: rows.map((a) => ({ id: a.id, title: a.title, body: a.body, publishedAt: a.publishedAt })) });
}));
router.post('/announcements', A('announcements', 'CREATE'), validate({ body: z.object({ title: str(150, 3), body: str(4000, 3) }) }), asyncHandler(async (req, res) => {
  const a = await prisma.announcement.create({ data: { ...req.body, createdById: req.user.id, publishedAt: new Date() } });
  const users = await prisma.user.findMany({ where: { type: 'STAFF', isActive: true, deletedAt: null }, select: { id: true } });
  await notifyUsers(users.map((u) => u.id), { title: `Announcement: ${a.title}`, body: a.body.slice(0, 100), link: '/app' });
  await record(req, { action: 'CREATE', entity: 'Announcement', entityId: a.id, after: { title: a.title } });
  res.status(201).json({ data: { id: a.id } });
}));
router.delete('/announcements/:id', A('announcements', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  await prisma.announcement.delete({ where: { id: req.params.id } });
  await record(req, { action: 'DELETE', entity: 'Announcement', entityId: req.params.id });
  res.json({ data: { message: 'Deleted' } });
}));

module.exports = router;