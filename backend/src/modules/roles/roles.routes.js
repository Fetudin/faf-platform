const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const c = require('./roles.controller');
const v = require('./roles.validator');

router.use(authenticate);

router.get('/', authorize('roles', 'VIEW'), c.list);
router.post('/', authorize('roles', 'CREATE'), validate({ body: v.create }), c.create);
router.get('/:id', authorize('roles', 'VIEW'), validate({ params: idParam }), c.get);
router.patch('/:id', authorize('roles', 'EDIT'), validate({ params: idParam, body: v.update }), c.update);
router.put('/:id/permissions', authorize('roles', 'EDIT'), validate({ params: idParam, body: v.setPermissions }), c.setPermissions);
router.delete('/:id', authorize('roles', 'DELETE'), validate({ params: idParam }), c.remove);

// mounted separately at /permissions
const permissionsRouter = require('express').Router();
permissionsRouter.get('/', authenticate, authorize('roles', 'VIEW'), c.catalog);

module.exports = router;
module.exports.permissionsRouter = permissionsRouter;