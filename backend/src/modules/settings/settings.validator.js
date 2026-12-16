const { z } = require('zod');

exports.update = z
  .record(
    z.string().regex(/^[a-z0-9_.]{1,64}$/, 'Setting keys use lowercase letters, numbers, dot and underscore'),
    z.any().refine((v) => v !== null && v !== undefined, 'Value is required')
  )
  .refine((o) => Object.keys(o).length > 0 && Object.keys(o).length <= 50, 'Send between 1 and 50 settings');