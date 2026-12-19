const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, r3, num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { userMap, assertNotSelf } = require('../../utils/helpers');
const { vatRate, totals } = require('../../utils/money');
const { record } = require('../audit/audit.service');
const { post, CODES } = require('../finance/posting');
const { notifyUsers, notifyPermission } = require('../notifications/notify.service');
const S = require('../inventory/stock.service');

const prod = { select: { id: true, sku: true, name: true, unit: true } };

// ---------------- purchase requests ----------------
const prInclude = { department: { select: { id: true, name: true } }, items: { include: { product: prod } }, orders: { select: { id: true, number: true } } };
const shapePR = (r, users) => ({
  id: r.id, number: r.number, status: r.status, reason: r.reason, department: r.department, createdAt: r.createdAt,
  requester: users[r.requesterId] || '', requesterId: r.requesterId, orders: r.orders,
  items: r.items.map((i) => ({ id: i.id, productId: i.productId, sku: i.product.sku, name: i.product.name, unit: i.product.unit, quantity: num(i.quantity), note: i.note })),
});
async function getPR(id) {
  const r = await prisma.purchaseRequest.findUnique({ where: { id }, include: prInclude });
  if (!r) throw ApiError.notFound('Purchase request not found');
  return r;
}
async function checkProducts(ids) {
  const u = [...new Set(ids)];
  if (u.length !== ids.length) throw ApiError.badRequest('Each item can appear only once');
  if ((await prisma.product.count({ where: { id: { in: u }, deletedAt: null } })) !== u.length) throw ApiError.badRequest('One or more items do not exist');
}

exports.listRequests = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) where.number = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.purchaseRequest.count({ where }),
    prisma.purchaseRequest.findMany({ where, include: prInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const users = await userMap(rows.map((r) => r.requesterId));
  res.json({ data: rows.map((r) => shapePR(r, users)), meta: pageMeta(total, paging) });
});

exports.createRequest = asyncHandler(async (req, res) => {
  const b = req.body;
  await checkProducts(b.items.map((i) => i.productId));
  const row = await createWithNumber({ prefix: 'PR', model: 'purchaseRequest' }, (number) =>
    prisma.purchaseRequest.create({ data: { number, requesterId: req.user.id, departmentId: b.departmentId, reason: b.reason, items: { create: b.items } }, include: prInclude }));
  await record(req, { action: 'CREATE', entity: 'PurchaseRequest', entityId: row.id, after: { number: row.number } });
  res.status(201).json({ data: shapePR(row, { [req.user.id]: req.user.fullName }) });
});

exports.updateRequest = asyncHandler(async (req, res) => {
  const r = await getPR(req.params.id);
  if (r.status !== 'DRAFT') throw ApiError.badRequest('Only draft requests can be edited');
  const b = req.body;
  await checkProducts(b.items.map((i) => i.productId));
  const row = await prisma.purchaseRequest.update({
    where: { id: r.id }, data: { departmentId: b.departmentId || null, reason: b.reason, items: { deleteMany: {}, create: b.items } }, include: prInclude,
  });
  await record(req, { action: 'UPDATE', entity: 'PurchaseRequest', entityId: r.id });
  res.json({ data: shapePR(row, await userMap([row.requesterId])) });
});

exports.removeRequest = asyncHandler(async (req, res) => {
  const r = await getPR(req.params.id);
  if (r.status !== 'DRAFT') throw ApiError.badRequest('Only draft requests can be deleted');
  await prisma.purchaseRequest.delete({ where: { id: r.id } });
  await record(req, { action: 'DELETE', entity: 'PurchaseRequest', entityId: r.id, before: { number: r.number } });
  res.json({ data: { message: 'Deleted' } });
});

exports.submitRequest = asyncHandler(async (req, res) => {
  const r = await getPR(req.params.id);
  if (r.status !== 'DRAFT') throw ApiError.badRequest('Only draft requests can be submitted');
  await prisma.purchaseRequest.update({ where: { id: r.id }, data: { status: 'PENDING' } });
  await notifyPermission('procurement', 'APPROVE', { title: 'Purchase request to approve', body: r.number, link: '/app/procurement/requests' });
  await record(req, { action: 'SUBMIT', entity: 'PurchaseRequest', entityId: r.id });
  res.json({ data: { ok: true } });
});

async function decideRequest(req, res, approve) {
  const r = await getPR(req.params.id);
  if (r.status !== 'PENDING') throw ApiError.badRequest('Only submitted requests can be decided');
  assertNotSelf(req, r.requesterId, 'purchase request');
  await prisma.purchaseRequest.update({ where: { id: r.id }, data: { status: approve ? 'APPROVED' : 'REJECTED' } });
  await notifyUsers([r.requesterId], { title: `Purchase request ${approve ? 'approved' : 'rejected'}`, body: `${r.number}${req.body.comment ? `: ${req.body.comment}` : ''}`, link: '/app/procurement/requests' });
  await record(req, { action: approve ? 'APPROVE' : 'REJECT', entity: 'PurchaseRequest', entityId: r.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}
exports.approveRequest = asyncHandler((req, res) => decideRequest(req, res, true));
exports.rejectRequest = asyncHandler((req, res) => decideRequest(req, res, false));

// ---------------- purchase orders ----------------
const poInclude = { supplier: { select: { id: true, name: true } }, items: { include: { product: prod } }, payments: true };
const shapePO = (o) => {
  const paid = r2(o.payments.reduce((s, p) => s + num(p.amount), 0));
  return {
    id: o.id, number: o.number, status: o.status, paymentStatus: o.paymentStatus, orderDate: o.orderDate, expectedDate: o.expectedDate, requestId: o.requestId,
    supplier: o.supplier, subtotal: num(o.subtotal), vat: num(o.vat), total: num(o.total), paid, outstanding: r2(num(o.total) - paid), createdById: o.createdById,
    items: o.items.map((i) => ({
      id: i.id, productId: i.productId, sku: i.product.sku, name: i.product.name, unit: i.product.unit,
      quantity: num(i.quantity), unitPrice: num(i.unitPrice), receivedQty: num(i.receivedQty), remaining: r3(num(i.quantity) - num(i.receivedQty)),
    })),
  };
};
async function getPO(id) {
  const o = await prisma.purchaseOrder.findUnique({ where: { id }, include: poInclude });
  if (!o) throw ApiError.notFound('Purchase order not found');
  return o;
}
async function assertSupplier(id) {
  if (!(await prisma.supplier.findFirst({ where: { id, deletedAt: null, isActive: true } }))) throw ApiError.badRequest('Supplier not found or inactive');
}

exports.listOrders = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.supplierId) where.supplierId = q.supplierId;
  if (q.search) where.number = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.purchaseOrder.count({ where }),
    prisma.purchaseOrder.findMany({ where, include: poInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapePO), meta: pageMeta(total, paging) });
});

async function poData(b) {
  await assertSupplier(b.supplierId);
  await checkProducts(b.items.map((i) => i.productId));
  const t = totals(b.items.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })), await vatRate());
  return { t, items: b.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: r2(i.unitPrice) })) };
}

exports.createOrder = asyncHandler(async (req, res) => {
  const b = req.body;
  const { t, items } = await poData(b);
  const row = await createWithNumber({ prefix: 'PO', model: 'purchaseOrder' }, (number) =>
    prisma.purchaseOrder.create({
      data: { number, supplierId: b.supplierId, expectedDate: b.expectedDate, subtotal: t.net, vat: t.vat, total: t.total, createdById: req.user.id, items: { create: items } },
      include: poInclude,
    }));
  await record(req, { action: 'CREATE', entity: 'PurchaseOrder', entityId: row.id, after: { number: row.number, total: t.total } });
  res.status(201).json({ data: shapePO(row) });
});

exports.updateOrder = asyncHandler(async (req, res) => {
  const o = await getPO(req.params.id);
  if (o.status !== 'DRAFT') throw ApiError.badRequest('Only draft orders can be edited');
  const merged = { supplierId: req.body.supplierId || o.supplierId, items: req.body.items || o.items.map((i) => ({ productId: i.productId, quantity: num(i.quantity), unitPrice: num(i.unitPrice) })) };
  const { t, items } = await poData(merged);
  const row = await prisma.purchaseOrder.update({
    where: { id: o.id },
    data: { supplierId: merged.supplierId, ...(req.body.expectedDate !== undefined ? { expectedDate: req.body.expectedDate } : {}), subtotal: t.net, vat: t.vat, total: t.total, items: { deleteMany: {}, create: items } },
    include: poInclude,
  });
  await record(req, { action: 'UPDATE', entity: 'PurchaseOrder', entityId: o.id, after: { total: t.total } });
  res.json({ data: shapePO(row) });
});

exports.createOrderFromRequest = asyncHandler(async (req, res) => {
  const r = await getPR(req.params.id);
  if (r.status !== 'APPROVED') throw ApiError.badRequest('Only approved requests can become a purchase order');
  if (r.orders.length) throw ApiError.badRequest(`A purchase order already exists: ${r.orders[0].number}`);
  await assertSupplier(req.body.supplierId);
  const prods = await prisma.product.findMany({ where: { id: { in: r.items.map((i) => i.productId) } }, select: { id: true, costPrice: true } });
  const cost = Object.fromEntries(prods.map((p) => [p.id, num(p.costPrice)]));
  const items = r.items.map((i) => ({ productId: i.productId, quantity: num(i.quantity), unitPrice: cost[i.productId] || 0 }));
  const t = totals(items, await vatRate());
  const row = await createWithNumber({ prefix: 'PO', model: 'purchaseOrder' }, (number) =>
    prisma.purchaseOrder.create({ data: { number, supplierId: req.body.supplierId, requestId: r.id, subtotal: t.net, vat: t.vat, total: t.total, createdById: req.user.id, items: { create: items } }, include: poInclude }));
  await record(req, { action: 'CREATE', entity: 'PurchaseOrder', entityId: row.id, after: { number: row.number, fromRequest: r.number } });
  res.status(201).json({ data: shapePO(row) });
});

exports.submitOrder = asyncHandler(async (req, res) => {
  const o = await getPO(req.params.id);
  if (o.status !== 'DRAFT') throw ApiError.badRequest('Only draft orders can be submitted');
  await prisma.purchaseOrder.update({ where: { id: o.id }, data: { status: 'PENDING' } });
  await notifyPermission('procurement', 'APPROVE', { title: 'Purchase order to approve', body: `${o.number} (${num(o.total)} ETB)`, link: '/app/procurement/orders' });
  await record(req, { action: 'SUBMIT', entity: 'PurchaseOrder', entityId: o.id });
  res.json({ data: { ok: true } });
});

async function decideOrder(req, res, approve) {
  const o = await getPO(req.params.id);
  if (o.status !== 'PENDING') throw ApiError.badRequest('Only submitted orders can be decided');
  assertNotSelf(req, o.createdById, 'purchase order');
  await prisma.purchaseOrder.update({ where: { id: o.id }, data: { status: approve ? 'APPROVED' : 'REJECTED' } });
  await notifyUsers([o.createdById], { title: `Purchase order ${approve ? 'approved' : 'rejected'}`, body: `${o.number}${req.body.comment ? `: ${req.body.comment}` : ''}`, link: '/app/procurement/orders' });
  await record(req, { action: approve ? 'APPROVE' : 'REJECT', entity: 'PurchaseOrder', entityId: o.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}
exports.approveOrder = asyncHandler((req, res) => decideOrder(req, res, true));
exports.rejectOrder = asyncHandler((req, res) => decideOrder(req, res, false));

exports.cancelOrder = asyncHandler(async (req, res) => {
  const o = await getPO(req.params.id);
  if (!['DRAFT', 'PENDING', 'APPROVED'].includes(o.status)) throw ApiError.badRequest(`This order is ${o.status} and cannot be cancelled`);
  if (o.items.some((i) => num(i.receivedQty) > 0) || o.payments.length) throw ApiError.badRequest('Goods or payments were already recorded for this order');
  await prisma.purchaseOrder.update({ where: { id: o.id }, data: { status: 'CANCELLED' } });
  await record(req, { action: 'CANCEL', entity: 'PurchaseOrder', entityId: o.id });
  res.json({ data: { ok: true } });
});

// ---------------- goods receipts ----------------
exports.listReceipts = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const [total, rows] = await Promise.all([
    prisma.goodsReceipt.count(),
    prisma.goodsReceipt.findMany({
      include: { order: { select: { number: true, supplier: { select: { name: true } } } }, warehouse: { select: { code: true } }, items: { include: { product: prod } } },
      orderBy: { receivedAt: 'desc' }, skip: paging.skip, take: paging.limit,
    }),
  ]);
  const users = await userMap(rows.map((r) => r.receivedById));
  res.json({
    data: rows.map((r) => ({
      id: r.id, number: r.number, receivedAt: r.receivedAt, order: r.order.number, supplier: r.order.supplier.name, warehouse: r.warehouse.code, receivedBy: users[r.receivedById] || '',
      items: r.items.map((i) => ({ id: i.id, sku: i.product.sku, name: i.product.name, unit: i.product.unit, quantity: num(i.quantity), batchNo: i.batchNo })),
    })),
    meta: pageMeta(total, paging),
  });
});

exports.createReceipt = asyncHandler(async (req, res) => {
  const b = req.body;
  const ids = b.items.map((i) => i.orderItemId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each order line can appear only once');
  if (!(await prisma.warehouse.findFirst({ where: { id: b.warehouseId, isActive: true } }))) throw ApiError.badRequest('Warehouse not found');

  const receipt = await createWithNumber({ prefix: 'GRN', model: 'goodsReceipt' }, (number) => transact(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id: b.orderId }, include: { items: { include: { product: true } } } });
    if (!po) throw ApiError.badRequest('Purchase order not found');
    if (po.status !== 'APPROVED') throw ApiError.badRequest('Goods can only be received against an approved purchase order');
    const rate = num(po.subtotal) > 0 ? num(po.vat) / num(po.subtotal) : 0;
    const rec = await tx.goodsReceipt.create({ data: { number, orderId: po.id, warehouseId: b.warehouseId, receivedById: req.user.id } });
    let amount = 0;
    for (const line of b.items) {
      const oi = po.items.find((i) => i.id === line.orderItemId);
      if (!oi) throw ApiError.badRequest('A line does not belong to this purchase order');
      const remaining = r3(num(oi.quantity) - num(oi.receivedQty));
      if (line.quantity > remaining + 1e-9) throw ApiError.badRequest(`${oi.product.sku}: only ${remaining} still open on the order`);
      if (oi.product.trackBatch && !line.batchNo) throw ApiError.badRequest(`${oi.product.sku} is batch-tracked. Enter a batch number.`);
      const batch = line.batchNo ? await S.ensureBatch(tx, oi.productId, line.batchNo) : null;
      await tx.goodsReceiptItem.create({ data: { receiptId: rec.id, orderItemId: oi.id, productId: oi.productId, quantity: line.quantity, batchNo: line.batchNo } });
      await S.updateAvgCost(tx, oi.productId, line.quantity, num(oi.unitPrice));
      await S.move(tx, { type: 'IN', productId: oi.productId, batchId: batch && batch.id, toWarehouseId: b.warehouseId, qty: line.quantity, unitCost: num(oi.unitPrice), refType: 'GoodsReceipt', refId: rec.id, note: po.number, userId: req.user.id });
      await tx.purchaseOrderItem.update({ where: { id: oi.id }, data: { receivedQty: { increment: line.quantity } } });
      amount += line.quantity * num(oi.unitPrice);
    }
    const net = r2(amount); const vat = r2(net * rate);
    await post(tx, {
      description: `Goods received ${number} (${po.number})`, refType: 'GRN', refId: rec.id, userId: req.user.id,
      lines: [{ code: CODES.INVENTORY, debit: net }, { code: CODES.VAT_IN, debit: vat }, { code: CODES.AP, credit: r2(net + vat) }],
    });
    const all = await tx.purchaseOrderItem.findMany({ where: { orderId: po.id } });
    if (all.every((i) => num(i.receivedQty) >= num(i.quantity))) await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: 'COMPLETED' } });
    return rec;
  }));
  await record(req, { action: 'CREATE', entity: 'GoodsReceipt', entityId: receipt.id, after: { number: receipt.number, orderId: b.orderId } });
  res.status(201).json({ data: { id: receipt.id, number: receipt.number } });
});

// ---------------- supplier payments ----------------
exports.listPayments = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const [total, rows] = await Promise.all([
    prisma.supplierPayment.count(),
    prisma.supplierPayment.findMany({ include: { order: { select: { number: true, supplier: { select: { name: true } } } } }, orderBy: { paidAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map((p) => ({ id: p.id, paidAt: p.paidAt, order: p.order.number, supplier: p.order.supplier.name, amount: num(p.amount), method: p.method, reference: p.reference })), meta: pageMeta(total, paging) });
});

exports.createPayment = asyncHandler(async (req, res) => {
  const b = req.body;
  const pay = await transact(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id: b.orderId }, include: { payments: true } });
    if (!po) throw ApiError.badRequest('Purchase order not found');
    if (!['APPROVED', 'COMPLETED'].includes(po.status)) throw ApiError.badRequest('Only approved orders can be paid');
    const paid = r2(po.payments.reduce((s, p) => s + num(p.amount), 0));
    const outstanding = r2(num(po.total) - paid);
    if (b.amount > outstanding + 0.005) throw ApiError.badRequest(`The amount exceeds the outstanding balance (${outstanding})`);
    const p = await tx.supplierPayment.create({ data: { orderId: po.id, amount: r2(b.amount), method: b.method, reference: b.reference, ...(b.paidAt ? { paidAt: b.paidAt } : {}) } });
    await post(tx, { description: `Supplier payment ${po.number}`, refType: 'SUPPLIER_PAYMENT', refId: p.id, userId: req.user.id, lines: [{ code: CODES.AP, debit: r2(b.amount) }, { code: CODES.CASH, credit: r2(b.amount) }] });
    if (r2(paid + b.amount) >= num(po.total)) await tx.purchaseOrder.update({ where: { id: po.id }, data: { paymentStatus: 'COMPLETED' } });
    return p;
  });
  await record(req, { action: 'CREATE', entity: 'SupplierPayment', entityId: pay.id, after: { orderId: b.orderId, amount: b.amount } });
  res.status(201).json({ data: { id: pay.id } });
});

exports.shapePO = shapePO;