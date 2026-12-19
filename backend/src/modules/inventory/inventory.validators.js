const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');
const { uuid, qty, money, str, optStr, mk } = require('../../utils/zodx');

const KINDS = ['RAW_MATERIAL', 'FINISHED_GOOD', 'SPARE_PART'];
const TYPES = ['IN', 'OUT', 'TRANSFER', 'ADJUSTMENT', 'PRODUCTION_CONSUME', 'PRODUCTION_OUTPUT', 'RETURN'];

const productShape = {
  sku: z.string().trim().toUpperCase().min(2).max(40),
  name: str(150, 2), nameAm: optStr(150),
  kind: z.enum(KINDS),
  categoryId: uuid.nullable().optional(),
  unit: str(20, 1).default('pcs'),
  barcode: optStr(60),
  trackBatch: z.boolean().default(false),
  minStockLevel: z.coerce.number().min(0).max(1e9).default(0),
  costPrice: money.default(0), basePrice: money.default(0),
};
exports.productCreate = z.object(productShape);
exports.productUpdate = z.object(productShape).partial().omit({ kind: true });
exports.productQuery = z.object({ ...pagingShape, search: str(100).optional(), kind: z.enum(KINDS).optional(), categoryId: uuid.optional() });

exports.warehouse = mk({ code: z.string().trim().toUpperCase().min(2).max(20), name: str(100, 2), location: optStr(150), isActive: z.boolean().default(true) });

exports.stockQuery = z.object({ ...pagingShape, search: str(100).optional(), warehouseId: uuid.optional(), productId: uuid.optional(), kind: z.enum(KINDS).optional() });
exports.movementQuery = z.object({
  ...pagingShape, productId: uuid.optional(), warehouseId: uuid.optional(), type: z.enum(TYPES).optional(),
  from: z.coerce.date().optional(), to: z.coerce.date().optional(),
});
exports.lowQuery = z.object({ kind: z.enum(KINDS).optional() });
exports.batchQuery = z.object({ ...pagingShape, productId: uuid.optional(), status: z.enum(['QUARANTINE', 'RELEASED', 'REJECTED']).optional(), search: str(60).optional() });

exports.stockIn = z.object({ productId: uuid, warehouseId: uuid, quantity: qty, batchNo: optStr(60), unitCost: money.optional(), serialNo: optStr(60), note: optStr(300) });
exports.stockOut = z.object({ productId: uuid, warehouseId: uuid, quantity: qty, batchId: uuid.optional(), note: optStr(300) });
exports.transfer = z.object({ productId: uuid, fromWarehouseId: uuid, toWarehouseId: uuid, quantity: qty, batchId: uuid.optional(), note: optStr(300) })
  .refine((o) => o.fromWarehouseId !== o.toWarehouseId, 'Choose two different warehouses');
exports.adjust = z.object({ productId: uuid, warehouseId: uuid, batchId: uuid.optional(), quantity: qty, direction: z.enum(['INCREASE', 'DECREASE']), reason: str(300, 3) });

exports.countCreate = z.object({ warehouseId: uuid, productIds: z.array(uuid).max(500).optional() });
exports.countItems = z.object({ items: z.array(z.object({ id: uuid, counted: z.coerce.number().min(0).max(1e9) })).min(1).max(1000) });
exports.countQuery = z.object({ ...pagingShape, status: z.enum(['DRAFT', 'PENDING', 'COMPLETED', 'REJECTED']).optional() });