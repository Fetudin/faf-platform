const { z } = require('zod');
const { pagingShape } = require('../../utils/schemas');
const { uuid, str, optStr, comment } = require('../../utils/zodx');

const STAGES = ['INCOMING', 'IN_PROCESS', 'FINAL'];
exports.comment = comment;
exports.templateBody = z.object({
  name: str(100, 2), stage: z.enum(STAGES),
  items: z.array(z.object({ label: str(150, 2), criteria: optStr(250), required: z.boolean().default(true) })).min(1).max(60),
});
exports.templateUpdate = exports.templateBody.partial();

exports.inspection = z.object({
  templateId: uuid, batchId: uuid.optional(), productionOrderId: uuid.optional(), goodsReceiptId: uuid.optional(),
  notes: optStr(500),
  answers: z.array(z.object({ itemId: uuid, pass: z.boolean(), note: optStr(250) })).min(1).max(60),
  defects: z.array(z.object({ type: str(100, 1), severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'), quantity: z.coerce.number().int().min(1).max(1e6).default(1), description: optStr(250) })).max(30).default([]),
});
exports.inspectionQuery = z.object({ ...pagingShape, result: z.enum(['PENDING', 'PASS', 'FAIL']).optional(), batchId: uuid.optional() });
exports.batchQuery = z.object({ ...pagingShape, status: z.enum(['QUARANTINE', 'RELEASED', 'REJECTED']).optional(), search: str(60).optional() });
exports.certificate = z.object({ batchId: uuid });
exports.certQuery = z.object({ ...pagingShape });