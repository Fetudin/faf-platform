const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const c = require('./auth.controller');
const v = require('./auth.validator');

// Best-effort per-instance limiter. The DB-based lockout in login() is the strict one.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later' } },
});

router.post('/login', authLimiter, validate({ body: v.login }), c.login);
router.post('/forgot-password', authLimiter, validate({ body: v.forgot }), c.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: v.reset }), c.resetPassword);

router.use(authenticate);
router.get('/me', c.me);
router.patch('/me', validate({ body: v.updateMe }), c.updateMe);
router.post('/change-password', validate({ body: v.change }), c.changePassword);
router.post('/2fa/setup', c.setup2fa);
router.post('/2fa/enable', validate({ body: v.enable2fa }), c.enable2fa);
router.post('/2fa/disable', validate({ body: v.disable2fa }), c.disable2fa);

module.exports = router;