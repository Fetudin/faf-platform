const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { userMap } = require('../../utils/helpers');
const { vatRate, termsDays, totals } = require('../../utils/money');
const { record } = require('../audit/audit.service');
const { post, reverseByRef, CODES } = require('../finance/posting');
const { notifyDistributor } = require('../notifications/notify.service');
const S = require('../inventory/stock.service');

const prodSel = { select: { id: true, sku: true, name: true, unit: true, costPrice: true } };

// ---------------- pricing ----------------
async function resolvePrices(distributorId, productIds) {
  const products = await prisma.product.findMany({ where: { id: { in: productIds }, deletedAt: null, kind: 'FINISHED_GOOD' } });
  if (products.length !== productIds.length) throw ApiError.badRequest('One or more products are not available for sale');
  let tier = null; let tierItems = [];
  if (distributorId) {
    const d = await prisma.distributor.findFirst({ where: { id: distributorId, deletedAt: null, isActive: true }, include: { tier: true } });
    if (!d) throw ApiError.badRequest('Distributor not found or inactive');
    tier = d.tier;
    if (tier) tierItems = await prisma.priceListItem.findMany({ where: { tierId: tier.id, productId: { in: productIds } } });
  }
  const special = Object.fromEntries(tierItems.map((i) => [i.productId, num(i.price)]));
  return Object.fromEntries(products.map((p) => [p.id, special[p.id] !== undefined ? special[p.id] : r2(num(p.basePrice) * (1 - (tier ? num(tier.discountPct) : 0) / 100))]));
}
async function buildLines(items, distributorId) {
  const ids = items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each product can appear only once');
  const prices = await resolvePrices(distributorId, ids);
  return items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice !== undefined ? r2(i.unitPrice) : prices[i.productId], discountPct: i.discountPct || 0 }));
}
async function checkParty(b) {
  if (b.customerId && !(await prisma.customer.findFirst({ where: { id: b.customerId, deletedAt: null } }))) throw ApiError.badRequest('Customer not found');
}
const shapeLine = (i) => ({ id: i.id, productId: i.productId, sku: i.product.sku, name: i.product.name, unit: i.product.unit, quantity: num(i.quantity), unitPrice: num(i.unitPrice), discountPct: num(i.discountPct) });
const partyOf = (o) => (o.customer || o.distributor || null);

// ---------------- customers ----------------
// (CRUD is generated in sales.routes.js)

// ---------------- price tiers ----------------
const tierInclude = { items: { include: { product: { select: { id: true, sku: true, name: true } } } }, _count: { select: { distributors: true } } };
const shapeTier = (t) => ({ id: t.id, name: t.name, discountPct: num(t.discountPct), distributors: t._count.distributors, items: t.items.map((i) => ({ productId: i.productId, sku: i.product.sku, name: i.product.name, price: num(i.price) })) });
exports.listTiers = asyncHandler(async (req, res) => {
  res.json({ data: (await prisma.priceTier.findMany({ include: tierInclude, orderBy: { name: 'asc' } })).map(shapeTier) });
});
exports.createTier = asyncHandler(async (req, res) => {
  const t = await prisma.priceTier.create({ data: req.body, include: tierInclude });
  await record(req, { action: 'CREATE', entity: 'PriceTier', entityId: t.id, after: req.body });
  res.status(201).json({ data: shapeTier(t) });
});
exports.updateTier = asyncHandler(async (req, res) => {
  const t = await prisma.priceTier.update({ where: { id: req.params.id }, data: req.body, include: tierInclude });
  await record(req, { action: 'UPDATE', entity: 'PriceTier', entityId: t.id, after: req.body });
  res.json({ data: shapeTier(t) });
});
exports.removeTier = asyncHandler(async (req, res) => {
  const t = await prisma.priceTier.findUnique({ where: { id: req.params.id }, include: tierInclude });
  if (!t) throw ApiError.notFound('Tier not found');
  if (t._count.distributors > 0) throw ApiError.conflict('Distributors use this tier. Move them first.', 'IN_USE');
  await prisma.priceTier.delete({ where: { id: t.id } });
  await record(req, { action: 'DELETE', entity: 'PriceTier', entityId: t.id, before: shapeTier(t) });
  res.json({ data: { message: 'Deleted' } });
});
exports.setTierPrices = asyncHandler(async (req, res) => {
  const t = await prisma.priceTier.findUnique({ where: { id: req.params.id } });
  if (!t) throw ApiError.notFound('Tier not found');
  const ids = req.body.items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each product can appear only once');
  if ((await prisma.product.count({ where: { id: { in: ids }, deletedAt: null, kind: 'FINISHED_GOOD' } })) !== ids.length) throw ApiError.badRequest('Prices can be set for finished goods only');
  await transact(async (tx) => {
    await tx.priceListItem.deleteMany({ where: { tierId: t.id } });
    if (ids.length) await tx.priceListItem.createMany({ data: req.body.items.map((i) => ({ tierId: t.id, productId: i.productId, price: r2(i.price) })) });
  });
  await record(req, { action: 'UPDATE_PRICES', entity: 'PriceTier', entityId: t.id, after: { count: ids.length } });
  res.json({ data: shapeTier(await prisma.priceTier.findUnique({ where: { id: t.id }, include: tierInclude })) });
});

// ---------------- sales orders ----------------
const orderInclude = {
  items: { include: { product: prodSel } }, customer: { select: { id: true, code: true, name: true } },
  distributor: { select: { id: true, code: true, name: true } }, history: { orderBy: { createdAt: 'asc' } }, invoices: { select: { id: true, number: true, status: true } },
};
const shapeOrder = (o, users = {}) => ({
  id: o.id, number: o.number, status: o.status, orderDate: o.orderDate, notes: o.notes, party: partyOf(o), partyType: o.distributorId ? 'Distributor' : 'Customer',
  subtotal: num(o.subtotal), discount: num(o.discount), vat: num(o.vat), total: num(o.total), items: o.items.map(shapeLine),
  invoices: o.invoices, history: o.history.map((h) => ({ id: h.id, status: h.status, note: h.note, at: h.createdAt, by: users[h.userId] || '' })),
});
async function getOrder(id) {
  const o = await prisma.salesOrder.findFirst({ where: { id, deletedAt: null }, include: orderInclude });
  if (!o) throw ApiError.notFound('Order not found');
  return o;
}
async function orderShape(id) {
  const o = await getOrder(id);
  return shapeOrder(o, await userMap(o.history.map((h) => h.userId)));
}
async function orderData(b) {
  await checkParty(b);
  const lines = await buildLines(b.items, b.distributorId);
  return { lines, t: totals(lines, await vatRate()) };
}

exports.listOrders = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = { deletedAt: null };
  if (q.status) where.status = q.status;
  if (q.search) where.number = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.salesOrder.count({ where }),
    prisma.salesOrder.findMany({ where, include: orderInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const users = await userMap(rows.flatMap((o) => o.history.map((h) => h.userId)));
  res.json({ data: rows.map((o) => shapeOrder(o, users)), meta: pageMeta(total, paging) });
});

exports.createOrder = asyncHandler(async (req, res) => {
  const b = req.body;
  const { lines, t } = await orderData(b);
  const row = await createWithNumber({ prefix: 'SO', model: 'salesOrder' }, (number) =>
    prisma.salesOrder.create({
      data: {
        number, customerId: b.customerId, distributorId: b.distributorId, notes: b.notes, subtotal: t.gross, discount: t.discount, vat: t.vat, total: t.total, createdById: req.user.id,
        items: { create: lines }, history: { create: { status: 'REQUESTED', userId: req.user.id, note: 'Created by staff' } },
      },
    }));
  await record(req, { action: 'CREATE', entity: 'SalesOrder', entityId: row.id, after: { number: row.number, total: t.total } });
  res.status(201).json({ data: await orderShape(row.id) });
});

exports.updateOrder = asyncHandler(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (o.status !== 'REQUESTED') throw ApiError.badRequest('Only orders that are not yet approved can be edited');
  const data = {};
  if (req.body.notes !== undefined) data.notes = req.body.notes;
  if (req.body.items) {
    const { lines, t } = await orderData({ customerId: o.customerId, distributorId: o.distributorId, items: req.body.items });
    Object.assign(data, { subtotal: t.gross, discount: t.discount, vat: t.vat, total: t.total, items: { deleteMany: {}, create: lines } });
  }
  await prisma.salesOrder.update({ where: { id: o.id }, data });
  await record(req, { action: 'UPDATE', entity: 'SalesOrder', entityId: o.id });
  res.json({ data: await orderShape(o.id) });
});

exports.removeOrder = asyncHandler(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (!['REQUESTED', 'CANCELLED'].includes(o.status)) throw ApiError.badRequest('Only new or cancelled orders can be deleted');
  await prisma.salesOrder.update({ where: { id: o.id }, data: { deletedAt: new Date() } });
  await record(req, { action: 'DELETE', entity: 'SalesOrder', entityId: o.id, before: { number: o.number } });
  res.json({ data: { message: 'Deleted' } });
});

const FLOW = {
  REQUESTED: ['APPROVED', 'CANCELLED'], APPROVED: ['IN_PRODUCTION', 'READY', 'CANCELLED'],
  IN_PRODUCTION: ['READY', 'CANCELLED'], READY: ['SHIPPED', 'CANCELLED'], SHIPPED: ['DELIVERED'],
};
async function outstandingFor(o) {
  const invs = await prisma.invoice.findMany({
    where: { ...(o.distributorId ? { distributorId: o.distributorId } : { customerId: o.customerId }), status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
    select: { total: true, paidAmount: true },
  });
  return r2(invs.reduce((s, i) => s + num(i.total) - num(i.paidAmount), 0));
}

exports.setStatus = asyncHandler(async (req, res) => {
  const { status, warehouseId, note } = req.body;
  const o = await getOrder(req.params.id);
  if (!(FLOW[o.status] || []).includes(status)) throw ApiError.badRequest(`An order that is ${o.status} cannot move to ${status}`);
  if (status === 'APPROVED' && !req.user.isSuperAdmin && !req.user.permissions.has('sales:APPROVE')) throw ApiError.forbidden('You cannot approve orders');

  if (status === 'APPROVED') {
    const limit = num(o.distributorId ? (await prisma.distributor.findUnique({ where: { id: o.distributorId }, select: { creditLimit: true } })).creditLimit
      : (await prisma.customer.findUnique({ where: { id: o.customerId }, select: { creditLimit: true } })).creditLimit);
    if (limit > 0) {
      const out = await outstandingFor(o);
      if (out + num(o.total) > limit) throw ApiError.conflict(`Credit limit exceeded: outstanding ${out} + this order ${num(o.total)} is above the limit of ${limit}`, 'CREDIT_LIMIT');
    }
  }

  const lowIds = [];
  await transact(async (tx) => {
    if (status === 'SHIPPED') {
      if (!warehouseId) throw ApiError.badRequest('Choose the warehouse to ship from');
      if (!(await tx.warehouse.findFirst({ where: { id: warehouseId, isActive: true } }))) throw ApiError.badRequest('Warehouse not found');
      let cogs = 0;
      for (const it of o.items) {
        await S.allocate(tx, { type: 'OUT', productId: it.productId, warehouseId, qty: num(it.quantity), releasedOnly: true, refType: 'SalesOrder', refId: o.id, note: o.number, userId: req.user.id, what: it.product.sku });
        cogs += num(it.quantity) * num(it.product.costPrice);
        lowIds.push(it.productId);
      }
      cogs = r2(cogs);
      if (cogs > 0) await post(tx, { description: `Cost of goods sold ${o.number}`, refType: 'SHIPMENT', refId: o.id, userId: req.user.id, lines: [{ code: CODES.COGS, debit: cogs }, { code: CODES.INVENTORY, credit: cogs }] });
    }
    await tx.salesOrder.update({ where: { id: o.id }, data: { status } });
    await tx.orderStatusHistory.create({ data: { orderId: o.id, status, note, userId: req.user.id } });
  });
  await S.lowStockCheck(lowIds);
  await notifyDistributor(o.distributorId, { title: `Order ${o.number}: ${status.replace('_', ' ').toLowerCase()}`, body: note || 'Your order status was updated.', link: '/app/portal/orders' });
  await record(req, { action: `ORDER_${status}`, entity: 'SalesOrder', entityId: o.id, before: { status: o.status }, after: { status, warehouseId } });
  res.json({ data: await orderShape(o.id) });
});

// ---------------- quotations ----------------
const quoteInclude = { items: { include: { product: prodSel } }, customer: { select: { id: true, code: true, name: true } }, distributor: { select: { id: true, code: true, name: true } } };
const shapeQuote = (q) => ({
  id: q.id, number: q.number, status: q.status, validUntil: q.validUntil, createdAt: q.createdAt, party: partyOf(q), partyType: q.distributorId ? 'Distributor' : 'Customer',
  total: num(q.total), items: q.items.map(shapeLine),
});
async function getQuote(id) {
  const q = await prisma.quotation.findUnique({ where: { id }, include: quoteInclude });
  if (!q) throw ApiError.notFound('Quotation not found');
  return q;
}
exports.listQuotations = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) where.number = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.quotation.count({ where }),
    prisma.quotation.findMany({ where, include: quoteInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeQuote), meta: pageMeta(total, paging) });
});
exports.createQuotation = asyncHandler(async (req, res) => {
  const b = req.body;
  const { lines, t } = await orderData(b);
  const row = await createWithNumber({ prefix: 'QT', model: 'quotation' }, (number) =>
    prisma.quotation.create({ data: { number, customerId: b.customerId, distributorId: b.distributorId, validUntil: b.validUntil, total: t.total, items: { create: lines } }, include: quoteInclude }));
  await record(req, { action: 'CREATE', entity: 'Quotation', entityId: row.id, after: { number: row.number, total: t.total } });
  res.status(201).json({ data: shapeQuote(row) });
});
exports.updateQuotation = asyncHandler(async (req, res) => {
  const q = await getQuote(req.params.id);
  if (q.status !== 'DRAFT') throw ApiError.badRequest('Only draft quotations can be edited');
  const data = {};
  if (req.body.validUntil !== undefined) data.validUntil = req.body.validUntil;
  if (req.body.items) {
    const { lines, t } = await orderData({ customerId: q.customerId, distributorId: q.distributorId, items: req.body.items });
    Object.assign(data, { total: t.total, items: { deleteMany: {}, create: lines } });
  }
  const row = await prisma.quotation.update({ where: { id: q.id }, data, include: quoteInclude });
  await record(req, { action: 'UPDATE', entity: 'Quotation', entityId: q.id });
  res.json({ data: shapeQuote(row) });
});
exports.removeQuotation = asyncHandler(async (req, res) => {
  const q = await getQuote(req.params.id);
  if (q.status !== 'DRAFT') throw ApiError.badRequest('Only draft quotations can be deleted');
  await prisma.quotation.delete({ where: { id: q.id } });
  await record(req, { action: 'DELETE', entity: 'Quotation', entityId: q.id, before: { number: q.number } });
  res.json({ data: { message: 'Deleted' } });
});
const QFLOW = { DRAFT: ['PENDING', 'CANCELLED'], PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'], APPROVED: ['CANCELLED'] };
exports.quotationStatus = asyncHandler(async (req, res) => {
  const q = await getQuote(req.params.id);
  if (!(QFLOW[q.status] || []).includes(req.body.status)) throw ApiError.badRequest(`A quotation that is ${q.status} cannot move to ${req.body.status}`);
  await prisma.quotation.update({ where: { id: q.id }, data: { status: req.body.status } });
  await record(req, { action: `QUOTE_${req.body.status}`, entity: 'Quotation', entityId: q.id, before: { status: q.status } });
  res.json({ data: shapeQuote(await getQuote(q.id)) });
});
exports.convertQuotation = asyncHandler(async (req, res) => {
  const q = await getQuote(req.params.id);
  if (q.status !== 'APPROVED') throw ApiError.badRequest('Only accepted quotations can be converted');
  if (q.validUntil && q.validUntil < new Date()) throw ApiError.badRequest('This quotation has expired');
  const { lines, t } = await orderData({ customerId: q.customerId, distributorId: q.distributorId, items: q.items.map((i) => ({ productId: i.productId, quantity: num(i.quantity), unitPrice: num(i.unitPrice), discountPct: num(i.discountPct) })) });
  const row = await createWithNumber({ prefix: 'SO', model: 'salesOrder' }, (number) => transact(async (tx) => {
    const created = await tx.salesOrder.create({
      data: {
        number, customerId: q.customerId, distributorId: q.distributorId, notes: `From quotation ${q.number}`, subtotal: t.gross, discount: t.discount, vat: t.vat, total: t.total, createdById: req.user.id,
        items: { create: lines }, history: { create: { status: 'REQUESTED', userId: req.user.id, note: `Converted from ${q.number}` } },
      },
    });
    await tx.quotation.update({ where: { id: q.id }, data: { status: 'COMPLETED' } });
    return created;
  }));
  await record(req, { action: 'CONVERT', entity: 'Quotation', entityId: q.id, after: { order: row.number } });
  res.status(201).json({ data: await orderShape(row.id) });
});