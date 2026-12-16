const { z } = require('zod');

const emailSchema = z.string().trim().toLowerCase().email('Invalid email').max(190);

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[a-z]/, 'Password needs a lowercase letter')
  .regex(/[A-Z]/, 'Password needs an uppercase letter')
  .regex(/[0-9]/, 'Password needs a number');

// Ethiopian mobile/landline in international format: +251 9XXXXXXXX
const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .refine((s) => /^\+251[79]\d{8}$/.test(s), 'Phone must look like +251 9XX XXX XXX');

const idParam = z.object({ id: z.string().uuid('Invalid id') });

const pagingShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

module.exports = { emailSchema, passwordSchema, phoneSchema, idParam, pagingShape };