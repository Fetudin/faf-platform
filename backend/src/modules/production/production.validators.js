const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');
const { uuid, qty, pct, str, optStr, dateOpt, mk } = require('../../utils/zodx');

exports.bomCreate = z.object({
  productId: uuid, outputQty: qty.default(1),
  items: z.array(z.object({ materialId: uuid, quantity: z.coerce.number().positive().max(1e6), wastePct: pct.default(0) })).min(1).max(60),
});
exports.bomUpdate = z.object({ isActive: z.boolean().optional() });
exports.bomQuery = z.object({ ...pagingShape, search: str(60).optional() });

exports.line = mk({ code: z.string().trim().toUpperCase().min(2).max(20), name: str(100, 2), isActive: z.boolean().default(true) });

exports.orderCreate = z.object({
  productId: uuid, bomId: uuid.optional(), warehouseId: uuid, lineId: uuid.optional(),
  plannedQty: qty, plannedStart: dateOpt, plannedEnd: dateOpt,
});
exports.orderQuery = z.object({ ...pagingShape, search: str(60).optional(), status: z.enum(['PLANNED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional() });
exports.output = z.object({
  qtyGood: z.coerce.number().min(0).max(1e9), qtyWaste: z.coerce.number().min(0).max(1e9).default(0),
  shiftId: uuid.optional(), batchNo: optStr(60), note: optStr(300),
}).refine((o) => o.qtyGood + o.qtyWaste > 0, 'Enter a good or waste quantity');