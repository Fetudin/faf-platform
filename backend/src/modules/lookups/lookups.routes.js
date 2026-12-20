const router = require('express').Router();
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, can } = require('../../middleware/auth');
const { num } = require('../../utils/num');

router.use(authenticate);
const anyOf = (...mods) => (req, res, next) => (mods.some((m) => can(req.user, m, 'VIEW')) ? next() : next(ApiError.forbidden()));
const OPS = ['inventory', 'production', 'quality', 'procurement', 'sales', 'logistics', 'maintenance', 'finance'];

router.get('/products', anyOf(...OPS), asyncHandler(async (req, res) => {
  const kinds = String(req.query.kind || '').split(',').filter((k) => ['RAW_MATERIAL', 'FINISHED_GOOD', 'SPARE_PART'].includes(k));
  const showCost = ['inventory', 'procurement', 'finance', 'production'].some((m) => can(req.user, m, 'VIEW'));
  const rows = await prisma.product.findMany({
    where: { deletedAt: null, ...(kinds.length ? { kind: { in: kinds } } : {}) },
    select: { id: true, sku: true, name: true, unit: true, kind: true, barcode: true, trackBatch: true, basePrice: true, costPrice: true },
    orderBy: { sku: 'asc' }, take: 2000,
  });
  res.json({ data: rows.map((r) => ({ ...r, basePrice: num(r.basePrice), costPrice: showCost ? num(r.costPrice) : undefined })) });
}));

const defs = {
  warehouses: { mods: ['inventory', 'production', 'procurement', 'sales', 'logistics', 'maintenance'], run: () => prisma.warehouse.findMany({ where: { isActive: true }, select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } }) },
  suppliers: { mods: ['procurement', 'finance'], run: () => prisma.supplier.findMany({ where: { deletedAt: null, isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }) },
  customers: { mods: ['sales', 'finance'], run: () => prisma.customer.findMany({ where: { deletedAt: null }, select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }) },
  distributors: { mods: ['sales', 'finance'], run: () => prisma.distributor.findMany({ where: { deletedAt: null, isActive: true }, select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }) },
  departments: { mods: ['procurement', 'finance', 'hr', 'inventory'], run: () => prisma.department.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }) },
  accounts: { mods: ['finance'], run: () => prisma.ledgerAccount.findMany({ select: { id: true, code: true, name: true, type: true }, orderBy: { code: 'asc' } }) },
  shifts: { mods: ['production', 'hr'], run: () => prisma.shift.findMany({ select: { id: true, name: true } }) },
  lines: { mods: ['production', 'maintenance'], run: () => prisma.productionLine.findMany({ where: { isActive: true }, select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } }) },
  templates: { mods: ['quality'], run: () => prisma.inspectionTemplate.findMany({ select: { id: true, name: true, stage: true }, orderBy: { name: 'asc' } }) },
  categories: { mods: ['inventory'], run: () => prisma.category.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } }) },
  tiers: { mods: ['sales'], run: () => prisma.priceTier.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }) },
  boms: {
    mods: ['production'],
    run: async (req) => {
      const rows = await prisma.bom.findMany({
        where: { ...(req.query.productId ? { productId: req.query.productId } : {}) },
        include: { product: { select: { sku: true } } }, orderBy: [{ productId: 'asc' }, { version: 'desc' }], take: 300,
      });
      return rows.map((b) => ({ id: b.id, sku: b.product.sku, version: b.version, isActive: b.isActive }));
    },
  },
  batches: {
    mods: ['inventory', 'quality', 'production'],
    run: async (req) => {
      const where = {};
      if (req.query.productId) where.productId = req.query.productId;
      if (req.query.status) where.status = req.query.status;
      const rows = await prisma.batch.findMany({ where, include: { product: { select: { sku: true } } }, orderBy: { createdAt: 'desc' }, take: 500 });
      const sums = rows.length ? await prisma.stockLevel.groupBy({ by: ['batchId'], where: { batchId: { in: rows.map((r) => r.id) } }, _sum: { quantity: true } }) : [];
      const m = Object.fromEntries(sums.map((s) => [s.batchId, num(s._sum.quantity)]));
      return rows.map((b) => ({ id: b.id, batchNo: b.batchNo, status: b.status, sku: b.product.sku, onHand: m[b.id] || 0 }));
    },
  },
  'sales-orders': {
    mods: ['sales'],
    run: async () => {
      const rows = await prisma.salesOrder.findMany({
        where: { deletedAt: null, status: { in: ['SHIPPED', 'DELIVERED'] } },
        include: { customer: { select: { name: true } }, distributor: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 300,
      });
      return rows.map((o) => ({ id: o.id, number: o.number, party: (o.customer || o.distributor || {}).name || '' }));
    },
  },
};
for (const [name, d] of Object.entries(defs)) {
  router.get(`/${name}`, anyOf(...d.mods), asyncHandler(async (req, res) => { res.json({ data: await d.run(req) }); }));
}
module.exports = router;