const router = require('express').Router();
const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { sha256 } = require('../../utils/crypto');
const { processJobs } = require('./worker');

// Vercel Cron calls this with the header: Authorization: Bearer <CRON_SECRET>
router.all('/jobs', asyncHandler(async (req, res) => {
  const ok = env.CRON_SECRET && sha256(req.headers.authorization || '') === sha256(`Bearer ${env.CRON_SECRET}`);
  if (!ok) throw ApiError.unauthorized('Invalid cron secret');
  res.json({ data: await processJobs() });
}));
module.exports = router;