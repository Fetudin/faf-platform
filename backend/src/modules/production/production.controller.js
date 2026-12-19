const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, r3, num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { record } = require('../audit/audit.service');
const { CODES } = require('../finance/posting');
const S = require('../inventory/stock.service');

const nameSel = { select: { id: true, sku: true, name: true, unit: true } };

// ---------------- BOMs ----------------
const bomInclude = { product: nameSel, items: { include: { material: nameSel } }, _count: { select: { orders: true } } };
const shapeBom = (b) => ({
  id: b.id, version: b.version, isActive: b.isActive, outputQty: num(b.outputQty), product: b.product, usedBy: b._count.orders,
  items: b.items.map((i) => ({ id: i.id, material: i.material, quantity: num(i.quantity), wastePct: num(i.wastePct) })),
});

exports.listBoms = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = req.query.search ? { product: { sku: { contains: req.query.search, mode: 'insensitive' } } } : {};
  const [total, rows] = await Promise.all([
    prisma.bom.count({ where }),
    prisma.bom.findMany({ where, include: bomInclude, orderBy: [{ productId: 'asc' }, { version: 'desc' }], skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeBom), meta: pageMeta(total, paging) });
});

exports.createBom = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await prisma.product.findFirst({ where: { id: b.productId, deletedAt: null, kind: 'FINISHED_GOOD' } });
  if (!product) throw ApiError.badRequest('Choose a finished good as the product');
  const ids = b.items.map((i) => i.materialId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each material can appear only once');
  const mats = await prisma.product.count({ where: { id: { in: ids }, deletedAt: null, kind: 'RAW_MATERIAL' } });
  if (mats !== ids.length) throw ApiError.badRequest('All materials must be raw materials');
  const row = await transact(async (tx) => {
    const last = await tx.bom.findFirst({ where: { productId: b.productId }, orderBy: { version: 'desc' } });
    await tx.bom.updateMany({ where: { productId: b.productId }, data: { isActive: false } });
    return tx.bom.create({
      data: { productId: b.productId, version: (last ? last.version : 0) + 1, outputQty: b.outputQty, isActive: true, items: { create: b.items } },
      include: bomInclude,
    });
  });
  await record(req, { action: 'CREATE', entity: 'Bom', entityId: row.id, after: shapeBom(row) });
  res.status(201).json({ data: shapeBom(row) });
});

exports.updateBom = asyncHandler(async (req, res) => {
  const existing = await prisma.bom.findUnique({ where: { id: req.params.id } });
  if (!existing) throw ApiError.notFound('BOM not found');
  const row = await prisma.bom.update({ where: { id: existing.id }, data: { isActive: req.body.isActive }, include: bomInclude });
  await record(req, { action: 'UPDATE', entity: 'Bom', entityId: row.id, before: { isActive: existing.isActive }, after: { isActive: row.isActive } });
  res.json({ data: shapeBom(row) });
});

exports.removeBom = asyncHandler(async (req, res) => {
  const b = await prisma.bom.findUnique({ where: { id: req.params.id }, include: bomInclude });
  if (!b) throw ApiError.notFound('BOM not found');
  if (b._count.orders > 0) throw ApiError.conflict('This BOM is used by production orders. Deactivate it instead.', 'IN_USE');
  await prisma.bom.delete({ where: { id: b.id } });
  await record(req, { action: 'DELETE', entity: 'Bom', entityId: b.id, before: shapeBom(b) });
  res.json({ data: { message: 'Deleted' } });
});

// ---------------- production orders ----------------
const orderInclude = {
  product: nameSel,
  bom: { select: { id: true, version: true, outputQty: true, items: { include: { material: nameSel } } } },
  line: { select: { id: true, code: true, name: true } }, warehouse: { select: { id: true, code: true, name: true } },
  outputs: { orderBy: { recordedAt: 'desc' } }, consumptions: { orderBy: { createdAt: 'asc' } },
};

async function decorate(orders) {
  if (!orders.length) return [];
  const batches = await prisma.batch.findMany({ where: { productionOrderId: { in: orders.map((o) => o.id) } }, select: { id: true, batchNo: true, status: true } });
  const bmap = Object.fromEntries(batches.map((b) => [b.id, b]));
  const matIds = [...new Set(orders.flatMap((o) => o.bom.items.map((i) => i.materialId)))];
  const whIds = [...new Set(orders.map((o) => o.warehouseId))];
  const stock = matIds.length ? await prisma.stockLevel.groupBy({ by: ['productId', 'warehouseId'], where: { productId: { in: matIds }, warehouseId: { in: whIds } }, _sum: { quantity: true } }) : [];
  const smap = Object.fromEntries(stock.map((s) => [`${s.productId}|${s.warehouseId}`, num(s._sum.quantity)]));
  return orders.map((o) => {
    const outQty = num(o.bom.outputQty) || 1;
    const remaining = Math.max(num(o.plannedQty) - num(o.producedQty) - num(o.wasteQty), 0);
    const mats = Object.fromEntries(o.bom.items.map((i) => [i.materialId, i.material]));
    return {
      id: o.id, orderNo: o.orderNo, status: o.status, product: o.product, bomVersion: o.bom.version, line: o.line, warehouse: o.warehouse,
      plannedQty: num(o.plannedQty), producedQty: num(o.producedQty), wasteQty: num(o.wasteQty),
      plannedStart: o.plannedStart, plannedEnd: o.plannedEnd, startedAt: o.startedAt, completedAt: o.completedAt, createdAt: o.createdAt,
      requirements: o.bom.items.map((i) => {
        const needed = r3(num(i.quantity) * (remaining / outQty) * (1 + num(i.wastePct) / 100));
        const available = smap[`${i.materialId}|${o.warehouseId}`] || 0;
        return { sku: i.material.sku, name: i.material.name, unit: i.material.unit, needed, available, short: available < needed };
      }),
      outputs: o.outputs.map((x) => ({ id: x.id, qtyGood: num(x.qtyGood), qtyWaste: num(x.qtyWaste), batch: bmap[x.batchId] || null, note: x.note, recordedAt: x.recordedAt })),
      consumptions: o.consumptions.map((c) => ({ id: c.id, material: mats[c.materialId] || null, quantity: num(c.quantity), createdAt: c.createdAt })),
    };
  });
}
async function getOrder(id) {
  const o = await prisma.productionOrder.findUnique({ where: { id }, include: orderInclude });
  if (!o) throw ApiError.notFound('Production order not found');
  return o;
}
const one = async (id) => (await decorate([await getOrder(id)]))[0];

exports.listOrders = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) where.orderNo = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.productionOrder.count({ where }),
    prisma.productionOrder.findMany({ where, include: orderInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: await decorate(rows), meta: pageMeta(total, paging) });
});

exports.createOrder = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await prisma.product.findFirst({ where: { id: b.productId, deletedAt: null, kind: 'FINISHED_GOOD' } });
  if (!product) throw ApiError.badRequest('Choose a finished good');
  const bom = b.bomId
    ? await prisma.bom.findFirst({ where: { id: b.bomId, productId: b.productId } })
    : await prisma.bom.findFirst({ where: { productId: b.productId, isActive: true }, orderBy: { version: 'desc' } });
  if (!bom) throw ApiError.badRequest('This product has no bill of materials. Create one first.');
  if (!(await prisma.warehouse.findFirst({ where: { id: b.warehouseId, isActive: true } }))) throw ApiError.badRequest('Warehouse not found');
  const row = await createWithNumber({ prefix: 'PRD', model: 'productionOrder', field: 'orderNo' }, (orderNo) =>
    prisma.productionOrder.create({
      data: { orderNo, productId: b.productId, bomId: bom.id, warehouseId: b.warehouseId, lineId: b.lineId, plannedQty: b.plannedQty, plannedStart: b.plannedStart, plannedEnd: b.plannedEnd, createdById: req.user.id },
    }));
  await record(req, { action: 'CREATE', entity: 'ProductionOrder', entityId: row.id, after: row });
  res.status(201).json({ data: await one(row.id) });
});

async function transition(req, res, from, to, extra = {}, action) {
  const o = await getOrder(req.params.id);
  if (!from.includes(o.status)) throw ApiError.badRequest(`This order is ${o.status}. Allowed only when ${from.join(' or ')}.`);
  await prisma.productionOrder.update({ where: { id: o.id }, data: { status: to, ...extra } });
  await record(req, { action, entity: 'ProductionOrder', entityId: o.id, before: { status: o.status }, after: { status: to } });
  res.json({ data: await one(o.id) });
}
exports.release = asyncHandler((req, res) => transition(req, res, ['PLANNED'], 'RELEASED', {}, 'RELEASE'));
exports.start = asyncHandler((req, res) => transition(req, res, ['RELEASED'], 'IN_PROGRESS', { startedAt: new Date() }, 'START'));

exports.complete = asyncHandler(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (o.status !== 'IN_PROGRESS') throw ApiError.badRequest('Only orders in progress can be completed');
  if (num(o.producedQty) + num(o.wasteQty) <= 0) throw ApiError.badRequest('Record output before completing, or cancel the order');
  await prisma.productionOrder.update({ where: { id: o.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
  await record(req, { action: 'COMPLETE', entity: 'ProductionOrder', entityId: o.id });
  res.json({ data: await one(o.id) });
});

exports.cancel = asyncHandler(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (['COMPLETED', 'CANCELLED'].includes(o.status)) throw ApiError.badRequest(`This order is already ${o.status}`);
  if (o.status === 'IN_PROGRESS' && (num(o.producedQty) > 0 || num(o.wasteQty) > 0)) throw ApiError.badRequest('Output was already recorded. Complete the order instead.');
  await prisma.productionOrder.update({ where: { id: o.id }, data: { status: 'CANCELLED' } });
  await record(req, { action: 'CANCEL', entity: 'ProductionOrder', entityId: o.id, before: { status: o.status } });
  res.json({ data: await one(o.id) });
});

// Records output: deducts raw materials per the BOM (with waste %), creates a QUARANTINE batch and adds finished stock
exports.recordOutput = asyncHandler(async (req, res) => {
  const b = req.body;
  const order = await getOrder(req.params.id);
  if (order.status !== 'IN_PROGRESS') throw ApiError.badRequest('Start the order before recording output');
  if (b.shiftId && !(await prisma.shift.findUnique({ where: { id: b.shiftId } }))) throw ApiError.badRequest('Shift not found');
  const produced = r3(b.qtyGood + b.qtyWaste);
  const materialIds = order.bom.items.map((i) => i.materialId);

  const result = await transact(async (tx) => {
    let materialCost = 0;
    for (const it of order.bom.items) {
      const need = r3(num(it.quantity) * (produced / (num(order.bom.outputQty) || 1)) * (1 + num(it.wastePct) / 100));
      if (need <= 0) continue;
      await S.allocate(tx, { type: 'PRODUCTION_CONSUME', productId: it.materialId, warehouseId: order.warehouseId, qty: need, refType: 'ProductionOrder', refId: order.id, note: order.orderNo, userId: req.user.id, what: it.material.sku });
      materialCost += need * num((await tx.product.findUnique({ where: { id: it.materialId }, select: { costPrice: true } })).costPrice);
      await tx.productionConsumption.create({ data: { orderId: order.id, materialId: it.materialId, quantity: need } });
    }
    let batch = null;
    if (b.qtyGood > 0) {
      const n = (await tx.productionOutput.count({ where: { orderId: order.id } })) + 1;
      const batchNo = b.batchNo || `${order.orderNo}-${String(n).padStart(2, '0')}`;
      if (await tx.batch.findUnique({ where: { productId_batchNo: { productId: order.productId, batchNo } } })) throw ApiError.conflict('That batch number already exists');
      batch = await tx.batch.create({ data: { productId: order.productId, batchNo, mfgDate: new Date(), status: 'QUARANTINE', productionOrderId: order.id } });
      const unitCost = r2(materialCost / b.qtyGood); // the cost of waste is absorbed by the good units
      await S.updateAvgCost(tx, order.productId, b.qtyGood, unitCost);
      await S.move(tx, { type: 'PRODUCTION_OUTPUT', productId: order.productId, batchId: batch.id, toWarehouseId: order.warehouseId, qty: b.qtyGood, unitCost, refType: 'ProductionOrder', refId: order.id, note: order.orderNo, userId: req.user.id });
    } else {
      await S.postInventory(tx, { userId: req.user.id, refId: order.id, description: `Production loss ${order.orderNo}`, amount: materialCost, increase: false, counter: CODES.ADJ });
    }
    const out = await tx.productionOutput.create({ data: { orderId: order.id, batchId: batch && batch.id, qtyGood: b.qtyGood, qtyWaste: b.qtyWaste, shiftId: b.shiftId, note: b.note } });
    await tx.productionOrder.update({ where: { id: order.id }, data: { producedQty: { increment: b.qtyGood }, wasteQty: { increment: b.qtyWaste } } });
    return { out, batch };
  });
  await S.lowStockCheck(materialIds);
  await record(req, { action: 'OUTPUT', entity: 'ProductionOrder', entityId: order.id, after: { good: b.qtyGood, waste: b.qtyWaste, batch: result.batch && result.batch.batchNo } });
  res.status(201).json({ data: await one(order.id) });
});