export const COLORS = { ok: '#3b82f6', low: '#fbbf24', critical: '#f87171' }
export const STATUS_TEXT = { ok: 'Healthy', low: 'Below minimum', critical: 'Critical' }

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))

// status uses the product's total stock against its minimum level
export function statusOf(it) {
  const t = it.total != null ? it.total : it.qty
  if (it.min > 0) {
    if (t < it.min * 0.3) return 'critical'
    if (t < it.min) return 'low'
  }
  return 'ok'
}

export function fillOf(it) {
  const t = it.total != null ? it.total : it.qty
  if (it.min > 0) return clamp(t / (it.min * 2), 0.08, 1)
  return t > 0 ? 0.7 : 0.08
}

/* ------------------- DEMO DATA (used until real stock exists) ------------------- */
export const MOCK_WAREHOUSES = [
  { id: 'mock-wh1', code: 'WH-01', name: 'Finished Goods (demo)' },
  { id: 'mock-wh2', code: 'WH-02', name: 'Raw Materials (demo)' },
]

const make = (wh, rows) =>
  rows.map(([sku, name, qty, min, unit], i) => ({
    id: `${wh}-${i}`, sku, name, qty, total: qty, min, unit,
  }))

export const MOCK_ITEMS = {
  'mock-wh1': make('m1', [
    ['TLT-100', 'Floor-mounted toilet', 420, 150, 'pcs'],
    ['TLT-120', 'Wall-hung toilet', 96, 120, 'pcs'],
    ['TLT-150', 'Close-coupled toilet', 310, 120, 'pcs'],
    ['BSN-200', 'Pedestal basin', 260, 100, 'pcs'],
    ['BSN-210', 'Countertop basin', 38, 80, 'pcs'],
    ['BSN-220', 'Wall-hung basin', 150, 70, 'pcs'],
    ['BTH-300', 'Acrylic bathtub 170cm', 22, 40, 'pcs'],
    ['BTH-310', 'Freestanding bathtub', 8, 30, 'pcs'],
    ['SHW-400', 'Shower tray 90x90', 75, 50, 'pcs'],
    ['TAP-500', 'Basin mixer tap', 540, 200, 'pcs'],
    ['TAP-510', 'Kitchen mixer tap', 185, 150, 'pcs'],
    ['TAP-520', 'Bath mixer tap', 12, 80, 'pcs'],
    ['TAP-530', 'Shower mixer set', 140, 90, 'pcs'],
    ['SET-600', 'Toilet seat soft-close', 380, 160, 'pcs'],
    ['SET-610', 'Cistern + fittings kit', 64, 100, 'pcs'],
    ['BID-700', 'Bidet floor-mounted', 90, 40, 'pcs'],
    ['URN-710', 'Wall urinal', 55, 30, 'pcs'],
    ['ACC-800', 'Towel rail chrome', 230, 100, 'pcs'],
    ['ACC-810', 'Soap dispenser', 4, 60, 'pcs'],
    ['ACC-820', 'Bathroom mirror cabinet', 70, 40, 'pcs'],
  ]),
  'mock-wh2': make('m2', [
    ['RM-001', 'Ceramic clay (kg)', 1200, 5000, 'kg'],
    ['RM-002', 'Glaze - white (kg)', 340, 600, 'kg'],
    ['RM-003', 'Kaolin (kg)', 4200, 3000, 'kg'],
    ['RM-004', 'Feldspar (kg)', 3600, 2500, 'kg'],
    ['RM-005', 'Quartz sand (kg)', 800, 2000, 'kg'],
    ['RM-006', 'Chrome tap body', 85, 400, 'pcs'],
    ['RM-007', 'Brass cartridge', 620, 300, 'pcs'],
    ['RM-008', 'PVC pipe 50mm', 240, 400, 'pcs'],
    ['RM-009', 'PVC pipe 110mm', 520, 300, 'pcs'],
    ['RM-010', 'Rubber gasket set', 3000, 1200, 'pcs'],
    ['RM-011', 'Packaging carton L', 150, 500, 'pcs'],
    ['RM-012', 'Packaging foam (m)', 900, 400, 'm'],
    ['RM-013', 'Acrylic sheet', 45, 100, 'pcs'],
    ['RM-014', 'Fibreglass roll', 60, 50, 'pcs'],
    ['RM-015', 'Fixing screws box', 20, 120, 'box'],
  ]),
}