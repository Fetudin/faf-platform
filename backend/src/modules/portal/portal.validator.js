const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');

const id = z.string().uuid('Invalid id');
const TYPES = ['NEW_ORDER', 'RETURN', 'COMPLAINT', 'PRICE_QUOTE', 'SAMPLE', 'SUPPORT'];
const RSTATUS = ['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED'];

exports.listQuery = z.object({ ...pagingShape });
exports.ordersQuery = z.object({
  ...pagingShape,
  status: z.enum(['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED']).optional(),
});
exports.invoicesQuery = z.object({
  ...pagingShape,
  status: z.enum(['ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID']).optional(),
});
exports.requestsQuery = z.object({ ...pagingShape, status: z.enum(RSTATUS).optional() });

exports.createOrder = z.object({
  items: z.array(z.object({
    productId: id,
    quantity: z.coerce.number().positive('Quantity must be greater than 0').max(1e7),
  })).min(1, 'Add at least one product').max(100),
  notes: z.string().trim().max(500).optional(),
});

exports.createRequest = z.object({
  type: z.enum(TYPES),
  subject: z.string().trim().min(3, 'Please write a short subject').max(150),
  body: z.string().trim().min(5, 'Please describe your request').max(3000),
  orderId: id.optional(),
});
exports.message = z.object({ body: z.string().trim().min(1).max(3000) });

exports.adminQuery = z.object({
  ...pagingShape,
  status: z.enum(RSTATUS).optional(),
  search: z.string().trim().max(100).optional(),
});
exports.adminStatus = z.object({
  status: z.enum(['IN_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED']),
  note: z.string().trim().max(1000).optional(),
});