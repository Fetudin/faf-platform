const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const { nextNumber } = require('../../utils/numbering');
const makeCrud = require('../cms/crud');
const c = require('./sales.controller');
const b = require('./billing.controller');
const v = require('./sales.validators');

router.use('/customers', makeCrud({
  model: 'customer', entity: 'Customer', perm: 'sales', schema: v.customer, baseWhere: { deletedAt: null }, softDelete: true,
  searchFields: ['name', 'code', 'tin', 'phone'], orderBy: { name: 'asc' },
  beforeCreate: async (d) => (d.code ? d : { ...d, code: await nextNumber({ prefix: 'CUS', model: 'customer', field: 'code', year: false, pad: 4 }) }),
}));

router.use(authenticate);
const A = authorize;

router.get('/tiers', A('sales', 'VIEW'), c.listTiers);
router.post('/tiers', A('sales', 'CREATE'), validate({ body: v.tier.create }), c.createTier);
router.patch('/tiers/:id', A('sales', 'EDIT'), validate({ params: idParam, body: v.tier.update }), c.updateTier);
router.put('/tiers/:id/prices', A('sales', 'EDIT'), validate({ params: idParam, body: v.tierPrices }), c.setTierPrices);
router.delete('/tiers/:id', A('sales', 'DELETE'), validate({ params: idParam }), c.removeTier);

router.get('/orders', A('sales', 'VIEW'), validate({ query: v.orderQuery }), c.listOrders);
router.post('/orders', A('sales', 'CREATE'), validate({ body: v.order }), c.createOrder);
router.patch('/orders/:id', A('sales', 'EDIT'), validate({ params: idParam, body: v.orderUpdate }), c.updateOrder);
router.post('/orders/:id/status', A('sales', 'EDIT'), validate({ params: idParam, body: v.orderStatus }), c.setStatus);
router.delete('/orders/:id', A('sales', 'DELETE'), validate({ params: idParam }), c.removeOrder);

router.get('/quotations', A('sales', 'VIEW'), validate({ query: v.quotationQuery }), c.listQuotations);
router.post('/quotations', A('sales', 'CREATE'), validate({ body: v.quotation }), c.createQuotation);
router.patch('/quotations/:id', A('sales', 'EDIT'), validate({ params: idParam, body: v.quotationUpdate }), c.updateQuotation);
router.post('/quotations/:id/status', A('sales', 'EDIT'), validate({ params: idParam, body: v.quotationStatus }), c.quotationStatus);
router.post('/quotations/:id/convert', A('sales', 'CREATE'), validate({ params: idParam }), c.convertQuotation);
router.delete('/quotations/:id', A('sales', 'DELETE'), validate({ params: idParam }), c.removeQuotation);

router.get('/invoices', A('sales', 'VIEW'), validate({ query: v.invoiceQuery }), b.listInvoices);
router.post('/invoices', A('sales', 'CREATE'), validate({ body: v.invoice }), b.createInvoice);
router.post('/invoices/:id/issue', A('sales', 'APPROVE'), validate({ params: idParam }), b.issueInvoice);
router.post('/invoices/:id/void', A('sales', 'APPROVE'), validate({ params: idParam }), b.voidInvoice);

router.get('/payments', A('sales', 'VIEW'), validate({ query: v.paging }), b.listPayments);
router.post('/payments', A('sales', 'CREATE'), validate({ body: v.payment }), b.createPayment);

router.get('/returns', A('sales', 'VIEW'), validate({ query: v.paging }), b.listReturns);
router.post('/returns', A('sales', 'CREATE'), validate({ body: v.returnBody }), b.createReturn);
router.post('/returns/:id/approve', A('sales', 'APPROVE'), validate({ params: idParam, body: v.returnApprove }), b.approveReturn);
router.post('/returns/:id/reject', A('sales', 'APPROVE'), validate({ params: idParam, body: v.comment }), b.rejectReturn);

module.exports = router;