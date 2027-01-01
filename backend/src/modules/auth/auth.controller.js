const bcrypt = require('bcryptjs');
const { authenticator } = require('otplib');
const env = require('../../config/env');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { encrypt, decrypt, sha256, randomToken } = require('../../utils/crypto');
const { record } = require('../audit/audit.service');
const { notifyLogin } = require('../notifications/notify.service');
const { loadUser, buildPrincipal, publicPrincipal, signToken } = require('../../middleware/auth');

authenticator.options = { window: 1 };

// Compared when the email does not exist, so response time does not reveal which emails are registered
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

exports.login = asyncHandler(async (req, res) => {
  const { password, otp } = req.body;
  let { email } = req.body;
  // Distributors may type their ID (DST-001) instead of their email
  if (/^DST-\d+$/i.test(email)) {
    const d = await prisma.distributor.findFirst({ where: { code: email.toUpperCase() }, select: { email: true } });
    if (d && d.email) email = d.email.toLowerCase();
  }
  const ip = req.ip;
  const userAgent = (req.headers['user-agent'] || '').slice(0, 255);

  const fails = await prisma.loginHistory.count({
    where: { email, success: false, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
  });
  if (fails >= MAX_FAILS) throw ApiError.tooMany('Too many failed attempts. Try again in 15 minutes.');

  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);

  const fail = async (status, message, code) => {
    await prisma.loginHistory.create({ data: { userId: user ? user.id : null, email, success: false, ip, userAgent } });
    throw new ApiError(status, message, code);
  };

  if (!user || !passwordOk) return fail(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  if (!user.isActive) return fail(403, 'This account is disabled. Contact an administrator.', 'ACCOUNT_DISABLED');

  if (user.twoFactorEnabled) {
    if (!otp) throw new ApiError(401, 'Enter the 6-digit code from your authenticator app', 'OTP_REQUIRED');
    if (!authenticator.check(otp, decrypt(user.twoFactorSecret))) return fail(401, 'Invalid code', 'INVALID_OTP');
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
    prisma.loginHistory.create({ data: { userId: user.id, email, success: true, ip, userAgent } }),
  ]);
  await record(req, { userId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id });
  await notifyLogin(user);

  const principal = buildPrincipal(await loadUser(user.id));
  res.json({ data: { token: signToken(user), user: publicPrincipal(principal) } });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ data: publicPrincipal(req.user) });
});

exports.updateMe = asyncHandler(async (req, res) => {
  const b = req.body;
  const data = {};
  for (const k of ['fullName', 'phone', 'locale']) if (b[k] !== undefined) data[k] = b[k];
  const before = await prisma.user.findUnique({ where: { id: req.user.id }, select: { fullName: true, phone: true, locale: true } });
  await prisma.user.update({ where: { id: req.user.id }, data });
  await record(req, { action: 'UPDATE_PROFILE', entity: 'User', entityId: req.user.id, before, after: data });
  res.json({ data: publicPrincipal(buildPrincipal(await loadUser(req.user.id))) });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect', 'WRONG_PASSWORD');
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12) },
  });
  await record(req, { action: 'CHANGE_PASSWORD', entity: 'User', entityId: user.id });
  // Old tokens stop working after a password change, so return a fresh one
  res.json({ data: { token: signToken(updated) } });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = await prisma.user.findFirst({ where: { email: req.body.email, deletedAt: null, isActive: true } });
  if (user) {
    const token = randomToken();
    const link = `${env.CLIENT_URL.split(',')[0].trim()}/reset-password?token=${token}`;
    await prisma.$transaction([
      prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      prisma.passwordReset.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
      }),
      prisma.job.create({
        data: {
          type: 'EMAIL',
          payload: {
            to: user.email,
            subject: 'Reset your FAF Platform password',
            text: `Open this link within 30 minutes to set a new password: ${link}`,
          },
        },
      }),
    ]);
    if (env.NODE_ENV !== 'production') console.log('[DEV] Password reset link:', link);
  }
  // Same answer whether or not the email exists
  res.json({ data: { message: 'If that email is registered, a reset link has been sent.' } });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const rec = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) {
    throw ApiError.badRequest('This reset link is invalid or has expired', 'INVALID_TOKEN');
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: rec.userId }, data: { passwordHash: await bcrypt.hash(password, 12) } }),
    prisma.passwordReset.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
  ]);
  await record(req, { userId: rec.userId, action: 'PASSWORD_RESET', entity: 'User', entityId: rec.userId });
  res.json({ data: { message: 'Password updated. You can now log in.' } });
});

exports.setup2fa = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (user.twoFactorEnabled) throw ApiError.badRequest('Two-factor authentication is already enabled');
  const secret = authenticator.generateSecret();
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorSecret: encrypt(secret) } });
  res.json({ data: { secret, otpauthUrl: authenticator.keyuri(user.email, 'FAF Platform', secret) } });
});

exports.enable2fa = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (user.twoFactorEnabled) throw ApiError.badRequest('Two-factor authentication is already enabled');
  if (!user.twoFactorSecret) throw ApiError.badRequest('Start the setup first', 'NO_SETUP');
  if (!authenticator.check(req.body.otp, decrypt(user.twoFactorSecret))) throw ApiError.badRequest('Invalid code', 'INVALID_OTP');
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } });
  await record(req, { action: 'ENABLE_2FA', entity: 'User', entityId: user.id });
  res.json({ data: { twoFactorEnabled: true } });
});

exports.disable2fa = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user.twoFactorEnabled) throw ApiError.badRequest('Two-factor authentication is not enabled');
  if (!(await bcrypt.compare(req.body.password, user.passwordHash))) throw ApiError.badRequest('Password is incorrect', 'WRONG_PASSWORD');
  if (!authenticator.check(req.body.otp, decrypt(user.twoFactorSecret))) throw ApiError.badRequest('Invalid code', 'INVALID_OTP');
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false, twoFactorSecret: null } });
  await record(req, { action: 'DISABLE_2FA', entity: 'User', entityId: user.id });
  res.json({ data: { twoFactorEnabled: false } });
});