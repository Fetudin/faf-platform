const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { termsDays } = require('../../utils/money');
const { record } = require('../audit/audit.service');
const { post, reverseByRef, CODES } = require('../finance/posting');
const { notifyDistributor } = require('../notifications/notify.service');
const S = require('../inventory/stock.service');

const prodSel = { select: { id: true, sku: true, name: true, unit: true, costPrice: true } };
const partyOf = (o) => o.customer || o.distributor || null;
const shapeLine = (i) => ({ id: i.id, productId: i.productId, sku: i.product.sku, name: i.product.name, unit: i.product.unit, quantity: num(i.quantity), unitPrice: num(i.unitPrice), discountPct: num(i.discountPct) });

// ---------------- invoices ----------------
const invInclude = {
  items: { include: { product: prodSel } }, payments: { orderBy: { paidAt: 'asc' } }, order: { select: { number: true } },
  customer: { select: { id: true, name: true } }, distributor: { select: { id: true, name: true } },
};
const shapeInv = (i) => {
  const out = r2(num(i.total) - num(i.paidAmount));
  return {
    id: i.id, number: i.number, status: i.status, issueDate: i.issueDate, dueDate: i.dueDate, order: i.order && i.order.number, party: partyOf(i),
    subtotal: num(i.subtotal), vat: num(i.vat), total: num(i.total), paidAmount: num(i.paidAmount), outstanding: out,
    isOverdue: ['ISSUED', 'PARTIALLY_PAID'].includes(i.status) && !!i.dueDate && i.dueDate < new Date() && out > 0,
    items: i.items.map(shapeLine), payments: i.payments.map((p) => ({ id: p.id, amount: num(p.amount), method: p.method, reference: p.reference, paidAt: p.paidAt })),
  };
};
async function getInvoice(id) {
  const i = await prisma.invoice.findUnique({ where: { id }, include: invInclude });
  if (!i) throw ApiError.notFound('Invoice not found');
  return i;
}

exports.listInvoices = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) where.number = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({ where, include: invInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeInv), meta: pageMeta(total, paging) });
});

exports.createInvoice = asyncHandler(async (req, res) => {
  const o = await prisma.salesOrder.findFirst({
    where: { id: req.body.orderId, deletedAt: null },
    include: { items: true, invoices: { select: { number: true, status: true } } },
  });
  if (!o) throw ApiError.badRequest('Order not found');
  if (['REQUESTED', 'CANCELLED'].includes(o.status)) throw ApiError.badRequest('Approve the order before invoicing it');
  const live = o.invoices.find((i) => i.status !== 'VOID');
  if (live) throw ApiError.badRequest(`This order already has invoice ${live.number}`);
  const row = await createWithNumber({ prefix: 'INV', model: 'invoice' }, (number) =>
    prisma.invoice.create({
      data: {
        number, orderId: o.id, customerId: o.customerId, distributorId: o.distributorId,
        subtotal: r2(num(o.subtotal) - num(o.discount)), vat: o.vat, total: o.total,
        items: { create: o.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, discountPct: i.discountPct })) },
      },
      include: invInclude,
    }));
  await record(req, { action: 'CREATE', entity: 'Invoice', entityId: row.id, after: { number: row.number, total: num(row.total) } });
  res.status(201).json({ data: shapeInv(row) });
});

exports.issueInvoice = asyncHandler(async (req, res) => {
  const i = await getInvoice(req.params.id);
  if (i.status !== 'DRAFT') throw ApiError.badRequest('Only draft invoices can be issued');
  const days = await termsDays();
  const now = new Date();
  const due = new Date(now.getTime() + days * 86400000);
  await transact(async (tx) => {
    await tx.invoice.update({ where: { id: i.id }, data: { status: 'ISSUED', issueDate: now, dueDate: due } });
    await post(tx, {
      description: `Invoice ${i.number}`, refType: 'INVOICE', refId: i.id, userId: req.user.id,
      lines: [{ code: CODES.AR, debit: num(i.total) }, { code: CODES.REVENUE, credit: num(i.subtotal) }, { code: CODES.VAT_OUT, credit: num(i.vat) }],
    });
  });
  await notifyDistributor(i.distributorId, { title: `Invoice ${i.number} issued`, body: `${num(i.total)} ETB, due ${due.toLocaleDateString('en-GB')}`, link: '/app/portal/invoices' });
  await record(req, { action: 'ISSUE', entity: 'Invoice', entityId: i.id, after: { dueDate: due } });
  res.json({ data: shapeInv(await getInvoice(i.id)) });
});

exports.voidInvoice = asyncHandler(async (req, res) => {
  const i = await getInvoice(req.params.id);
  if (!['DRAFT', 'ISSUED', 'OVERDUE'].includes(i.status)) throw ApiError.badRequest(`A ${i.status} invoice cannot be voided`);
  if (num(i.paidAmount) > 0) throw ApiError.badRequest('This invoice has payments and cannot be voided');
  await transact(async (tx) => {
    await tx.invoice.update({ where: { id: i.id }, data: { status: 'VOID' } });
    if (i.status !== 'DRAFT') await reverseByRef(tx, 'INVOICE', i.id, req.user.id, `Void invoice ${i.number}`);
  });
  await record(req, { action: 'VOID', entity: 'Invoice', entityId: i.id, before: { status: i.status } });
  res.json({ data: shapeInv(await getInvoice(i.id)) });
});

// ---------------- customer payments ----------------
exports.listPayments = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const [total, rows] = await Promise.all([
    prisma.payment.count(),
    prisma.payment.findMany({
      include: { invoice: { select: { number: true, customer: { select: { name: true } }, distributor: { select: { name: true } } } } },
      orderBy: { paidAt: 'desc' }, skip: paging.skip, take: paging.limit,
    }),
  ]);
  res.json({
    data: rows.map((p) => ({ id: p.id, paidAt: p.paidAt, invoice: p.invoice.number, party: (partyOf(p.invoice) || {}).name || '', amount: num(p.amount), method: p.method, reference: p.reference })),
    meta: pageMeta(total, paging),
  });
});

exports.createPayment = asyncHandler(async (req, res) => {
  const b = req.body;
  const pay = await transact(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: b.invoiceId } });
    if (!inv) throw ApiError.badRequest('Invoice not found');
    if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(inv.status)) throw ApiError.badRequest(`A ${inv.status} invoice cannot receive payments`);
    const outstanding = r2(num(inv.total) - num(inv.paidAmount));
    if (b.amount > outstanding + 0.005) throw ApiError.badRequest(`The amount exceeds the outstanding balance (${outstanding})`);
    const p = await tx.payment.create({ data: { invoiceId: inv.id, amount: r2(b.amount), method: b.method, reference: b.reference, receivedById: req.user.id, ...(b.paidAt ? { paidAt: b.paidAt } : {}) } });
    const paid = r2(num(inv.paidAmount) + b.amount);
    await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: paid, status: paid >= num(inv.total) ? 'PAID' : 'PARTIALLY_PAID' } });
    await post(tx, { description: `Payment for ${inv.number}`, refType: 'PAYMENT', refId: p.id, userId: req.user.id, lines: [{ code: CODES.CASH, debit: r2(b.amount) }, { code: CODES.AR, credit: r2(b.amount) }] });
    return { p, inv };
  });
  await notifyDistributor(pay.inv.distributorId, { title: `Payment received for ${pay.inv.number}`, body: `${r2(b.amount)} ETB, thank you.`, link: '/app/portal/invoices' });
  await record(req, { action: 'CREATE', entity: 'Payment', entityId: pay.p.id, after: { invoiceId: b.invoiceId, amount: b.amount } });
  res.status(201).json({ data: { id: pay.p.id } });
});

// ---------------- returns ----------------
exports.listReturns = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const [total, rows] = await Promise.all([
    prisma.salesReturn.count(),
    prisma.salesReturn.findMany({ include: { order: { select: { number: true } } }, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const prods = await prisma.product.findMany({ where: { id: { in: rows.map((r) => r.productId) } }, select: { id: true, sku: true, name: true, unit: true } });
  const pm = Object.fromEntries(prods.map((p) => [p.id, p]));
  res.json({
    data: rows.map((r) => ({ id: r.id, number: r.number, status: r.status, createdAt: r.createdAt, order: r.order.number, sku: pm[r.productId] && pm[r.productId].sku, name: pm[r.productId] && pm[r.productId].name, unit: pm[r.productId] && pm[r.productId].unit, quantity: num(r.quantity), reason: r.reason })),
    meta: pageMeta(total, paging),
  });
});

exports.createReturn = asyncHandler(async (req, res) => {
  const b = req.body;
  const o = await prisma.salesOrder.findFirst({ where: { id: b.orderId, deletedAt: null }, include: { items: true } });
  if (!o) throw ApiError.badRequest('Order not found');
  if (!['SHIPPED', 'DELIVERED'].includes(o.status)) throw ApiError.badRequest('Only shipped or delivered orders can have returns');
  const line = o.items.find((i) => i.productId === b.productId);
  if (!line) throw ApiError.badRequest('This product is not on the order');
  const used = await prisma.salesReturn.aggregate({ where: { orderId: o.id, productId: b.productId, status: { in: ['PENDING', 'APPROVED'] } }, _sum: { quantity: true } });
  const left = num(line.quantity) - num(used._sum.quantity);
  if (b.quantity > left + 1e-9) throw ApiError.badRequest(`Only ${left} can still be returned for this product`);
  const row = await createWithNumber({ prefix: 'RET', model: 'salesReturn' }, (number) =>
    prisma.salesReturn.create({ data: { number, orderId: o.id, productId: b.productId, quantity: b.quantity, reason: b.reason } }));
  await record(req, { action: 'CREATE', entity: 'SalesReturn', entityId: row.id, after: { number: row.number } });
  res.status(201).json({ data: { id: row.id, number: row.number } });
});

exports.approveReturn = asyncHandler(async (req, res) => {
  const r = await prisma.salesReturn.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Return not found');
  if (r.status !== 'PENDING') throw ApiError.badRequest('Only pending returns can be approved');
  if (!req.body.warehouseId) throw ApiError.badRequest('Choose the warehouse that receives the goods');
  if (!(await prisma.warehouse.findFirst({ where: { id: req.body.warehouseId, isActive: true } }))) throw ApiError.badRequest('Warehouse not found');
  const product = await prisma.product.findUnique({ where: { id: r.productId } });
  const cost = num(product.costPrice);
  await transact(async (tx) => {
    await S.move(tx, { type: 'RETURN', productId: r.productId, toWarehouseId: req.body.warehouseId, qty: num(r.quantity), unitCost: cost, refType: 'SalesReturn', refId: r.id, note: r.number, userId: req.user.id });
    const v = r2(num(r.quantity) * cost);
    if (v > 0) await post(tx, { description: `Return ${r.number}`, refType: 'RETURN', refId: r.id, userId: req.user.id, lines: [{ code: CODES.INVENTORY, debit: v }, { code: CODES.COGS, credit: v }] });
    await tx.salesReturn.update({ where: { id: r.id }, data: { status: 'APPROVED' } });
  });
  await record(req, { action: 'APPROVE', entity: 'SalesReturn', entityId: r.id });
  res.json({ data: { ok: true } });
});

exports.rejectReturn = asyncHandler(async (req, res) => {
  const r = await prisma.salesReturn.findUnique({ where: { id: req.params.id } });
  if (!r) throw ApiError.notFound('Return not found');
  if (r.status !== 'PENDING') throw ApiError.badRequest('Only pending returns can be rejected');
  await prisma.salesReturn.update({ where: { id: r.id }, data: { status: 'REJECTED' } });
  await record(req, { action: 'REJECT', entity: 'SalesReturn', entityId: r.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
});