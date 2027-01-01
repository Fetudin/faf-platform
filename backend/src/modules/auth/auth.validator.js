const { z } = require('zod');
const { emailSchema, passwordSchema, phoneSchema } = require('../../utils/schemas');

const otp = z.string().regex(/^\d{6}$/, 'Code must be 6 digits');

exports.login = z.object({ email: z.union([emailSchema, z.string().trim().regex(/^DST-\d+$/i)]), password: z.string().min(1).max(200), otp: otp.optional() });
exports.forgot = z.object({ email: emailSchema });
exports.reset = z.object({ token: z.string().min(32).max(128), password: passwordSchema });
exports.change = z.object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema });
exports.enable2fa = z.object({ otp });
exports.disable2fa = z.object({ password: z.string().min(1).max(200), otp });
exports.updateMe = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.nullable().optional(),
  locale: z.enum(['en', 'am']).optional(),
});