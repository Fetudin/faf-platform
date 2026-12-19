const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r3, num } = require('../../utils/num');
const { slugify, userMap, assertNotSelf, dayEnd } = require('../../utils/helpers');
const { record } = require('../audit/audit.service');
const { CODES } = require('../finance/posting');
const S = require('./stock.service');

const productSelect = {
  id: true, sku: true, kind: true, name: true, unit: true, barcode: true, trackBatch: true, minStockLevel: true,
  costPrice: true, basePrice: true, isPublished: true, categoryId: true, category: { select: { id: true, name: true } },
};
const shapeProduct = (p, onHand) => ({ ...p, minStockLevel: num(p.minStockLevel), costPrice: num(p.costPrice), basePrice: num(p.basePrice), onHand });

async function searchIds(search, where = {}) {
  const rows = await prisma.product.findMany({ where: { deletedAt: null, ...where }, select: { id: true, sku: true, barcode: true, name: true } });
  const n = search.toLowerCase();
  return rows.filter((r) => `${r.sku} ${r.barcode || ''} ${JSON.stringify(r.name)}`.toLowerCase().includes(n)).map((r) => r.id);
}
async function getProduct(id) {
  const p = await prisma.product.findFirst({ where: { id, deletedAt: null } });
  if (!p) throw ApiError.badRequest('Item not found');
  return p;
}
async function getWarehouse(id) {
  const w = await prisma.warehouse.findFirst({ where: { id, isActive: true } });
  if (!w) throw ApiError.badRequest('Warehouse not found or inactive');
  return w;
}
async function internalCategoryId() {
  const c = await prisma.category.upsert({
    where: { slug: 'internal-materials' }, update: {},
    create: { slug: 'internal-materials', name: { en: 'Internal materials', am: '' }, isActive: false, sortOrder: 999 },
  });
  return c.id;
}
async function uniqueSlug(base) {
  const root = base || 'item';
  let slug = root; let n = 1;
  while (await prisma.product.findUnique({ where: { slug } })) { n += 1; slug = `${root}-${n}`; }
  return slug;
}

// ---------------- products ----------------
exports.listProducts = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = { deletedAt: null };
  if (q.kind) where.kind = q.kind;
  if (q.categoryId) where.categoryId = q.categoryId;
  if (q.search) where.id = { in: await searchIds(q.search, q.kind ? { kind: q.kind } : {}) };
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, select: productSelect, orderBy: { sku: 'asc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const sums = rows.length ? await prisma.stockLevel.groupBy({ by: ['productId'], where: { productId: { in: rows.map((r) => r.id) } }, _sum: { quantity: true } }) : [];
  const m = Object.fromEntries(sums.map((s) => [s.productId, num(s._sum.quantity)]));
  res.json({ data: rows.map((r) => shapeProduct(r, m[r.id] || 0)), meta: pageMeta(total, paging) });
});

exports.createProduct = asyncHandler(async (req, res) => {
  const { name, nameAm, ...rest } = req.body;
  if (rest.categoryId && !(await prisma.category.findUnique({ where: { id: rest.categoryId } }))) throw ApiError.badRequest('Category not found');
  const row = await prisma.product.create({
    data: { ...rest, categoryId: rest.categoryId || (await internalCategoryId()), name: { en: name, am: nameAm || '' }, slug: await uniqueSlug(slugify(rest.sku)), isPublished: false },
    select: productSelect,
  });
  await record(req, { action: 'CREATE', entity: 'Product', entityId: row.id, after: row });
  res.status(201).json({ data: shapeProduct(row, 0) });
});

exports.updateProduct = asyncHandler(async (req, res) => {
  const existing = await prisma.product.findFirst({ where: { id: req.params.id, deletedAt: null }, select: productSelect });
  if (!existing) throw ApiError.notFound('Item not found');
  const { name, nameAm, ...rest } = req.body;
  const data = { ...rest };
  if (name !== undefined || nameAm !== undefined) data.name = { en: name !== undefined ? name : existing.name.en, am: nameAm !== undefined ? nameAm || '' : existing.name.am || '' };
  if (data.categoryId === null) delete data.categoryId;
  const row = await prisma.product.update({ where: { id: existing.id }, data, select: productSelect });
  await record(req, { action: 'UPDATE', entity: 'Product', entityId: row.id, before: existing, after: row });
  res.json({ data: shapeProduct(row, await S.totalOnHand(prisma, row.id)) });
});

exports.removeProduct = asyncHandler(async (req, res) => {
  const existing = await prisma.product.findFirst({ where: { id: req.params.id, deletedAt: null }, select: productSelect });
  if (!existing) throw ApiError.notFound('Item not found');
  if ((await S.totalOnHand(prisma, existing.id)) > 0) throw ApiError.conflict('This item still has stock. Adjust it to zero first.', 'HAS_STOCK');
  await prisma.product.update({ where: { id: existing.id }, data: { deletedAt: new Date(), barcode: null, isPublished: false } });
  await record(req, { action: 'DELETE', entity: 'Product', entityId: existing.id, before: existing });
  res.json({ data: { message: 'Deleted' } });
});

// ---------------- stock levels / movements / low stock ----------------
exports.stockLevels = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const pw = { deletedAt: null };
  if (q.kind) pw.kind = q.kind;
  if (q.search) pw.id = { in: await searchIds(q.search) };
  const where = { quantity: { gt: 0 }, product: pw };
  if (q.warehouseId) where.warehouseId = q.warehouseId;
  if (q.productId) where.productId = q.productId;
  const [total, rows] = await Promise.all([
    prisma.stockLevel.count({ where }),
    prisma.stockLevel.findMany({
      where, orderBy: [{ product: { sku: 'asc' } }, { warehouseId: 'asc' }], skip: paging.skip, take: paging.limit,
      include: { product: { select: { sku: true, name: true, unit: true, kind: true, minStockLevel: true } }, warehouse: { select: { code: true, name: true } }, batch: { select: { batchNo: true, status: true } } },
    }),
  ]);
  res.json({
    data: rows.map((l) => ({
      id: l.id, productId: l.productId, sku: l.product.sku, name: l.product.name, unit: l.product.unit, kind: l.product.kind,
      warehouse: l.warehouse.code, warehouseName: l.warehouse.name, batchNo: l.batch ? l.batch.batchNo : null, batchStatus: l.batch ? l.batch.status : null, quantity: num(l.quantity),
    })),
    meta: pageMeta(total, paging),
  });
});

exports.movements = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.productId) where.productId = q.productId;
  if (q.type) where.type = q.type;
  if (q.warehouseId) where.OR = [{ fromWarehouseId: q.warehouseId }, { toWarehouseId: q.warehouseId }];
  if (q.from || q.to) where.createdAt = { ...(q.from && { gte: q.from }), ...(q.to && { lte: dayEnd(q.to) }) };
  const [total, rows] = await Promise.all([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { product: { select: { sku: true, name: true, unit: true } }, fromWarehouse: { select: { code: true } }, toWarehouse: { select: { code: true } }, batch: { select: { batchNo: true } } },
    }),
  ]);
  const users = await userMap(rows.map((r) => r.createdById));
  res.json({
    data: rows.map((m) => ({
      id: m.id, type: m.type, createdAt: m.createdAt, sku: m.product.sku, name: m.product.name, unit: m.product.unit,
      from: m.fromWarehouse && m.fromWarehouse.code, to: m.toWarehouse && m.toWarehouse.code, batchNo: m.batch && m.batch.batchNo,
      quantity: num(m.quantity), unitCost: m.unitCost === null ? null : num(m.unitCost), refType: m.refType, note: m.note, by: users[m.createdById] || '',
    })),
    meta: pageMeta(total, paging),
  });
});

exports.lowStock = asyncHandler(async (req, res) => {
  const products = await prisma.product.findMany({
    where: { deletedAt: null, minStockLevel: { gt: 0 }, ...(req.query.kind ? { kind: req.query.kind } : {}) },
    select: { id: true, sku: true, name: true, unit: true, kind: true, minStockLevel: true },
  });
  const sums = products.length ? await prisma.stockLevel.groupBy({ by: ['productId'], where: { productId: { in: products.map((p) => p.id) } }, _sum: { quantity: true } }) : [];
  const m = Object.fromEntries(sums.map((s) => [s.productId, num(s._sum.quantity)]));
  const rows = products
    .map((p) => ({ ...p, minStockLevel: num(p.minStockLevel), onHand: m[p.id] || 0 }))
    .filter((p) => p.onHand <= p.minStockLevel)
    .map((p) => ({ ...p, shortage: r3(p.minStockLevel - p.onHand) }))
    .sort((a, b) => b.shortage - a.shortage);
  res.json({ data: rows });
});

// ---------------- stock operations ----------------
exports.stockIn = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await getProduct(b.productId);
  await getWarehouse(b.warehouseId);
  if (product.trackBatch && !b.batchNo) throw ApiError.badRequest('This item is batch-tracked. Enter a batch number.');
  const unitCost = b.unitCost !== undefined ? b.unitCost : num(product.costPrice);
  const mv = await transact(async (tx) => {
    const batch = b.batchNo ? await S.ensureBatch(tx, product.id, b.batchNo) : null;
    if (b.unitCost) await S.updateAvgCost(tx, product.id, b.quantity, b.unitCost);
    const m = await S.move(tx, { type: 'IN', productId: product.id, batchId: batch && batch.id, toWarehouseId: b.warehouseId, qty: b.quantity, unitCost, serialNo: b.serialNo, refType: 'Manual', note: b.note, userId: req.user.id });
    await S.postInventory(tx, { userId: req.user.id, refId: m.id, description: `Stock in ${product.sku}`, amount: b.quantity * unitCost, increase: true, counter: CODES.EQUITY });
    return m;
  });
  await record(req, { action: 'STOCK_IN', entity: 'StockMovement', entityId: mv.id, after: mv });
  res.status(201).json({ data: mv });
});

exports.stockOut = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await getProduct(b.productId);
  await getWarehouse(b.warehouseId);
  const cost = num(product.costPrice);
  const moves = await transact(async (tx) => {
    let list;
    if (b.batchId) {
      const batch = await tx.batch.findFirst({ where: { id: b.batchId, productId: product.id } });
      if (!batch) throw ApiError.badRequest('Batch not found for this item');
      if (product.kind === 'FINISHED_GOOD' && batch.status !== 'RELEASED') throw ApiError.badRequest('This batch has not been released by Quality Control');
      list = [await S.move(tx, { type: 'OUT', productId: product.id, batchId: batch.id, fromWarehouseId: b.warehouseId, qty: b.quantity, unitCost: cost, refType: 'Manual', note: b.note, userId: req.user.id, what: product.sku })];
    } else {
      list = await S.allocate(tx, { type: 'OUT', productId: product.id, warehouseId: b.warehouseId, qty: b.quantity, releasedOnly: product.kind === 'FINISHED_GOOD', unitCost: cost, refType: 'Manual', note: b.note, userId: req.user.id, what: product.sku });
    }
    await S.postInventory(tx, { userId: req.user.id, refId: list[0].id, description: `Stock out ${product.sku}`, amount: b.quantity * cost, increase: false, counter: CODES.ADJ });
    return list;
  });
  await S.lowStockCheck([product.id]);
  await record(req, { action: 'STOCK_OUT', entity: 'StockMovement', entityId: moves[0].id, after: moves });
  res.status(201).json({ data: moves });
});

exports.transfer = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await getProduct(b.productId);
  await getWarehouse(b.fromWarehouseId); await getWarehouse(b.toWarehouseId);
  const moves = await transact(async (tx) => {
    if (b.batchId) {
      const batch = await tx.batch.findFirst({ where: { id: b.batchId, productId: product.id } });
      if (!batch) throw ApiError.badRequest('Batch not found for this item');
      return [await S.move(tx, { type: 'TRANSFER', productId: product.id, batchId: batch.id, fromWarehouseId: b.fromWarehouseId, toWarehouseId: b.toWarehouseId, qty: b.quantity, refType: 'Manual', note: b.note, userId: req.user.id, what: product.sku })];
    }
    return S.allocate(tx, { type: 'TRANSFER', productId: product.id, warehouseId: b.fromWarehouseId, toWarehouseId: b.toWarehouseId, qty: b.quantity, refType: 'Manual', note: b.note, userId: req.user.id, what: product.sku });
  });
  await record(req, { action: 'STOCK_TRANSFER', entity: 'StockMovement', entityId: moves[0].id, after: moves });
  res.status(201).json({ data: moves });
});

exports.adjust = asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await getProduct(b.productId);
  await getWarehouse(b.warehouseId);
  const inc = b.direction === 'INCREASE';
  const cost = num(product.costPrice);
  const moves = await transact(async (tx) => {
    let list;
    if (inc) {
      if (b.batchId && !(await tx.batch.findFirst({ where: { id: b.batchId, productId: product.id } }))) throw ApiError.badRequest('Batch not found for this item');
      list = [await S.move(tx, { type: 'ADJUSTMENT', productId: product.id, batchId: b.batchId, toWarehouseId: b.warehouseId, qty: b.quantity, refType: 'Adjustment', note: b.reason, userId: req.user.id })];
    } else if (b.batchId) {
      list = [await S.move(tx, { type: 'ADJUSTMENT', productId: product.id, batchId: b.batchId, fromWarehouseId: b.warehouseId, qty: b.quantity, refType: 'Adjustment', note: b.reason, userId: req.user.id, what: product.sku })];
    } else {
      list = await S.allocate(tx, { type: 'ADJUSTMENT', productId: product.id, warehouseId: b.warehouseId, qty: b.quantity, refType: 'Adjustment', note: b.reason, userId: req.user.id, what: product.sku });
    }
    await S.postInventory(tx, { userId: req.user.id, refId: list[0].id, description: `Stock adjustment ${product.sku}: ${b.reason}`, amount: b.quantity * cost, increase: inc, counter: CODES.ADJ });
    return list;
  });
  await S.lowStockCheck([product.id]);
  await record(req, { action: 'STOCK_ADJUST', entity: 'StockMovement', entityId: moves[0].id, after: moves });
  res.status(201).json({ data: moves });
});

// ---------------- batches ----------------
exports.batches = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.productId) where.productId = q.productId;
  if (q.status) where.status = q.status;
  if (q.search) where.batchNo = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.batch.count({ where }),
    prisma.batch.findMany({ where, include: { product: { select: { sku: true, name: true, unit: true } } }, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const sums = rows.length ? await prisma.stockLevel.groupBy({ by: ['batchId'], where: { batchId: { in: rows.map((r) => r.id) } }, _sum: { quantity: true } }) : [];
  const m = Object.fromEntries(sums.map((s) => [s.batchId, num(s._sum.quantity)]));
  res.json({
    data: rows.map((b) => ({ id: b.id, batchNo: b.batchNo, status: b.status, sku: b.product.sku, name: b.product.name, unit: b.product.unit, mfgDate: b.mfgDate, createdAt: b.createdAt, onHand: m[b.id] || 0 })),
    meta: pageMeta(total, paging),
  });
});

// ---------------- stock counts ----------------
const countInclude = { warehouse: { select: { code: true, name: true } }, items: { include: { product: { select: { id: true, sku: true, name: true, unit: true, costPrice: true } } } } };
const shapeCount = (c, users) => ({
  id: c.id, status: c.status, countDate: c.countDate, warehouse: c.warehouse, createdBy: users[c.createdById] || '',
  items: c.items.map((i) => ({ id: i.id, productId: i.productId, sku: i.product.sku, name: i.product.name, unit: i.product.unit, expected: num(i.expected), counted: num(i.counted) })),
});
async function getCount(id) {
  const c = await prisma.stockCount.findUnique({ where: { id }, include: countInclude });
  if (!c) throw ApiError.notFound('Stock count not found');
  return c;
}

exports.listCounts = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = req.query.status ? { status: req.query.status } : {};
  const [total, rows] = await Promise.all([
    prisma.stockCount.count({ where }),
    prisma.stockCount.findMany({ where, include: countInclude, orderBy: { countDate: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const users = await userMap(rows.map((r) => r.createdById));
  res.json({ data: rows.map((c) => shapeCount(c, users)), meta: pageMeta(total, paging) });
});

exports.createCount = asyncHandler(async (req, res) => {
  const { warehouseId, productIds } = req.body;
  await getWarehouse(warehouseId);
  const groups = await prisma.stockLevel.groupBy({
    by: ['productId'], _sum: { quantity: true },
    where: { warehouseId, quantity: { gt: 0 }, product: { deletedAt: null }, ...(productIds ? { productId: { in: productIds } } : {}) },
  });
  if (!groups.length) throw ApiError.badRequest('There is no stock in this warehouse to count');
  const row = await prisma.stockCount.create({
    data: { warehouseId, createdById: req.user.id, items: { create: groups.map((g) => ({ productId: g.productId, expected: num(g._sum.quantity), counted: num(g._sum.quantity) })) } },
    include: countInclude,
  });
  await record(req, { action: 'CREATE', entity: 'StockCount', entityId: row.id, after: { warehouseId, items: row.items.length } });
  res.status(201).json({ data: shapeCount(row, { [req.user.id]: req.user.fullName }) });
});

exports.saveCountItems = asyncHandler(async (req, res) => {
  const c = await getCount(req.params.id);
  if (c.status !== 'DRAFT') throw ApiError.badRequest('Only draft counts can be edited');
  const ids = new Set(c.items.map((i) => i.id));
  for (const it of req.body.items) if (!ids.has(it.id)) throw ApiError.badRequest('Unknown count line');
  await transact(async (tx) => { for (const it of req.body.items) await tx.stockCountItem.update({ where: { id: it.id }, data: { counted: it.counted } }); });
  await record(req, { action: 'UPDATE', entity: 'StockCount', entityId: c.id, after: req.body });
  res.json({ data: { ok: true } });
});

exports.submitCount = asyncHandler(async (req, res) => {
  const c = await getCount(req.params.id);
  if (c.status !== 'DRAFT') throw ApiError.badRequest('Only draft counts can be submitted');
  await prisma.stockCount.update({ where: { id: c.id }, data: { status: 'PENDING' } });
  await record(req, { action: 'SUBMIT', entity: 'StockCount', entityId: c.id });
  res.json({ data: { ok: true } });
});

exports.rejectCount = asyncHandler(async (req, res) => {
  const c = await getCount(req.params.id);
  if (c.status !== 'PENDING') throw ApiError.badRequest('Only submitted counts can be rejected');
  await prisma.stockCount.update({ where: { id: c.id }, data: { status: 'REJECTED' } });
  await record(req, { action: 'REJECT', entity: 'StockCount', entityId: c.id, after: req.body });
  res.json({ data: { ok: true } });
});

// Applies the difference between the counted and the current quantity as stock adjustments
exports.approveCount = asyncHandler(async (req, res) => {
  const c = await getCount(req.params.id);
  if (c.status !== 'PENDING') throw ApiError.badRequest('Only submitted counts can be approved');
  assertNotSelf(req, c.createdById, 'stock count');
  const changed = [];
  await transact(async (tx) => {
    for (const it of c.items) {
      const current = await S.totalOnHand(tx, it.productId, c.warehouseId);
      const delta = r3(num(it.counted) - current);
      if (delta === 0) continue;
      const base = { type: 'ADJUSTMENT', productId: it.productId, refType: 'StockCount', refId: c.id, note: 'Stock count', userId: req.user.id };
      if (delta > 0) await S.move(tx, { ...base, toWarehouseId: c.warehouseId, qty: delta });
      else await S.allocate(tx, { ...base, warehouseId: c.warehouseId, qty: -delta, what: it.product.sku });
      await S.postInventory(tx, { userId: req.user.id, refId: c.id, description: `Stock count ${it.product.sku}`, amount: Math.abs(delta) * num(it.product.costPrice), increase: delta > 0, counter: CODES.ADJ });
      changed.push(it.productId);
    }
    await tx.stockCount.update({ where: { id: c.id }, data: { status: 'COMPLETED' } });
  });
  await S.lowStockCheck(changed);
  await record(req, { action: 'APPROVE', entity: 'StockCount', entityId: c.id, after: { adjusted: changed.length } });
  res.json({ data: { adjusted: changed.length } });
});