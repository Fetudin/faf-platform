const { z } = require('zod');
const { pagingShape, emailSchema } = require('../../utils/schemas');
const { uuid, qty, money, str, optStr, dateOpt, mk, comment } = require('../../utils/zodx');

exports.comment = comment;
exports.supplier = mk({
  name: str(150, 2), tin: optStr(30), contact: optStr(100), phone: optStr(30),
  email: z.union([z.literal('').transform(() => null), emailSchema]).nullable().optional(),
  address: optStr(250), rating: z.coerce.number().int().min(1).max(5).optional(), isActive: z.boolean().default(true),
});

const prItems = z.array(z.object({ productId: uuid, quantity: qty, note: optStr(200) })).min(1).max(100);
exports.requestBody = z.object({ departmentId: uuid.optional(), reason: optStr(300), items: prItems });
exports.requestCreateOrder = z.object({ supplierId: uuid });
exports.requestQuery = z.object({ ...pagingShape, status: z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']).optional(), search: str(40).optional() });

const poItems = z.array(z.object({ productId: uuid, quantity: qty, unitPrice: money })).min(1).max(100);
exports.orderBody = z.object({ supplierId: uuid, expectedDate: dateOpt, items: poItems });
exports.orderUpdate = exports.orderBody.partial();
exports.orderQuery = z.object({ ...pagingShape, status: z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED']).optional(), search: str(40).optional(), supplierId: uuid.optional() });

exports.receipt = z.object({
  orderId: uuid, warehouseId: uuid,
  items: z.array(z.object({ orderItemId: uuid, quantity: qty, batchNo: optStr(60) })).min(1).max(100),
});
exports.payment = z.object({
  orderId: uuid, amount: z.coerce.number().positive().max(1e11),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'TELEBIRR', 'CHAPA']), reference: optStr(100), paidAt: dateOpt,
});
exports.paging = z.object({ ...pagingShape });