const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const { idParam } = require('../../utils/schemas');
const { record } = require('../audit/audit.service');
const s = require('./distributors.service');
const v = require('./distributors.validator');

router.use(authenticate);

router.get('/', authorize('distributors', 'VIEW'), validate({ query: v.listQuery }), asyncHandler(async (req, res) => {
  res.json(await s.list(req.query));
}));
router.post('/', authorize('distributors', 'CREATE'), validate({ body: v.create }), asyncHandler(async (req, res) => {
  const d = await s.create(req.body);
  await record(req, { action: 'CREATE', entity: 'Distributor', entityId: d.id, after: d });
  res.status(201).json({ data: d });
}));
router.patch('/:id', authorize('distributors', 'EDIT'), validate({ params: idParam, body: v.update }), asyncHandler(async (req, res) => {
  const out = await s.update(req.params.id, req.body);
  await record(req, { action: 'UPDATE', entity: 'Distributor', entityId: req.params.id, before: out.before, after: out.after });
  res.json({ data: out.after });
}));
// price list this distributor would get (used by the "New order" form)
router.get('/:id/prices', authorize('sales', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  res.json({ data: await s.priceList(req.params.id) });
}));

module.exports = router;