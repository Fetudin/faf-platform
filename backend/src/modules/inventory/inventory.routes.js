const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const { comment } = require('../../utils/zodx');
const makeCrud = require('../cms/crud');
const c = require('./inventory.controller');
const v = require('./inventory.validators');

router.use('/warehouses', makeCrud({ model: 'warehouse', entity: 'Warehouse', perm: 'inventory', schema: v.warehouse, searchFields: ['code', 'name'], orderBy: { code: 'asc' } }));

router.use(authenticate);
const A = authorize;
router.get('/products', A('inventory', 'VIEW'), validate({ query: v.productQuery }), c.listProducts);
router.post('/products', A('inventory', 'CREATE'), validate({ body: v.productCreate }), c.createProduct);
router.patch('/products/:id', A('inventory', 'EDIT'), validate({ params: idParam, body: v.productUpdate }), c.updateProduct);
router.delete('/products/:id', A('inventory', 'DELETE'), validate({ params: idParam }), c.removeProduct);

router.get('/stock', A('inventory', 'VIEW'), validate({ query: v.stockQuery }), c.stockLevels);
router.get('/stock/movements', A('inventory', 'VIEW'), validate({ query: v.movementQuery }), c.movements);
router.get('/stock/low', A('inventory', 'VIEW'), validate({ query: v.lowQuery }), c.lowStock);
router.post('/stock/in', A('inventory', 'CREATE'), validate({ body: v.stockIn }), c.stockIn);
router.post('/stock/out', A('inventory', 'CREATE'), validate({ body: v.stockOut }), c.stockOut);
router.post('/stock/transfer', A('inventory', 'CREATE'), validate({ body: v.transfer }), c.transfer);
router.post('/stock/adjust', A('inventory', 'EDIT'), validate({ body: v.adjust }), c.adjust);

router.get('/batches', A('inventory', 'VIEW'), validate({ query: v.batchQuery }), c.batches);

router.get('/counts', A('inventory', 'VIEW'), validate({ query: v.countQuery }), c.listCounts);
router.post('/counts', A('inventory', 'CREATE'), validate({ body: v.countCreate }), c.createCount);
router.patch('/counts/:id/items', A('inventory', 'EDIT'), validate({ params: idParam, body: v.countItems }), c.saveCountItems);
router.post('/counts/:id/submit', A('inventory', 'EDIT'), validate({ params: idParam }), c.submitCount);
router.post('/counts/:id/approve', A('inventory', 'APPROVE'), validate({ params: idParam }), c.approveCount);
router.post('/counts/:id/reject', A('inventory', 'APPROVE'), validate({ params: idParam, body: comment }), c.rejectCount);

module.exports = router;