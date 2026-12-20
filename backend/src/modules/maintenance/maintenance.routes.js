const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { num } = require('../../utils/num');
const { uuid, qty, money, str, optStr, dateOpt, mk } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { record } = require('../audit/audit.service');
const { CODES } = require('../finance/posting');
const { notifyPermission } = require('../notifications/notify.service');
const makeCrud = require('../cms/crud');
const S = require('../inventory/stock.service');

const machineSchema = mk({
  code: z.string().trim().toUpperCase().min(2).max(20), name: str(100, 2), serialNo: optStr(60), location: optStr(100),
  lineId: uuid.nullable().optional(), status: z.enum(['RUNNING', 'DOWN', 'MAINTENANCE', 'RETIRED']).default('RUNNING'), purchasedAt: dateOpt,
});
router.use('/machines', makeCrud({ model: 'machine', entity: 'Machine', perm: 'maintenance', schema: machineSchema, searchFields: ['code', 'name'], orderBy: { code: 'asc' } }));
router.use('/schedules', makeCrud({
  model: 'maintenanceSchedule', entity: 'MaintenanceSchedule', perm: 'maintenance', orderBy: { nextDueDate: 'asc' },
  include: { machine: { select: { code: true, name: true } } },
  schema: mk({ machineId: uuid, title: str(120, 2), frequencyDays: z.coerce.number().int().min(1).max(3650), nextDueDate: z.coerce.date(), assignedToId: uuid.nullable().optional() }),
}));

router.use(authenticate);
const A = authorize;

router.post('/schedules/:id/done', A('maintenance', 'EDIT'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const s = await prisma.maintenanceSchedule.findUnique({ where: { id: req.params.id } });
  if (!s) throw ApiError.notFound('Schedule not found');
  const next = new Date(Date.now() + s.frequencyDays * 86400000);
  await prisma.maintenanceSchedule.update({ where: { id: s.id }, data: { nextDueDate: next } });
  await record(req, { action: 'DONE', entity: 'MaintenanceSchedule', entityId: s.id, after: { nextDueDate: next } });
  res.json({ data: { nextDueDate: next } });
}));

const repInclude = { machine: { select: { code: true, name: true } }, parts: { include: { product: { select: { sku: true, name: true } } } } };
const shapeRep = (r) => ({
  id: r.id, number: r.number, status: r.status, priority: r.priority, description: r.description, cost: r.cost === null ? null : num(r.cost), createdAt: r.createdAt, resolvedAt: r.resolvedAt,
  machine: r.machine, parts: r.parts.map((p) => ({ sku: p.product.sku, name: p.product.name, quantity: num(p.quantity) })),
});
router.get('/repairs', A('maintenance', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['OPEN', 'IN_PROGRESS', 'DONE']).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = q.status ? { status: q.status } : {};
  const [total, rows] = await Promise.all([
    prisma.repairRequest.count({ where }),
    prisma.repairRequest.findMany({ where, include: repInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeRep), meta: pageMeta(total, paging) });
}));
router.post('/repairs', A('maintenance', 'CREATE'), validate({ body: z.object({ machineId: uuid, description: str(500, 3), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM') }) }), asyncHandler(async (req, res) => {
  const b = req.body;
  const m = await prisma.machine.findUnique({ where: { id: b.machineId } });
  if (!m) throw ApiError.badRequest('Machine not found');
  const row = await createWithNumber({ prefix: 'REP', model: 'repairRequest' }, (number) => transact(async (tx) => {
    const r = await tx.repairRequest.create({ data: { number, machineId: m.id, reportedById: req.user.id, description: b.description, priority: b.priority }, include: repInclude });
    await tx.machine.update({ where: { id: m.id }, data: { status: 'DOWN' } });
    await tx.machineDowntime.create({ data: { machineId: m.id, startedAt: new Date(), reason: b.description.slice(0, 200) } });
    return r;
  }));
  await notifyPermission('maintenance', 'EDIT', { title: `Breakdown: ${m.code}`, body: b.description.slice(0, 80), link: '/app/erp/maintenance/repairs' });
  await record(req, { action: 'CREATE', entity: 'RepairRequest', entityId: row.id, after: { number: row.number, machine: m.code } });
  res.status(201).json({ data: shapeRep(row) });
}));
router.post('/repairs/:id/start', A('maintenance', 'EDIT'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const r = await prisma.repairRequest.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Repair request not found');
  if (r.status !== 'OPEN') throw ApiError.badRequest('Only open requests can be started');
  await prisma.repairRequest.update({ where: { id: r.id }, data: { status: 'IN_PROGRESS' } });
  await prisma.machine.update({ where: { id: r.machineId }, data: { status: 'MAINTENANCE' } });
  await record(req, { action: 'START', entity: 'RepairRequest', entityId: r.id });
  res.json({ data: { ok: true } });
}));
router.post('/repairs/:id/complete', A('maintenance', 'EDIT'), validate({ params: idParam, body: z.object({
  cost: money.optional(), warehouseId: uuid.optional(), parts: z.array(z.object({ productId: uuid, quantity: qty })).max(30).default([]),
}) }), asyncHandler(async (req, res) => {
  const b = req.body;
  const r = await prisma.repairRequest.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Repair request not found');
  if (r.status === 'DONE') throw ApiError.badRequest('This repair is already done');
  if (b.parts.length && !b.warehouseId) throw ApiError.badRequest('Choose the warehouse the spare parts come from');
  const ids = [];
  await transact(async (tx) => {
    for (const p of b.parts) {
      const prod = await tx.product.findFirst({ where: { id: p.productId, deletedAt: null } });
      if (!prod) throw ApiError.badRequest('Spare part not found');
      const moves = await S.allocate(tx, { type: 'OUT', productId: p.productId, warehouseId: b.warehouseId, qty: p.quantity, refType: 'Repair', refId: r.id, note: r.number, userId: req.user.id, what: prod.sku });
      await S.postInventory(tx, { userId: req.user.id, refId: moves[0].id, description: `Spare parts ${r.number}`, amount: p.quantity * num(prod.costPrice), increase: false, counter: CODES.EXPENSE });
      await tx.sparePartUsage.create({ data: { repairId: r.id, productId: p.productId, quantity: p.quantity } });
      ids.push(p.productId);
    }
    await tx.repairRequest.update({ where: { id: r.id }, data: { status: 'DONE', resolvedAt: new Date(), ...(b.cost !== undefined ? { cost: b.cost } : {}) } });
    await tx.machine.update({ where: { id: r.machineId }, data: { status: 'RUNNING' } });
    await tx.machineDowntime.updateMany({ where: { machineId: r.machineId, endedAt: null }, data: { endedAt: new Date() } });
  });
  await S.lowStockCheck(ids);
  await record(req, { action: 'COMPLETE', entity: 'RepairRequest', entityId: r.id, after: b });
  res.json({ data: { ok: true } });
}));
router.get('/downtimes', A('maintenance', 'VIEW'), asyncHandler(async (req, res) => {
  const rows = await prisma.machineDowntime.findMany({ include: { machine: { select: { code: true, name: true } } }, orderBy: { startedAt: 'desc' }, take: 100 });
  res.json({ data: rows.map((d) => ({ id: d.id, machine: d.machine, startedAt: d.startedAt, endedAt: d.endedAt, reason: d.reason, hours: d.endedAt ? Math.round((d.endedAt - d.startedAt) / 36000) / 100 : null })) });
}));

module.exports = router;