const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const { parsePagination, pageMeta } = require('../../utils/pagination');

const num = (v) => (v == null ? 0 : Number(v));
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const RECEIVABLE = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'];
const label = (j) => {
  if (!j) return '';
  if (typeof j === 'string') return j;
  return j.en || j.am || Object.values(j).find((x) => typeof x === 'string') || '';
};

async function list(q) {
  const paging = parsePagination(q);
  const where = { deletedAt: null };
  if (q.isActive) where.isActive = q.isActive === 'true';
  if (q.search) {
    where.OR = ['name', 'code', 'city', 'region'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } }));
  }
  const [total, rows] = await Promise.all([
    prisma.distributor.count({ where }),
    prisma.distributor.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: {
        tier: { select: { name: true } },
        _count: { select: { orders: true, users: { where: { deletedAt: null } } } },
      },
    }),
  ]);
  const ids = rows.map((r) => r.id);
  const inv = ids.length
    ? await prisma.invoice.findMany({
        where: { distributorId: { in: ids }, status: { in: RECEIVABLE } },
        select: { distributorId: true, total: true, paidAmount: true },
      })
    : [];
  const owed = new Map();
  for (const i of inv) owed.set(i.distributorId, (owed.get(i.distributorId) || 0) + num(i.total) - num(i.paidAmount));

  const data = rows.map((r) => ({
    id: r.id, code: r.code, name: r.name, tin: r.tin, contactName: r.contactName, phone: r.phone, email: r.email,
    address: r.address, region: r.region, city: r.city, latitude: r.latitude, longitude: r.longitude,
    tierId: r.tierId, tier: r.tier ? r.tier.name : null, creditLimit: num(r.creditLimit),
    isActive: r.isActive, showOnMap: r.showOnMap,
    orders: r._count.orders, logins: r._count.users, outstanding: Math.round(owed.get(r.id) || 0),
  }));
  return { data, meta: pageMeta(total, paging) };
}

async function mustTier(id) {
  const t = await prisma.priceTier.findUnique({ where: { id } });
  if (!t) throw ApiError.badRequest('Price tier not found');
}

async function create(b) {
  if (b.tierId) await mustTier(b.tierId);
  try {
    return await prisma.distributor.create({ data: b });
  } catch (e) {
    if (e.code === 'P2002') throw ApiError.badRequest('A distributor with this code already exists');
    throw e;
  }
}

async function update(id, b) {
  const before = await prisma.distributor.findFirst({ where: { id, deletedAt: null } });
  if (!before) throw ApiError.notFound('Distributor not found');
  if (b.tierId) await mustTier(b.tierId);
  const after = await prisma.distributor.update({ where: { id }, data: b });
  if (b.isActive === false && before.isActive) {
    await prisma.user.updateMany({ where: { distributorId: id }, data: { isActive: false } });
  }
  return { before, after };
}

// Same pricing rule as the sales module: tier override price, else base price minus the tier discount.
// Shared with the distributor portal.
async function priceList(distributorId) {
  const d = await prisma.distributor.findFirst({
    where: { id: distributorId, deletedAt: null, isActive: true }, include: { tier: true },
  });
  if (!d) throw ApiError.badRequest('Distributor not found or inactive');
  const tier = d.tier;
  const [products, overrides, stock] = await Promise.all([
    prisma.product.findMany({
      where: { deletedAt: null, kind: 'FINISHED_GOOD' }, take: 2000, orderBy: { sku: 'asc' },
      select: { id: true, sku: true, name: true, unit: true, basePrice: true },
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
  return {
    tier: tier ? { name: tier.name, discountPct: num(tier.discountPct) } : null,
    distributor: { id: d.id, code: d.code, name: d.name, creditLimit: num(d.creditLimit) },
    items: products.map((p) => ({
      productId: p.id, sku: p.sku, name: label(p.name), unit: p.unit,
      unitPrice: ov.has(p.id) ? ov.get(p.id) : r2(num(p.basePrice) * (1 - disc / 100)),
      available: Math.max(0, Math.round((st.get(p.id) || 0) * 1000) / 1000),
    })),
  };
}

module.exports = { list, create, update, priceList };