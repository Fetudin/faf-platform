const router = require('express').Router();
const prisma = require('../../utils/prisma');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');

const num = (v) => (v == null ? 0 : Number(v));
const UNPAID = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'];

router.use(authenticate);
router.get('/', authorize('sales', 'VIEW'), asyncHandler(async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [pending, open, month, unpaid] = await Promise.all([
    prisma.salesOrder.count({ where: { deletedAt: null, status: 'REQUESTED' } }),
    prisma.salesOrder.count({ where: { deletedAt: null, status: { in: ['APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'] } } }),
    prisma.salesOrder.aggregate({
      _sum: { total: true },
      where: { deletedAt: null, orderDate: { gte: monthStart }, status: { notIn: ['CANCELLED', 'RETURNED'] } },
    }),
    prisma.invoice.findMany({ where: { status: { in: UNPAID } }, select: { total: true, paidAmount: true, dueDate: true } }),
  ]);
  res.json({
    data: {
      pending, openOrders: open, monthSales: Math.round(num(month._sum.total)),
      receivables: Math.round(unpaid.reduce((a, i) => a + num(i.total) - num(i.paidAmount), 0)),
      overdueCount: unpaid.filter((i) => i.dueDate && new Date(i.dueDate) < now).length,
    },
  });
}));
module.exports = router;