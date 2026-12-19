import api from './api';
import { fetchAll, label } from './inv';

// Builds { whs, byWh } for the 3D warehouse from the real inventory API
export async function loadWarehouseData() {
  const [w, levels, prods] = await Promise.all([
    api.get('/lookup/warehouses'),
    fetchAll('/inventory/stock', {}, 10),
    fetchAll('/inventory/products', {}, 10),
  ]);
  const whs = w.data.data || [];
  const prodMap = new Map(prods.map((p) => [p.id, p]));
  const byCode = {};
  whs.forEach((x) => { byCode[x.code] = new Map(); });
  levels.forEach((l) => {
    const m = byCode[l.warehouse];
    if (!m) return;
    const cur = m.get(l.productId);
    if (cur) { cur.qty += l.quantity; return; }
    const p = prodMap.get(l.productId);
    m.set(l.productId, {
      id: l.productId, sku: l.sku, name: label(l.name), unit: l.unit, qty: l.quantity,
      total: p ? p.onHand : l.quantity, min: p ? p.minStockLevel : 0,
    });
  });
  const ratio = (i) => (i.min > 0 ? i.total / i.min : 99);
  const byWh = {};
  whs.forEach((x) => { byWh[x.id] = [...byCode[x.code].values()].sort((a, b) => ratio(a) - ratio(b)); });
  return { whs, byWh };
}