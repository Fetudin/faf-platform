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
const { uuid, str, optStr, dateOpt, mk } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { record } = require('../audit/audit.service');
const { notifyDistributor } = require('../notifications/notify.service');
const makeCrud = require('../cms/crud');

router.use('/vehicles', makeCrud({ model: 'vehicle', entity: 'Vehicle', perm: 'logistics', schema: mk({ plateNo: z.string().trim().toUpperCase().min(3).max(20), type: str(40, 2), capacityKg: z.coerce.number().int().min(0).max(100000).optional(), isActive: z.boolean().default(true) }), searchFields: ['plateNo'], orderBy: { plateNo: 'asc' } }));
router.use('/drivers', makeCrud({ model: 'driver', entity: 'Driver', perm: 'logistics', schema: mk({ name: str(100, 2), phone: str(30, 6), licenseNo: optStr(40), isActive: z.boolean().default(true) }), searchFields: ['name', 'phone'], orderBy: { name: 'asc' } }));

router.use(authenticate);
const A = authorize;
const include = {
  order: { select: { number: true, customer: { select: { name: true } }, distributor: { select: { name: true } } } },
  vehicle: { select: { plateNo: true } }, driver: { select: { name: true, phone: true } }, events: { orderBy: { createdAt: 'asc' } },
};
const shape = (d) => ({
  id: d.id, number: d.number, status: d.status, scheduledAt: d.scheduledAt, deliveredAt: d.deliveredAt, address: d.address, recipientName: d.recipientName, proofUrl: d.proofFileId,
  order: d.order.number, party: (d.order.distributor || d.order.customer || {}).name || '', vehicle: d.vehicle && d.vehicle.plateNo, driver: d.driver && d.driver.name,
  events: d.events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
});

router.get('/deliveries', A('logistics', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['SCHEDULED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'FAILED']).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = q.status ? { status: q.status } : {};
  const [total, rows] = await Promise.all([
    prisma.delivery.count({ where }),
    prisma.delivery.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shape), meta: pageMeta(total, paging) });
}));

router.post('/deliveries', A('logistics', 'CREATE'), validate({ body: z.object({ orderId: uuid, vehicleId: uuid.optional(), driverId: uuid.optional(), scheduledAt: dateOpt, address: optStr(250) }) }), asyncHandler(async (req, res) => {
  const b = req.body;
  const o = await prisma.salesOrder.findFirst({ where: { id: b.orderId, deletedAt: null }, include: { customer: true, distributor: true } });
  if (!o) throw ApiError.badRequest('Order not found');
  if (!['READY', 'SHIPPED'].includes(o.status)) throw ApiError.badRequest('Only ready or shipped orders can be scheduled for delivery');
  const address = b.address || (o.distributor && o.distributor.address) || (o.customer && o.customer.address);
  if (!address) throw ApiError.badRequest('Enter the delivery address');
  const row = await createWithNumber({ prefix: 'DLV', model: 'delivery' }, (number) =>
    prisma.delivery.create({ data: { number, orderId: o.id, vehicleId: b.vehicleId, driverId: b.driverId, scheduledAt: b.scheduledAt, address, events: { create: { status: 'SCHEDULED', note: 'Scheduled' } } }, include }));
  await record(req, { action: 'CREATE', entity: 'Delivery', entityId: row.id, after: { number: row.number, order: o.number } });
  res.status(201).json({ data: shape(row) });
}));

const FLOW = { SCHEDULED: ['LOADING', 'IN_TRANSIT', 'FAILED'], LOADING: ['IN_TRANSIT', 'FAILED'], IN_TRANSIT: ['DELIVERED', 'FAILED'], FAILED: ['SCHEDULED'] };
router.post('/deliveries/:id/status', A('logistics', 'EDIT'), validate({ params: idParam, body: z.object({
  status: z.enum(['SCHEDULED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'FAILED']), note: optStr(300), recipientName: optStr(100), proofUrl: optStr(600),
}) }), asyncHandler(async (req, res) => {
  const b = req.body;
  const d = await prisma.delivery.findUnique({ where: { id: req.params.id }, include: { order: true } });
  if (!d) throw ApiError.notFound('Delivery not found');
  if (!(FLOW[d.status] || []).includes(b.status)) throw ApiError.badRequest(`A delivery that is ${d.status} cannot move to ${b.status}`);
  if (b.status === 'DELIVERED' && !b.recipientName && !b.proofUrl) throw ApiError.badRequest('Enter the recipient name or upload a proof of delivery');
  await transact(async (tx) => {
    await tx.delivery.update({ where: { id: d.id }, data: { status: b.status, ...(b.status === 'DELIVERED' ? { deliveredAt: new Date(), recipientName: b.recipientName, proofFileId: b.proofUrl } : {}) } });
    await tx.deliveryEvent.create({ data: { deliveryId: d.id, status: b.status, note: b.note } });
    if (b.status === 'DELIVERED' && d.order.status === 'SHIPPED') {
      await tx.salesOrder.update({ where: { id: d.orderId }, data: { status: 'DELIVERED' } });
      await tx.orderStatusHistory.create({ data: { orderId: d.orderId, status: 'DELIVERED', note: `Delivered (${d.number})`, userId: req.user.id } });
    }
  });
  if (['IN_TRANSIT', 'DELIVERED'].includes(b.status)) await notifyDistributor(d.order.distributorId, { title: `Order ${d.order.number}: ${b.status === 'DELIVERED' ? 'delivered' : 'on the way'}`, body: b.note || 'Delivery update', link: '/app/portal/orders' });
  await record(req, { action: `DELIVERY_${b.status}`, entity: 'Delivery', entityId: d.id, before: { status: d.status } });
  res.json({ data: { ok: true } });
}));

module.exports = router;