const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const c = require('./users.controller');
const v = require('./users.validator');

router.use(authenticate);

router.get('/', authorize('users', 'VIEW'), validate({ query: v.listQuery }), c.list);
router.post('/', authorize('users', 'CREATE'), validate({ body: v.create }), c.create);
router.get('/:id', authorize('users', 'VIEW'), validate({ params: idParam }), c.get);
router.patch('/:id', authorize('users', 'EDIT'), validate({ params: idParam, body: v.update }), c.update);
router.post('/:id/reset-password', authorize('users', 'EDIT'), validate({ params: idParam, body: v.resetPassword }), c.resetPassword);
router.post('/:id/toggle-active', authorize('users', 'EDIT'), validate({ params: idParam }), c.toggleActive);
router.get('/:id/login-history', authorize('users', 'VIEW'), validate({ params: idParam, query: v.historyQuery }), c.loginHistory);
router.delete('/:id', authorize('users', 'DELETE'), validate({ params: idParam }), c.remove);

module.exports = router;