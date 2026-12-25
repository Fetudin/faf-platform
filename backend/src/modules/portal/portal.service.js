const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { vatRate, totals } = require('../../utils/money');
const { notifyPermission } = require('../notifications/notify.service');

const OPEN_ORDER = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];
const NOT_SALE = ['CANCELLED', 'RETURNED'];
const UNPAID = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const label = (j) => {
  if (!j) return '';
  if (typeof j === 'string') return j;
  return j.en || j.am || Object.values(j).find((x) => typeof x === 'string') || '';
};
const outstandingOf = (i) => r2(num(i.total) - num(i.paidAmount));
const overdue = (i) =>
  ['ISSUED', 'PARTIALLY_PAID'].includes(i.status) && !!i.dueDate && new Date(i.dueDate) < new Date() && outstandingOf(i) > 0;
const shown = (i) => (i.status === 'OVERDUE' || overdue(i) ? 'OVERDUE' : i.status);

/* ----------------------------- dashboard ----------------------------- */
async function summary(d) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const since = trendStart < yearStart ? trendStart : yearStart;
  const sale = { distributorId: d.id, deletedAt: null, status: { notIn: NOT_SALE } };

  const [orders, items, openOrders, unpaid, recentOrders, recentInvoices, openRequests] = await Promise.all([
    prisma.salesOrder.findMany({ where: { ...sale, orderDate: { gte: since } }, select: { orderDate: true, total: true } }),
    prisma.salesOrderItem.findMany({
      where: { order: { ...sale, orderDate: { gte: trendStart } } },
      select: { productId: true, quantity: true, order: { select: { orderDate: true } } },
      take: 10000,
    }),
    prisma.salesOrder.count({ where: { distributorId: d.id, deletedAt: null, status: { in: OPEN_ORDER } } }),
    prisma.invoice.findMany({ where: { distributorId: d.id, status: { in: UNPAID } }, select: { total: true, paidAmount: true, dueDate: true, status: true } }),
    prisma.salesOrder.findMany({
      where: { distributorId: d.id, deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 5,
      select: { id: true, number: true, orderDate: true, status: true, total: true },
    }),
    prisma.invoice.findMany({
      where: { distributorId: d.id, status: { not: 'DRAFT' } }, orderBy: { createdAt: 'desc' }, take: 5,
      select: { id: true, number: true, status: true, total: true, paidAmount: true, dueDate: true },
    }),
    prisma.request.count({ where: { distributorId: d.id, status: { in: ['OPEN', 'IN_REVIEW'] } } }),
  ]);

  let month = 0, year = 0;
  const buckets = [];
  for (let i = 5; i >= 0; i--) {
    const x = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ y: x.getFullYear(), m: x.getMonth(), total: 0, units: 0 });
  }
  const bucket = (dt) => { const x = new Date(dt); return buckets.find((b) => b.y === x.getFullYear() && b.m === x.getMonth()); };
  for (const o of orders) {
    const t = num(o.total);
    const dt = new Date(o.orderDate);
    if (dt >= yearStart) year += t;
    if (dt >= monthStart) month += t;
    const b = bucket(dt);
    if (b) b.total += t;
  }
  const byProduct = new Map();
  for (const it of items) {
    const q = num(it.quantity);
    const b = bucket(it.order.orderDate);
    if (b) b.units += q;
    byProduct.set(it.productId, (byProduct.get(it.productId) || 0) + q);
  }
  const top = [...byProduct.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const prods = top.length
    ? await prisma.product.findMany({ where: { id: { in: top.map((t) => t[0]) } }, select: { id: true, sku: true, name: true, unit: true } })
    : [];
  const pm = new Map(prods.map((p) => [p.id, p]));

  const outstanding = r2(unpaid.reduce((a, i) => a + outstandingOf(i), 0));
  const late = unpaid.filter((i) => overdue(i) || i.status === 'OVERDUE');
  const limit = num(d.creditLimit);

  return {
    distributor: { code: d.code, name: d.name, tier: d.tier ? d.tier.name : null, creditLimit: limit },
    kpis: {
      monthPurchases: Math.round(month), yearPurchases: Math.round(year), openOrders,
      outstanding: Math.round(outstanding), overdue: Math.round(late.reduce((a, i) => a + outstandingOf(i), 0)),
      overdueCount: late.length, creditLimit: limit,
      creditAvailable: limit > 0 ? Math.max(0, Math.round(limit - outstanding)) : null, openRequests,
    },
    trend: buckets.map((b) => ({ m: MONTHS[b.m], purchases: Math.round(b.total / 1000), units: Math.round(b.units) })),
    topProducts: top.map(([id, units]) => {
      const p = pm.get(id);
      return { name: p ? label(p.name) : 'Item', sku: p ? p.sku : '', unit: p ? p.unit : '', units: Math.round(units) };
    }),
    recentOrders: recentOrders.map((o) => ({ id: o.id, number: o.number, orderDate: o.orderDate, status: o.status, total: num(o.total) })),
    recentInvoices: recentInvoices.map((i) => ({
      id: i.id, number: i.number, status: shown(i), total: num(i.total), outstanding: outstandingOf(i), dueDate: i.dueDate,
    })),
  };
}

/* ------------------------------ catalog ------------------------------ */
// Prices are always calculated here: tier override price, else base price minus the tier discount.
async function catalog(d) {
  const tier = d.tier;
  const [products, overrides, stock] = await Promise.all([
    prisma.product.findMany({
      where: { deletedAt: null, kind: 'FINISHED_GOOD' }, orderBy: { sku: 'asc' }, take: 1000,
      select: {
        id: true, sku: true, name: true, unit: true, basePrice: true, minStockLevel: true,
        category: { select: { name: true } }, images: { take: 1 },
      },
    }),
    tier ? prisma.priceListItem.findMany({ where: { tierId: tier.id } }) : Promise.resolve([]),
    prisma.stockLevel.groupBy({
      by: ['productId'], _sum: { quantity: true },
      where: { quantity: { gt: 0 }, OR: [{ batchId: null }, { batch: { status: 'RELEASED' } }] },
    }),
  ]);
  const ov = new Map(overrides.map((o) => [o.productId, num(o.price)]));
  const st = new Map(stock.map((s) => [s.productId, num(s._sum.quantity)]));
  const disc = tier ? num(tier.discountPct) : 0;

  const items = products.map((p) => {
    const have = st.get(p.id) || 0;
    const min = num(p.minStockLevel);
    const availability = have <= 0 ? 'OUT' : min > 0 && have <= min ? 'LOW' : 'IN_STOCK';
    return {
      productId: p.id, sku: p.sku, name: label(p.name), category: label(p.category && p.category.name), unit: p.unit,
      imageUrl: (p.images && p.images[0] && p.images[0].url) || null,
      unitPrice: ov.has(p.id) ? ov.get(p.id) : r2(num(p.basePrice) * (1 - disc / 100)),
      availability,
    };
  }).filter((i) => i.unitPrice > 0);

  return { tier: tier ? { name: tier.name, discountPct: num(tier.discountPct) } : null, items };
}

/* ------------------------------- orders ------------------------------- */
async function createOrder(d, user, b) {
  const ids = b.items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each product can appear only once');
  const cat = await catalog(d);
  const byId = new Map(cat.items.map((i) => [i.productId, i]));
  const lines = b.items.map((it) => {
    const p = byId.get(it.productId);
    if (!p) throw ApiError.badRequest('One of the products is not available for ordering');
    return { productId: it.productId, quantity: it.quantity, unitPrice: p.unitPrice, discountPct: 0 };
  });
  const t = totals(lines, await vatRate());
  const row = await createWithNumber({ prefix: 'SO', model: 'salesOrder' }, (number) =>
    prisma.salesOrder.create({
      data: {
        number, distributorId: d.id, notes: b.notes || null,
        subtotal: t.gross, discount: t.discount, vat: t.vat, total: t.total, createdById: user.id,
        items: { create: lines },
        history: { create: { status: 'REQUESTED', userId: user.id, note: 'Placed by distributor' } },
      },
    }));
  await notifyPermission('sales', 'APPROVE', {
    title: `New order ${row.number} from ${d.name}`, body: `Total ETB ${Number(t.total).toLocaleString()}`, link: '/app/sales',
  });
  return { id: row.id, number: row.number, total: num(t.total) };
}

async function listOrders(d, q) {
  const paging = parsePagination(q);
  const where = { distributorId: d.id, deletedAt: null };
  if (q.status) where.status = q.status;
  const [total, rows] = await Promise.all([
    prisma.salesOrder.count({ where }),
    prisma.salesOrder.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { _count: { select: { items: true } }, invoices: { where: { status: { not: 'DRAFT' } }, select: { status: true } } },
    }),
  ]);
  return {
    data: rows.map((o) => ({
      id: o.id, number: o.number, orderDate: o.orderDate, status: o.status, total: num(o.total),
      itemCount: o._count.items, invoiced: o.invoices.some((i) => i.status !== 'VOID'),
    })),
    meta: pageMeta(total, paging),
  };
}

async function getOrder(d, id) {
  const o = await prisma.salesOrder.findFirst({
    where: { id, distributorId: d.id, deletedAt: null },
    include: {
      items: { include: { product: { select: { sku: true, name: true, unit: true } } } },
      history: { orderBy: { createdAt: 'asc' } },
      invoices: { where: { status: { not: 'DRAFT' } }, select: { id: true, number: true, status: true, total: true, paidAmount: true, dueDate: true } },
    },
  });
  if (!o) throw ApiError.notFound('Order not found');
  return {
    id: o.id, number: o.number, status: o.status, orderDate: o.orderDate, notes: o.notes,
    subtotal: num(o.subtotal), discount: num(o.discount), vat: num(o.vat), total: num(o.total),
    items: o.items.map((i) => ({
      id: i.id, productId: i.productId, sku: i.product.sku, name: label(i.product.name), unit: i.product.unit,
      quantity: num(i.quantity), unitPrice: num(i.unitPrice), discountPct: num(i.discountPct),
      lineTotal: r2(num(i.quantity) * num(i.unitPrice) * (1 - num(i.discountPct) / 100)),
    })),
    history: o.history.map((h) => ({ id: h.id, status: h.status, note: h.note, at: h.createdAt })),
    invoices: o.invoices.map((i) => ({ id: i.id, number: i.number, status: shown(i), total: num(i.total), outstanding: outstandingOf(i) })),
  };
}

async function cancelOrder(d, user, id) {
  const o = await prisma.salesOrder.findFirst({ where: { id, distributorId: d.id, deletedAt: null } });
  if (!o) throw ApiError.notFound('Order not found');
  if (o.status !== 'REQUESTED') {
    throw ApiError.badRequest('Only orders that are not approved yet can be cancelled. Please send us a request instead.');
  }
  await transact(async (tx) => {
    const g = await tx.salesOrder.updateMany({ where: { id, status: 'REQUESTED' }, data: { status: 'CANCELLED' } });
    if (g.count !== 1) throw ApiError.badRequest('This order was just updated. Please reload.');
    await tx.orderStatusHistory.create({ data: { orderId: id, status: 'CANCELLED', note: 'Cancelled by distributor', userId: user.id } });
  });
  await notifyPermission('sales', 'APPROVE', { title: `Order ${o.number} cancelled by ${d.name}`, body: '', link: '/app/sales' });
  return { id, number: o.number };
}

/* ------------------------------ invoices ------------------------------ */
async function listInvoices(d, q) {
  const paging = parsePagination(q);
  const where = { distributorId: d.id, status: { not: 'DRAFT' } };
  if (q.status === 'OVERDUE') {
    delete where.status;
    where.AND = [{ OR: [{ status: 'OVERDUE' }, { status: { in: ['ISSUED', 'PARTIALLY_PAID'] }, dueDate: { lt: new Date() } }] }];
  } else if (q.status) where.status = q.status;
  const [total, rows] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { order: { select: { number: true } } },
    }),
  ]);
  return {
    data: rows.map((i) => ({
      id: i.id, number: i.number, orderNumber: i.order ? i.order.number : null, issueDate: i.issueDate, dueDate: i.dueDate,
      status: shown(i), total: num(i.total), paid: num(i.paidAmount), outstanding: outstandingOf(i),
    })),
    meta: pageMeta(total, paging),
  };
}

async function getInvoice(d, id) {
  const i = await prisma.invoice.findFirst({
    where: { id, distributorId: d.id, status: { not: 'DRAFT' } },
    include: {
      order: { select: { number: true } },
      items: { include: { product: { select: { sku: true, name: true, unit: true } } } },
      payments: { orderBy: { paidAt: 'desc' } },
    },
  });
  if (!i) throw ApiError.notFound('Invoice not found');
  return {
    id: i.id, number: i.number, orderNumber: i.order ? i.order.number : null, status: shown(i),
    issueDate: i.issueDate, dueDate: i.dueDate,
    subtotal: num(i.subtotal), vat: num(i.vat), total: num(i.total), paid: num(i.paidAmount), outstanding: outstandingOf(i),
    items: i.items.map((x) => ({
      id: x.id, sku: x.product.sku, name: label(x.product.name), unit: x.product.unit,
      quantity: num(x.quantity), unitPrice: num(x.unitPrice), discountPct: num(x.discountPct),
      lineTotal: r2(num(x.quantity) * num(x.unitPrice) * (1 - num(x.discountPct) / 100)),
    })),
    payments: i.payments.map((p) => ({ id: p.id, amount: num(p.amount), method: p.method, reference: p.reference, paidAt: p.paidAt })),
  };
}

/* ------------------------------ requests ------------------------------ */
async function listRequests(d, q) {
  const paging = parsePagination(q);
  const where = { distributorId: d.id };
  if (q.status) where.status = q.status;
  const [total, rows] = await Promise.all([
    prisma.request.count({ where }),
    prisma.request.findMany({
      where, orderBy: { updatedAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { _count: { select: { messages: true } } },
    }),
  ]);
  return {
    data: rows.map((r) => ({
      id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject,
      createdAt: r.createdAt, updatedAt: r.updatedAt, messages: r._count.messages,
    })),
    meta: pageMeta(total, paging),
  };
}

async function getRequest(d, id) {
  const r = await prisma.request.findFirst({
    where: { id, distributorId: d.id },
    include: {
      createdBy: { select: { fullName: true } },
      messages: { orderBy: { createdAt: 'asc' }, include: { author: { select: { fullName: true, type: true } } } },
    },
  });
  if (!r) throw ApiError.notFound('Request not found');
  return {
    id: r.id, number: r.number, type: r.type, status: r.status, subject: r.subject, createdAt: r.createdAt,
    first: { body: r.body, at: r.createdAt, who: r.createdBy ? r.createdBy.fullName : 'You', side: 'distributor' },
    messages: r.messages.map((m) => ({
      id: m.id, body: m.body, at: m.createdAt,
      side: m.author.type === 'DISTRIBUTOR' ? 'distributor' : 'staff',
      who: m.author.type === 'DISTRIBUTOR' ? m.author.fullName : 'FAF team',
    })),
  };
}

async function createRequest(d, user, b) {
  if (b.orderId) {
    const o = await prisma.salesOrder.findFirst({ where: { id: b.orderId, distributorId: d.id, deletedAt: null }, select: { id: true } });
    if (!o) throw ApiError.badRequest('That order was not found on your account');
  }
  const row = await createWithNumber({ prefix: 'REQ', model: 'request' }, (number) =>
    prisma.request.create({
      data: { number, type: b.type, distributorId: d.id, createdById: user.id, orderId: b.orderId || null, subject: b.subject, body: b.body },
    }));
  await notifyPermission('requests', 'VIEW', { title: `New request ${row.number} from ${d.name}`, body: b.subject, link: '/app/distributor-requests' });
  return { id: row.id, number: row.number };
}

async function addMessage(d, user, id, body) {
  const r = await prisma.request.findFirst({ where: { id, distributorId: d.id } });
  if (!r) throw ApiError.notFound('Request not found');
  if (r.status === 'CLOSED') throw ApiError.badRequest('This request is closed. Please open a new one.');
  const m = await prisma.requestMessage.create({ data: { requestId: id, authorId: user.id, body } });
  await prisma.request.update({ where: { id }, data: { updatedAt: new Date() } });
  await notifyPermission('requests', 'VIEW', { title: `New reply on ${r.number} from ${d.name}`, body: body.slice(0, 120), link: '/app/distributor-requests' });
  return { id: m.id, number: r.number };
}

module.exports = {
  summary, catalog, createOrder, listOrders, getOrder, cancelOrder,
  listInvoices, getInvoice, listRequests, getRequest, createRequest, addMessage,
};