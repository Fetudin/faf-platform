const { z } = require('zod');
const { pagingShape, emailSchema } = require('../../utils/schemas');
const { uuid, qty, money, pct, str, optStr, dateOpt, mk, comment } = require('../../utils/zodx');

exports.comment = comment;
exports.paging = z.object({ ...pagingShape });
exports.customer = mk({
  code: str(30).optional(), name: str(150, 2), tin: optStr(30), phone: optStr(30),
  email: z.union([z.literal('').transform(() => null), emailSchema]).nullable().optional(), address: optStr(250), creditLimit: money.default(0),
});

exports.tier = mk({ name: str(60, 2), discountPct: pct.default(0) });
exports.tierPrices = z.object({ items: z.array(z.object({ productId: uuid, price: money })).max(1000) });

const line = z.object({ productId: uuid, quantity: qty, unitPrice: money.optional(), discountPct: pct.default(0) });
const party = (o) => !!o.customerId !== !!o.distributorId;
const partyMsg = 'Choose either a customer or a distributor';
exports.order = z.object({ customerId: uuid.optional(), distributorId: uuid.optional(), notes: optStr(1000), items: z.array(line).min(1).max(100) }).refine(party, partyMsg);
exports.orderUpdate = z.object({ notes: optStr(1000), items: z.array(line).min(1).max(100).optional() });
exports.orderQuery = z.object({ ...pagingShape, status: z.enum(['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED']).optional(), search: str(40).optional() });
exports.orderStatus = z.object({
  status: z.enum(['APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED']), warehouseId: uuid.optional(), note: optStr(300),
});

exports.quotation = z.object({ customerId: uuid.optional(), distributorId: uuid.optional(), validUntil: dateOpt, items: z.array(line).min(1).max(100) }).refine(party, partyMsg);
exports.quotationUpdate = z.object({ validUntil: dateOpt, items: z.array(line).min(1).max(100).optional() });
exports.quotationStatus = z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']) });
exports.quotationQuery = z.object({ ...pagingShape, status: z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED']).optional(), search: str(40).optional() });

exports.invoice = z.object({ orderId: uuid });
exports.invoiceQuery = z.object({ ...pagingShape, status: z.enum(['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID']).optional(), search: str(40).optional() });
exports.payment = z.object({
  invoiceId: uuid, amount: z.coerce.number().positive().max(1e11),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'TELEBIRR', 'CHAPA']), reference: optStr(100), paidAt: dateOpt,
});

exports.returnBody = z.object({ orderId: uuid, productId: uuid, quantity: qty, reason: str(300, 3) });
exports.returnApprove = z.object({ warehouseId: uuid.optional() });