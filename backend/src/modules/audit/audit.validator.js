const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');

exports.listQuery = z.object({
  ...pagingShape,
  userId: z.string().uuid().optional(),
  entity: z.string().trim().max(60).optional(),
  entityId: z.string().trim().max(60).optional(),
  action: z.string().trim().max(60).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});