const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const c = require('./audit.controller');
const v = require('./audit.validator');

router.use(authenticate);
router.get('/', authorize('audit', 'VIEW'), validate({ query: v.listQuery }), c.list);

module.exports = router;