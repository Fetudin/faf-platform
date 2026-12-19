const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const { r2, r3, num } = require('../../utils/num');
const { post, CODES } = require('../finance/posting');
const { notifyPermission } = require('../notifications/notify.service');

const IN_TYPES = ['IN', 'RETURN', 'PRODUCTION_OUTPUT'];
const OUT_TYPES = ['OUT', 'PRODUCTION_CONSUME'];
const lack = (what) => ApiError.badRequest(`Insufficient stock${what ? ` for ${what}` : ''}`, 'INSUFFICIENT_STOCK');

async function addStock(tx, { productId, warehouseId, batchId = null, qty }) {
  const lvl = await tx.stockLevel.findFirst({ where: { productId, warehouseId, batchId } });
  if (lvl) await tx.stockLevel.update({ where: { id: lvl.id }, data: { quantity: { increment: qty } } });
  else await tx.stockLevel.create({ data: { productId, warehouseId, batchId, quantity: qty } });
}

// The guard in the WHERE clause makes the decrement atomic, so stock can never go negative
async function removeStock(tx, { productId, warehouseId, batchId = null, qty, what }) {
  const lvl = await tx.stockLevel.findFirst({ where: { productId, warehouseId, batchId } });
  if (!lvl) throw lack(what);
  const res = await tx.stockLevel.updateMany({ where: { id: lvl.id, quantity: { gte: qty } }, data: { quantity: { decrement: qty } } });
  if (res.count !== 1) throw lack(what);
}

// One stock movement row plus the matching stock level change
async function move(tx, m) {
  const qty = r3(m.qty);
  if (!(qty > 0)) throw ApiError.badRequest('Quantity must be greater than zero');
  const batchId = m.batchId || null;
  const base = { productId: m.productId, batchId, qty, what: m.what };
  if (IN_TYPES.includes(m.type)) {
    await addStock(tx, { ...base, warehouseId: m.toWarehouseId });
  } else if (OUT_TYPES.includes(m.type)) {
    await removeStock(tx, { ...base, warehouseId: m.fromWarehouseId });
  } else if (m.type === 'TRANSFER') {
    await removeStock(tx, { ...base, warehouseId: m.fromWarehouseId });
    await addStock(tx, { ...base, warehouseId: m.toWarehouseId });
  } else if (m.type === 'ADJUSTMENT') {
    if (m.toWarehouseId) await addStock(tx, { ...base, warehouseId: m.toWarehouseId });
    else if (m.fromWarehouseId) await removeStock(tx, { ...base, warehouseId: m.fromWarehouseId });
    else throw ApiError.badRequest('Adjustment needs a warehouse');
  }
  return tx.stockMovement.create({
    data: {
      type: m.type, productId: m.productId, batchId, fromWarehouseId: m.fromWarehouseId || null, toWarehouseId: m.toWarehouseId || null,
      quantity: qty, unitCost: m.unitCost === undefined || m.unitCost === null ? null : r2(m.unitCost), serialNo: m.serialNo || null,
      refType: m.refType || null, refId: m.refId || null, note: m.note || null, createdById: m.userId,
    },
  });
}

// Takes stock from the oldest batches first. releasedOnly skips batches that QC has not released.
async function allocate(tx, o) {
  let need = r3(o.qty);
  const levels = await tx.stockLevel.findMany({ where: { productId: o.productId, warehouseId: o.warehouseId, quantity: { gt: 0 } }, include: { batch: true } });
  const usable = levels
    .filter((l) => !o.releasedOnly || !l.batchId || l.batch.status === 'RELEASED')
    .sort((a, b) => (a.batch ? a.batch.createdAt.getTime() : 0) - (b.batch ? b.batch.createdAt.getTime() : 0));
  const moves = [];
  for (const l of usable) {
    if (need <= 0) break;
    const take = Math.min(need, num(l.quantity));
    moves.push(await move(tx, {
      type: o.type || 'OUT', productId: o.productId, batchId: l.batchId, fromWarehouseId: o.warehouseId, toWarehouseId: o.toWarehouseId,
      qty: take, unitCost: o.unitCost, refType: o.refType, refId: o.refId, note: o.note, userId: o.userId, what: o.what,
    }));
    need = r3(need - take);
  }
  if (need > 0) throw lack(o.what);
  return moves;
}

async function totalOnHand(client, productId, warehouseId) {
  const a = await client.stockLevel.aggregate({ where: { productId, ...(warehouseId ? { warehouseId } : {}) }, _sum: { quantity: true } });
  return num(a._sum.quantity);
}

// Moving average cost. Call BEFORE adding the new stock.
async function updateAvgCost(tx, productId, qtyIn, unitCost) {
  if (!(unitCost > 0) || !(qtyIn > 0)) return;
  const p = await tx.product.findUnique({ where: { id: productId }, select: { costPrice: true } });
  const onHand = Math.max(await totalOnHand(tx, productId), 0);
  await tx.product.update({ where: { id: productId }, data: { costPrice: r2((onHand * num(p.costPrice) + qtyIn * unitCost) / (onHand + qtyIn)) } });
}

async function ensureBatch(tx, productId, batchNo, status = 'RELEASED') {
  const found = await tx.batch.findUnique({ where: { productId_batchNo: { productId, batchNo } } });
  return found || tx.batch.create({ data: { productId, batchNo, status, mfgDate: new Date() } });
}

// Inventory value journal. increase=true: Dr Inventory / Cr counter. Otherwise Dr counter / Cr Inventory.
async function postInventory(tx, { userId, refId, description, amount, increase, counter }) {
  const v = r2(amount);
  if (!(v > 0)) return;
  await post(tx, {
    description, refType: 'STOCK', refId, userId,
    lines: increase ? [{ code: CODES.INVENTORY, debit: v }, { code: counter, credit: v }] : [{ code: counter, debit: v }, { code: CODES.INVENTORY, credit: v }],
  });
}

// Alerts staff when an item reaches its minimum level (max one alert per item per 24 h)
async function lowStockCheck(productIds) {
  try {
    const ids = [...new Set(productIds.filter(Boolean))];
    if (!ids.length) return;
    const products = await prisma.product.findMany({ where: { id: { in: ids }, deletedAt: null, minStockLevel: { gt: 0 } }, select: { id: true, sku: true, name: true, minStockLevel: true } });
    for (const p of products) {
      const on = await totalOnHand(prisma, p.id);
      if (on > num(p.minStockLevel)) continue;
      const title = `Low stock: ${p.sku}`;
      const recent = await prisma.notification.findFirst({ where: { title, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } } });
      if (recent) continue;
      await notifyPermission('inventory', 'VIEW', { title, body: `${(p.name && p.name.en) || p.sku} is at ${on} (minimum ${num(p.minStockLevel)})`, link: '/app/inventory/low-stock' });
    }
  } catch (e) {
    console.error('Low stock check failed:', e.message);
  }
}
module.exports = { move, allocate, addStock, removeStock, totalOnHand, updateAvgCost, ensureBatch, postInventory, lowStockCheck };