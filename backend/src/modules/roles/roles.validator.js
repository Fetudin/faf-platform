const { z } = require('zod');
const { MODULE_KEYS, ACTIONS } = require('../../config/modules');

const permissionItem = z.object({ module: z.enum(MODULE_KEYS), action: z.enum(ACTIONS) });
const permissions = z.array(permissionItem).max(500);

exports.create = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(250).optional(),
  permissions: permissions.default([]),
});
exports.update = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(250).nullable().optional(),
});
exports.setPermissions = z.object({ permissions });