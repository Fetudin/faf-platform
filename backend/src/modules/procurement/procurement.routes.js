const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const makeCrud = require('../cms/crud');
const c = require('./procurement.controller');
const v = require('./procurement.validators');

router.use('/suppliers', makeCrud({
  model: 'supplier', entity: 'Supplier', perm: 'procurement', schema: v.supplier, baseWhere: { deletedAt: null }, softDelete: true,
  searchFields: ['name', 'tin', 'phone'], orderBy: { name: 'asc' },
}));

router.use(authenticate);
const A = authorize;
router.get('/requests', A('procurement', 'VIEW'), validate({ query: v.requestQuery }), c.listRequests);
router.post('/requests', A('procurement', 'CREATE'), validate({ body: v.requestBody }), c.createRequest);
router.patch('/requests/:id', A('procurement', 'EDIT'), validate({ params: idParam, body: v.requestBody }), c.updateRequest);
router.delete('/requests/:id', A('procurement', 'DELETE'), validate({ params: idParam }), c.removeRequest);
router.post('/requests/:id/submit', A('procurement', 'EDIT'), validate({ params: idParam }), c.submitRequest);
router.post('/requests/:id/approve', A('procurement', 'APPROVE'), validate({ params: idParam, body: v.comment }), c.approveRequest);
router.post('/requests/:id/reject', A('procurement', 'APPROVE'), validate({ params: idParam, body: v.comment }), c.rejectRequest);
router.post('/requests/:id/create-order', A('procurement', 'CREATE'), validate({ params: idParam, body: v.requestCreateOrder }), c.createOrderFromRequest);

router.get('/orders', A('procurement', 'VIEW'), validate({ query: v.orderQuery }), c.listOrders);
router.post('/orders', A('procurement', 'CREATE'), validate({ body: v.orderBody }), c.createOrder);
router.patch('/orders/:id', A('procurement', 'EDIT'), validate({ params: idParam, body: v.orderUpdate }), c.updateOrder);
router.post('/orders/:id/submit', A('procurement', 'EDIT'), validate({ params: idParam }), c.submitOrder);
router.post('/orders/:id/approve', A('procurement', 'APPROVE'), validate({ params: idParam, body: v.comment }), c.approveOrder);
router.post('/orders/:id/reject', A('procurement', 'APPROVE'), validate({ params: idParam, body: v.comment }), c.rejectOrder);
router.post('/orders/:id/cancel', A('procurement', 'EDIT'), validate({ params: idParam }), c.cancelOrder);

router.get('/receipts', A('procurement', 'VIEW'), validate({ query: v.paging }), c.listReceipts);
router.post('/receipts', A('procurement', 'CREATE'), validate({ body: v.receipt }), c.createReceipt);
router.get('/payments', A('procurement', 'VIEW'), validate({ query: v.paging }), c.listPayments);
router.post('/payments', A('procurement', 'CREATE'), validate({ body: v.payment }), c.createPayment);

module.exports = router;