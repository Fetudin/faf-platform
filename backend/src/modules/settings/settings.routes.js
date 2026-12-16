const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const c = require('./settings.controller');
const v = require('./settings.validator');

router.use(authenticate);
router.get('/', authorize('settings', 'VIEW'), c.get);
router.put('/', authorize('settings', 'EDIT'), validate({ body: v.update }), c.update);

module.exports = router;