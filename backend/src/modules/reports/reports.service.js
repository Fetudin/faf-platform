const prisma = require('../../utils/prisma');

const num = (v) => (v == null ? 0 : Number(v));
const label = (j) => {
  if (!j) return '';
  if (typeof j === 'string') return j;
  return j.en || j.am || Object.values(j).find((x) => typeof x === 'string') || '';
};
const pct = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0);
const niceType = (t) => String(t || '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const NOT_SALE = ['CANCELLED', 'RETURNED'];
const OPEN_ORDER = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];

async function overview() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 6, 1);
  const weeksStart = new Date(now.getTime() - 28 * 86400000);

  const [orders, openOrders, stockRows, minProducts, prodRecent, producedNow, producedPrev, requests] =
    await Promise.all([
      prisma.salesOrder.findMany({
        where: { deletedAt: null, orderDate: { gte: trendStart }, status: { notIn: NOT_SALE } },
        select: { orderDate: true, total: true },
      }),
      prisma.salesOrder.count({ where: { deletedAt: null, status: { in: OPEN_ORDER } } }),
      prisma.stockLevel.findMany({
        where: { product: { deletedAt: null } },
        select: {
          productId: true,
          quantity: true,
          product: { select: { name: true, costPrice: true, category: true } },
        },
      }),
      prisma.product.findMany({
        where: { deletedAt: null, minStockLevel: { gt: 0 } },
        select: { id: true, name: true, minStockLevel: true },
      }),
      prisma.productionOrder.findMany({
        where: { status: { not: 'CANCELLED' }, createdAt: { gte: weeksStart } },
        select: { plannedQty: true, producedQty: true, plannedStart: true, createdAt: true },
      }),
      prisma.productionOrder.aggregate({
        _sum: { producedQty: true },
        where: {
          status: { not: 'CANCELLED' },
          OR: [{ completedAt: { gte: monthStart } }, { status: 'IN_PROGRESS' }],
        },
      }),
      prisma.productionOrder.aggregate({
        _sum: { producedQty: true },
        where: { status: 'COMPLETED', completedAt: { gte: prevStart, lt: monthStart } },
      }),
      prisma.request.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { distributor: true, createdBy: { select: { fullName: true } } },
      }),
    ]);

  // ---- sales: this month vs last month + 7-month trend
  let salesNow = 0, salesPrev = 0, cntNow = 0, cntPrev = 0;
  const buckets = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ y: d.getFullYear(), m: d.getMonth(), total: 0 });
  }
  for (const o of orders) {
    const d = new Date(o.orderDate);
    const t = num(o.total);
    if (d >= monthStart) { salesNow += t; cntNow++; }
    else if (d >= prevStart) { salesPrev += t; cntPrev++; }
    const b = buckets.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
    if (b) b.total += t;
  }
  const salesTrend = buckets.map((b, i) => {
    // target = average of the previous months, a simple moving target
    const prior = buckets.slice(Math.max(0, i - 3), i).map((x) => x.total);
    const avg = prior.length ? prior.reduce((a, c) => a + c, 0) / prior.length : b.total;
    return {
      m: MONTHS[b.m],
      sales: Math.round((b.total / 1e6) * 100) / 100,
      target: Math.round((avg / 1e6) * 100) / 100,
    };
  });

  // ---- stock: value, per category, per product
  const qtyByProduct = new Map();
  let stockValue = 0;
  const catValue = new Map();
  const catQty = new Map();
  for (const r of stockRows) {
    const q = Math.max(0, num(r.quantity));
    qtyByProduct.set(r.productId, (qtyByProduct.get(r.productId) || 0) + q);
    const v = q * num(r.product.costPrice);
    stockValue += v;
    const cat = label(r.product.category && r.product.category.name) || 'Other';
    catValue.set(cat, (catValue.get(cat) || 0) + v);
    catQty.set(cat, (catQty.get(cat) || 0) + q);
  }
  const useMap = stockValue > 0 ? catValue : catQty;
  const mapTotal = [...useMap.values()].reduce((a, c) => a + c, 0);
  const stockByCategory = mapTotal > 0
    ? [...useMap.entries()]
        .map(([name, v]) => ({ name, value: Math.round((v / mapTotal) * 100) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
    : [];

  const lowStock = minProducts
    .map((p) => ({ name: label(p.name), qty: Math.round(qtyByProduct.get(p.id) || 0), min: Math.round(num(p.minStockLevel)) }))
    .filter((p) => p.qty < p.min)
    .sort((a, b) => a.qty / a.min - b.qty / b.min)
    .slice(0, 6);

  // ---- production: last 4 weeks
  const weeks = [1, 2, 3, 4].map((n) => ({ w: 'W' + n, output: 0, target: 0 }));
  for (const p of prodRecent) {
    const d = new Date(p.plannedStart || p.createdAt);
    const idx = 3 - Math.floor((now.getTime() - d.getTime()) / (7 * 86400000));
    if (idx >= 0 && idx <= 3) {
      weeks[idx].target += num(p.plannedQty);
      weeks[idx].output += num(p.producedQty);
    }
  }
  weeks.forEach((w) => { w.output = Math.round(w.output); w.target = Math.round(w.target); });

  const outputNow = Math.round(num(producedNow._sum.producedQty));
  const outputPrev = Math.round(num(producedPrev._sum.producedQty));

  // ---- recent requests
  const reqList = requests.map((r) => {
    const d = r.distributor || {};
    return {
      id: r.number,
      who: d.companyName || d.name || d.legalName || d.businessName || (r.createdBy && r.createdBy.fullName) || 'Unknown',
      type: niceType(r.type),
      status: r.status === 'OPEN' ? 'new' : r.status === 'IN_REVIEW' ? 'pending' : String(r.status).toLowerCase(),
    };
  });

  const kpis = {
    sales: Math.round(salesNow),
    salesDelta: pct(salesNow, salesPrev),
    orders: openOrders,
    ordersDelta: pct(cntNow, cntPrev),
    stockValue: Math.round(stockValue),
    output: outputNow,
    outputDelta: pct(outputNow, outputPrev),
  };

  return { kpis, salesTrend, production: weeks, stockByCategory, lowStock, requests: reqList };
}

module.exports = { overview };