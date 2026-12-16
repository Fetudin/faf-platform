const { z } = require('zod');
const { emailSchema, passwordSchema, phoneSchema, pagingShape } = require('../../utils/schemas');

exports.listQuery = z.object({
  ...pagingShape,
  search: z.string().trim().max(100).optional(),
  type: z.enum(['STAFF', 'DISTRIBUTOR']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  roleId: z.string().uuid().optional(),
});

exports.create = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2).max(120),
  phone: phoneSchema.optional(),
  password: passwordSchema,
  type: z.enum(['STAFF', 'DISTRIBUTOR']).default('STAFF'),
  distributorId: z.string().uuid().optional(),
  roleIds: z.array(z.string().uuid()).max(20).default([]),
  locale: z.enum(['en', 'am']).default('en'),
});

exports.update = z.object({
  email: emailSchema.optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.nullable().optional(),
  locale: z.enum(['en', 'am']).optional(),
  roleIds: z.array(z.string().uuid()).max(20).optional(),
});

exports.resetPassword = z.object({ newPassword: passwordSchema });

exports.historyQuery = z.object({ ...pagingShape });