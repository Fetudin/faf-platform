const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');

const id = z.string().uuid('Invalid id');
const txt = (n) => z.string().trim().max(n);
const email = z.string().trim().toLowerCase().email('Invalid email').max(190);
const money = z.coerce.number().min(0).max(1e12);
const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

exports.listQuery = z.object({
  ...pagingShape,
  search: txt(100).optional(),
  isActive: z.enum(['true', 'false']).optional(),
});

exports.create = z.object({
  code: z.string().trim().toUpperCase().min(2).max(20),
  name: z.string().trim().min(2).max(160),
  tin: txt(40).optional(), contactName: txt(120).optional(), phone: txt(30).optional(), email: email.optional(),
  address: txt(250).optional(), region: txt(80).optional(), city: txt(80).optional(),
  tierId: id.optional(), creditLimit: money.optional(),
  latitude: lat.optional(), longitude: lng.optional(), showOnMap: z.boolean().optional(),
});

exports.update = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  tin: txt(40).nullable().optional(), contactName: txt(120).nullable().optional(), phone: txt(30).nullable().optional(),
  email: email.nullable().optional(), address: txt(250).nullable().optional(),
  region: txt(80).nullable().optional(), city: txt(80).nullable().optional(),
  tierId: id.nullable().optional(), creditLimit: money.optional(),
  latitude: lat.nullable().optional(), longitude: lng.nullable().optional(),
  showOnMap: z.boolean().optional(), isActive: z.boolean().optional(),
});