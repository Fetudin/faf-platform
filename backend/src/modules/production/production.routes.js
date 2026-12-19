const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const makeCrud = require('../cms/crud');
const c = require('./production.controller');
const v = require('./production.validators');

router.use('/lines', makeCrud({ model: 'productionLine', entity: 'ProductionLine', perm: 'production', schema: v.line, searchFields: ['code', 'name'], orderBy: { code: 'asc' } }));

router.use(authenticate);
const A = authorize;
router.get('/boms', A('production', 'VIEW'), validate({ query: v.bomQuery }), c.listBoms);
router.post('/boms', A('production', 'CREATE'), validate({ body: v.bomCreate }), c.createBom);
router.patch('/boms/:id', A('production', 'EDIT'), validate({ params: idParam, body: v.bomUpdate }), c.updateBom);
router.delete('/boms/:id', A('production', 'DELETE'), validate({ params: idParam }), c.removeBom);

router.get('/orders', A('production', 'VIEW'), validate({ query: v.orderQuery }), c.listOrders);
router.post('/orders', A('production', 'CREATE'), validate({ body: v.orderCreate }), c.createOrder);
router.post('/orders/:id/release', A('production', 'EDIT'), validate({ params: idParam }), c.release);
router.post('/orders/:id/start', A('production', 'EDIT'), validate({ params: idParam }), c.start);
router.post('/orders/:id/output', A('production', 'EDIT'), validate({ params: idParam, body: v.output }), c.recordOutput);
router.post('/orders/:id/complete', A('production', 'EDIT'), validate({ params: idParam }), c.complete);
router.post('/orders/:id/cancel', A('production', 'EDIT'), validate({ params: idParam }), c.cancel);

module.exports = router;