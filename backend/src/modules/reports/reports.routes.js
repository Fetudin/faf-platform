const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const asyncHandler = require('../../utils/asyncHandler');
const service = require('./reports.service');

router.use(authenticate);

router.get(
  '/overview',
  authorize('reports', 'VIEW'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.overview() });
  })
);

module.exports = router;