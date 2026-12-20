const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape, emailSchema, passwordSchema, phoneSchema } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { uuid, qty, str, optStr } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { vatRate, totals } = require('../../utils/money');
const { getSetting } = require('../../utils/helpers');
const { record } = require('../audit/audit.service');
const { notifyPermission } = require('../notifications/notify.service');
const { DISTRIBUTOR_ROLE } = require('../../config/modules');

router.use(authenticate);
// Every portal query below uses req.user.distributorId. It is never read from the request.
router.use((req, res, next) => (req.user.type === 'DISTRIBUTOR' && req.user.distributorId ? next() : next(ApiError.forbidden('Distributor account required'))));
const V = authorize('portal', 'VIEW');
const C = authorize('portal', 'CREATE');
const E = authorize('portal', 'EDIT');
const did = (req) => req.user.distributorId;

// ---------- pricing and stock ----------
async function priceMap(distributorId, products) {
  const d = await prisma.distributor.findUnique({ where: { id: distributorId }, include: { tier: true } });
  const items = d && d.tier ? await prisma.priceListItem.findMany({ where: { tierId: d.tier.id, productId: { in: products.map((p) => p.id) } } }) : [];
  const special = Object.fromEntries(items.map((i) => [i.productId, num(i.price)]));
  const disc = d && d.tier ? num(d.tier.discountPct) : 0;
  return Object.fromEntries(products.map((p) => [p.id, special[p.id] !== undefined ? special[p.id] : r2(num(p.basePrice) * (1 - disc / 100))]));
}
async function stockMap(ids) {
  const lv = await prisma.stockLevel.findMany({ where: { productId: { in: ids }, quantity: { gt: 0 } }, include: { batch: { select: { status: true } } } });
  const m = {};
  for (const l of lv) if (!l.batch || l.batch.status === 'RELEASED') m[l.productId] = (m[l.productId] || 0) + num(l.quantity);
  return m;
}
async function buildLines(distributorId, items) {
  const ids = items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each product can appear only once');
  const products = await prisma.product.findMany({ where: { id: { in: ids }, deletedAt: null, kind: 'FINISHED_GOOD' } });
  if (products.length !== ids.length) throw ApiError.badRequest('One or more products are not available');
  const prices = await priceMap(distributorId, products);
  const bad = products.find((x) => !(prices[x.id] > 0));
  if (bad) throw ApiError.badRequest(`Product ${bad.sku} has no price yet. Please contact FAF sales.`);
  return items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: prices[i.productId], discountPct: 0 }));
}

// ---------- dashboard ----------
router.get('/dashboard', V, asyncHandler(async (req, res) => {
  const d = await prisma.distributor.findUnique({ where: { id: did(req) }, include: { tier: { select: { name: true } } } });
  const [invoices, orders] = await Promise.all([
    prisma.invoice.findMany({ where: { distributorId: did(req), status: { notIn: ['DRAFT', 'VOID'] } }, select: { total: true, paidAmount: true, status: true } }),
    prisma.salesOrder.findMany({ where: { distributorId: did(req), deletedAt: null, status: { not: 'CANCELLED' } }, orderBy: { createdAt: 'desc' }, include: { items: true } }),
  ]);
  const months = [];
  for (let i = 5; i >= 0; i -= 1) { const x = new Date(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - i); months.push(x.toISOString().slice(0, 7)); }
  const vol = Object.fromEntries(months.map((m) => [m, { month: m, amount: 0, units: 0 }]));
  for (const o of orders) {
    const k = o.createdAt.toISOString().slice(0, 7);
    if (vol[k]) { vol[k].amount = r2(vol[k].amount + num(o.total)); vol[k].units += o.items.reduce((s, i) => s + num(i.quantity), 0); }
  }
  const outstanding = r2(invoices.filter((i) => ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status)).reduce((s, i) => s + num(i.total) - num(i.paidAmount), 0));
  res.json({ data: {
    distributor: { name: d.name, code: d.code, tier: d.tier && d.tier.name },
    totalPurchases: r2(invoices.reduce((s, i) => s + num(i.total), 0)), outstanding, creditLimit: num(d.creditLimit),
    availableCredit: num(d.creditLimit) > 0 ? r2(num(d.creditLimit) - outstanding) : null,
    monthly: Object.values(vol), openOrders: orders.filter((o) => !['DELIVERED', 'RETURNED'].includes(o.status)).length,
    recentOrders: orders.slice(0, 5).map((o) => ({ id: o.id, number: o.number, status: o.status, total: num(o.total), date: o.createdAt })),
  } });
}));

// ---------- catalog ----------
router.get('/products', V, validate({ query: z.object({ ...pagingShape, search: str(80).optional() }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  let rows = await prisma.product.findMany({ where: { deletedAt: null, kind: 'FINISHED_GOOD' }, include: { category: { select: { name: true } }, images: { orderBy: { sortOrder: 'asc' }, take: 1 } }, orderBy: { sku: 'asc' } });
  if (req.query.search) { const n = req.query.search.toLowerCase(); rows = rows.filter((r) => `${r.sku} ${JSON.stringify(r.name)}`.toLowerCase().includes(n)); }
  const total = rows.length;
  rows = rows.slice(paging.skip, paging.skip + paging.limit);
  const [prices, stock] = await Promise.all([priceMap(did(req), rows), stockMap(rows.map((r) => r.id))]);
  res.json({ data: rows.map((r) => {
    const q = stock[r.id] || 0;
    return { id: r.id, sku: r.sku, name: r.name, unit: r.unit, category: r.category.name, image: r.images[0] ? r.images[0].url : null, price: prices[r.id], availability: q <= 0 ? 'OUT' : num(r.minStockLevel) > 0 && q <= num(r.minStockLevel) ? 'LOW' : 'IN_STOCK' };
  }), meta: pageMeta(total, paging) });
}));

// ---------- orders ----------
const ordInc = { items: { include: { product: { select: { sku: true, name: true, unit: true } } } }, history: { orderBy: { createdAt: 'asc' } }, invoices: { select: { id: true, number: true, status: true } } };
const shapeOrd = (o) => ({
  id: o.id, number: o.number, status: o.status, date: o.orderDate, notes: o.notes, subtotal: num(o.subtotal), discount: num(o.discount), vat: num(o.vat), total: num(o.total),
  items: o.items.map((i) => ({ sku: i.product.sku, name: i.product.name, unit: i.product.unit, quantity: num(i.quantity), unitPrice: num(i.unitPrice) })),
  timeline: o.history.map((h) => ({ status: h.status, at: h.createdAt, note: h.note })), invoices: o.invoices,
});
const orderBody = z.object({ notes: optStr(500), items: z.array(z.object({ productId: uuid, quantity: qty })).min(1).max(60) });
async function placeOrder(req, items, notes, note) {
  const lines = await buildLines(did(req), items);
  const t = totals(lines, await vatRate());
  const row = await createWithNumber({ prefix: 'SO', model: 'salesOrder' }, (number) => prisma.salesOrder.create({
    data: { number, distributorId: did(req), notes, subtotal: t.gross, discount: t.discount, vat: t.vat, total: t.total, createdById: req.user.id,
      items: { create: lines }, history: { create: { status: 'REQUESTED', userId: req.user.id, note } } },
    include: ordInc }));
  await notifyPermission('sales', 'APPROVE', { title: 'New distributor order', body: `${row.number} (${t.total} ETB)`, link: '/app/sales' });
  await record(req, { action: 'PORTAL_ORDER', entity: 'SalesOrder', entityId: row.id, after: { number: row.number, total: t.total } });
  return shapeOrd(row);
}
router.get('/orders', V, validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { distributorId: did(req), deletedAt: null };
  const [total, rows] = await Promise.all([prisma.salesOrder.count({ where }), prisma.salesOrder.findMany({ where, include: ordInc, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit })]);
  res.json({ data: rows.map(shapeOrd), meta: pageMeta(total, paging) });
}));
router.post('/orders', C, validate({ body: orderBody }), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await placeOrder(req, req.body.items, req.body.notes, 'Placed by distributor') });
}));
router.post('/orders/:id/reorder', C, validate({ params: idParam }), asyncHandler(async (req, res) => {
  const o = await prisma.salesOrder.findFirst({ where: { id: req.params.id, distributorId: did(req), deletedAt: null }, include: { items: true } });
  if (!o) throw ApiError.notFound('Order not found');
  res.status(201).json({ data: await placeOrder(req, o.items.map((i) => ({ productId: i.productId, quantity: num(i.quantity) })), `Reorder of ${o.number}`, `Reorder of ${o.number}`) });
}));
router.post('/orders/:id/cancel', C, validate({ params: idParam }), asyncHandler(async (req, res) => {
  const o = await prisma.salesOrder.findFirst({ where: { id: req.params.id, distributorId: did(req), deletedAt: null } });
  if (!o) throw ApiError.notFound('Order not found');
  if (o.status !== 'REQUESTED') throw ApiError.badRequest('Only orders that are not yet approved can be cancelled. Send a request instead.');
  await prisma.$transaction([prisma.salesOrder.update({ where: { id: o.id }, data: { status: 'CANCELLED' } }), prisma.orderStatusHistory.create({ data: { orderId: o.id, status: 'CANCELLED', userId: req.user.id, note: 'Cancelled by distributor' } })]);
  await record(req, { action: 'PORTAL_CANCEL', entity: 'SalesOrder', entityId: o.id });
  res.json({ data: { ok: true } });
}));

// ---------- invoices, payments, statement ----------
const invOut = (i) => ({ id: i.id, number: i.number, status: i.status, issueDate: i.issueDate, dueDate: i.dueDate, total: num(i.total), vat: num(i.vat), paid: num(i.paidAmount), outstanding: r2(num(i.total) - num(i.paidAmount)), order: i.order && i.order.number });
router.get('/invoices', V, validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { distributorId: did(req), status: { notIn: ['DRAFT', 'VOID'] } };
  const [total, rows] = await Promise.all([prisma.invoice.count({ where }), prisma.invoice.findMany({ where, include: { order: { select: { number: true } } }, orderBy: { issueDate: 'desc' }, skip: paging.skip, take: paging.limit })]);
  res.json({ data: rows.map(invOut), meta: pageMeta(total, paging) });
}));
router.get('/payments', V, validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { invoice: { distributorId: did(req) } };
  const [total, rows] = await Promise.all([prisma.payment.count({ where }), prisma.payment.findMany({ where, include: { invoice: { select: { number: true } } }, orderBy: { paidAt: 'desc' }, skip: paging.skip, take: paging.limit })]);
  res.json({ data: rows.map((p) => ({ id: p.id, date: p.paidAt, invoice: p.invoice.number, amount: num(p.amount), method: p.method, reference: p.reference })), meta: pageMeta(total, paging) });
}));
router.get('/statement', V, asyncHandler(async (req, res) => {
  const [inv, pay] = await Promise.all([
    prisma.invoice.findMany({ where: { distributorId: did(req), status: { notIn: ['DRAFT', 'VOID'] } }, select: { number: true, issueDate: true, total: true } }),
    prisma.payment.findMany({ where: { invoice: { distributorId: did(req) } }, select: { paidAt: true, amount: true, method: true, invoice: { select: { number: true } } } }),
  ]);
  const lines = [...inv.map((i) => ({ date: i.issueDate, text: `Invoice ${i.number}`, debit: num(i.total), credit: 0 })), ...pay.map((p) => ({ date: p.paidAt, text: `Payment ${p.invoice.number} (${p.method})`, debit: 0, credit: num(p.amount) }))]
    .sort((a, b) => a.date - b.date);
  let bal = 0;
  const rows = lines.map((l) => { bal = r2(bal + l.debit - l.credit); return { ...l, balance: bal }; });
  res.json({ data: { rows, balance: bal } });
}));

// ---------- requests (chat-style threads) ----------
const TYPES = ['NEW_ORDER', 'RETURN', 'COMPLAINT', 'PRICE_QUOTE', 'SAMPLE', 'SUPPORT'];
const fileUrl = z.string().trim().max(600).regex(/^https:\/\//i, 'Invalid file link');
const reqInc = { messages: { include: { author: { select: { fullName: true, type: true } } }, orderBy: { createdAt: 'asc' } } };
const shapeReq = (r, withMsgs) => ({
  id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject, body: r.body, createdAt: r.createdAt, updatedAt: r.updatedAt, attachments: (r.payload && r.payload.attachments) || [],
  ...(withMsgs ? { messages: r.messages.map((m) => ({ id: m.id, by: m.author.fullName, fromStaff: m.author.type === 'STAFF', body: m.body, createdAt: m.createdAt })) } : {}),
});
router.get('/requests', V, validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { distributorId: did(req) };
  const [total, rows] = await Promise.all([prisma.request.count({ where }), prisma.request.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: paging.skip, take: paging.limit })]);
  res.json({ data: rows.map((r) => shapeReq(r)), meta: pageMeta(total, paging) });
}));
router.post('/requests', C, validate({ body: z.object({ type: z.enum(TYPES), subject: str(150, 3), body: str(3000, 3), attachments: z.array(fileUrl).max(5).default([]) }) }), asyncHandler(async (req, res) => {
  const b = req.body;
  const row = await createWithNumber({ prefix: 'REQ', model: 'request' }, (number) => prisma.request.create({
    data: { number, type: b.type, subject: b.subject, body: b.body, distributorId: did(req), createdById: req.user.id, payload: { attachments: b.attachments } } }));
  await notifyPermission('requests', 'VIEW', { title: `New ${b.type.replace('_', ' ').toLowerCase()} request`, body: `${row.number}: ${b.subject}`, link: '/app/erp/requests' });
  await record(req, { action: 'PORTAL_REQUEST', entity: 'Request', entityId: row.id, after: { number: row.number, type: b.type } });
  res.status(201).json({ data: shapeReq(row) });
}));
router.get('/requests/:id', V, validate({ params: idParam }), asyncHandler(async (req, res) => {
  const r = await prisma.request.findFirst({ where: { id: req.params.id, distributorId: did(req) }, include: reqInc });
  if (!r) throw ApiError.notFound('Request not found');
  res.json({ data: shapeReq(r, true) });
}));
router.post('/requests/:id/messages', C, validate({ params: idParam, body: z.object({ body: str(3000, 1) }) }), asyncHandler(async (req, res) => {
  const r = await prisma.request.findFirst({ where: { id: req.params.id, distributorId: did(req) } });
  if (!r) throw ApiError.notFound('Request not found');
  if (r.status === 'CLOSED') throw ApiError.badRequest('This request is closed. Open a new one.');
  await prisma.$transaction([prisma.requestMessage.create({ data: { requestId: r.id, authorId: req.user.id, body: req.body.body } }), prisma.request.update({ where: { id: r.id }, data: { updatedAt: new Date() } })]);
  if (r.assignedToId) await prisma.notification.create({ data: { userId: r.assignedToId, title: `Reply on ${r.number}`, body: req.body.body.slice(0, 80), link: '/app/erp/requests' } });
  else await notifyPermission('requests', 'VIEW', { title: `Reply on ${r.number}`, body: req.body.body.slice(0, 80), link: '/app/erp/requests' });
  res.status(201).json({ data: { ok: true } });
}));

// ---------- marketing materials, profile, sub-users ----------
router.get('/materials', V, asyncHandler(async (req, res) => {
  const docs = await prisma.document.findMany({ where: { isCompanyWide: true, category: { in: ['Marketing', 'Catalog', 'Price list'] } }, orderBy: { createdAt: 'desc' } });
  const catalog = await getSetting('site.catalog_url', '');
  res.json({ data: { catalog: catalog || null, files: docs.map((d) => ({ id: d.id, title: d.title, category: d.category, url: d.fileId })) } });
}));
router.get('/profile', V, asyncHandler(async (req, res) => {
  const d = await prisma.distributor.findUnique({ where: { id: did(req) }, include: { tier: { select: { name: true } } } });
  res.json({ data: { code: d.code, name: d.name, tin: d.tin, contactName: d.contactName, phone: d.phone, email: d.email, address: d.address, region: d.region, city: d.city, tier: d.tier && d.tier.name } });
}));
router.patch('/profile', E, validate({ body: z.object({ contactName: str(100, 2).optional(), phone: phoneSchema.optional(), address: optStr(250), city: optStr(80) }) }), asyncHandler(async (req, res) => {
  const before = await prisma.distributor.findUnique({ where: { id: did(req) } });
  await prisma.distributor.update({ where: { id: did(req) }, data: req.body });
  await record(req, { action: 'PORTAL_PROFILE', entity: 'Distributor', entityId: did(req), before: { phone: before.phone, address: before.address }, after: req.body });
  res.json({ data: { ok: true } });
}));
router.get('/users', V, asyncHandler(async (req, res) => {
  const rows = await prisma.user.findMany({ where: { distributorId: did(req), deletedAt: null }, select: { id: true, fullName: true, email: true, isActive: true, lastLoginAt: true }, orderBy: { fullName: 'asc' } });
  res.json({ data: rows });
}));
router.post('/users', E, validate({ body: z.object({ fullName: str(120, 2), email: emailSchema, password: passwordSchema }) }), asyncHandler(async (req, res) => {
  const role = await prisma.role.findUnique({ where: { name: DISTRIBUTOR_ROLE } });
  const u = await prisma.user.create({
    data: { email: req.body.email, fullName: req.body.fullName, type: 'DISTRIBUTOR', distributorId: did(req), passwordHash: await bcrypt.hash(req.body.password, 12), roles: { create: [{ roleId: role.id }] } },
    select: { id: true, fullName: true, email: true },
  });
  await record(req, { action: 'PORTAL_USER_CREATE', entity: 'User', entityId: u.id, after: { email: u.email } });
  res.status(201).json({ data: u });
}));
router.post('/users/:id/toggle-active', E, validate({ params: idParam }), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw ApiError.badRequest('You cannot disable your own account');
  const u = await prisma.user.findFirst({ where: { id: req.params.id, distributorId: did(req), deletedAt: null } });
  if (!u) throw ApiError.notFound('User not found');
  await prisma.user.update({ where: { id: u.id }, data: { isActive: !u.isActive } });
  await record(req, { action: u.isActive ? 'PORTAL_USER_DISABLE' : 'PORTAL_USER_ENABLE', entity: 'User', entityId: u.id });
  res.json({ data: { isActive: !u.isActive } });
}));

module.exports = router;