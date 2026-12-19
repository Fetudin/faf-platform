const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { num } = require('../../utils/num');
const { createWithNumber } = require('../../utils/numbering');
const { userMap } = require('../../utils/helpers');
const { record } = require('../audit/audit.service');

// ---------------- templates ----------------
const tplInclude = { items: true, _count: { select: { inspections: true } } };
const shapeTpl = (t) => ({ id: t.id, name: t.name, stage: t.stage, used: t._count.inspections, items: t.items.map((i) => ({ id: i.id, label: i.label, criteria: i.criteria, required: i.required })) });

exports.listTemplates = asyncHandler(async (req, res) => {
  const rows = await prisma.inspectionTemplate.findMany({ include: tplInclude, orderBy: { name: 'asc' } });
  res.json({ data: rows.map(shapeTpl) });
});
exports.getTemplate = asyncHandler(async (req, res) => {
  const t = await prisma.inspectionTemplate.findUnique({ where: { id: req.params.id }, include: tplInclude });
  if (!t) throw ApiError.notFound('Checklist not found');
  res.json({ data: shapeTpl(t) });
});
exports.createTemplate = asyncHandler(async (req, res) => {
  const { items, ...rest } = req.body;
  const t = await prisma.inspectionTemplate.create({ data: { ...rest, items: { create: items } }, include: tplInclude });
  await record(req, { action: 'CREATE', entity: 'InspectionTemplate', entityId: t.id, after: shapeTpl(t) });
  res.status(201).json({ data: shapeTpl(t) });
});
exports.updateTemplate = asyncHandler(async (req, res) => {
  const ex = await prisma.inspectionTemplate.findUnique({ where: { id: req.params.id }, include: tplInclude });
  if (!ex) throw ApiError.notFound('Checklist not found');
  const { items, ...rest } = req.body;
  const t = await prisma.inspectionTemplate.update({
    where: { id: ex.id }, data: { ...rest, ...(items ? { items: { deleteMany: {}, create: items } } : {}) }, include: tplInclude,
  });
  await record(req, { action: 'UPDATE', entity: 'InspectionTemplate', entityId: t.id, before: shapeTpl(ex), after: shapeTpl(t) });
  res.json({ data: shapeTpl(t) });
});
exports.removeTemplate = asyncHandler(async (req, res) => {
  const ex = await prisma.inspectionTemplate.findUnique({ where: { id: req.params.id }, include: tplInclude });
  if (!ex) throw ApiError.notFound('Checklist not found');
  if (ex._count.inspections > 0) throw ApiError.conflict('This checklist was used in inspections and cannot be deleted', 'IN_USE');
  await prisma.inspectionTemplate.delete({ where: { id: ex.id } });
  await record(req, { action: 'DELETE', entity: 'InspectionTemplate', entityId: ex.id, before: shapeTpl(ex) });
  res.json({ data: { message: 'Deleted' } });
});

// ---------------- inspections ----------------
const inspInclude = { template: { select: { name: true, stage: true } }, batch: { select: { batchNo: true, product: { select: { sku: true, name: true } } } }, defects: true };
const shapeInsp = (i, users) => ({
  id: i.id, result: i.result, inspectedAt: i.inspectedAt, notes: i.notes, template: i.template, batch: i.batch,
  inspector: users[i.inspectorId] || '', answers: Array.isArray(i.answers) ? i.answers : [],
  defects: i.defects.map((d) => ({ id: d.id, type: d.type, severity: d.severity, quantity: d.quantity, description: d.description })),
});

exports.listInspections = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.result) where.result = q.result;
  if (q.batchId) where.batchId = q.batchId;
  const [total, rows] = await Promise.all([
    prisma.inspection.count({ where }),
    prisma.inspection.findMany({ where, include: inspInclude, orderBy: { inspectedAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const users = await userMap(rows.map((r) => r.inspectorId));
  res.json({ data: rows.map((r) => shapeInsp(r, users)), meta: pageMeta(total, paging) });
});

exports.createInspection = asyncHandler(async (req, res) => {
  const b = req.body;
  const tpl = await prisma.inspectionTemplate.findUnique({ where: { id: b.templateId }, include: { items: true } });
  if (!tpl) throw ApiError.badRequest('Checklist not found');
  if (b.batchId && !(await prisma.batch.findUnique({ where: { id: b.batchId } }))) throw ApiError.badRequest('Batch not found');
  const ans = new Map(b.answers.map((a) => [a.itemId, a]));
  for (const it of tpl.items) if (!ans.has(it.id)) throw ApiError.badRequest(`Answer missing for "${it.label}"`);
  const answers = tpl.items.map((it) => ({ itemId: it.id, label: it.label, required: it.required, pass: ans.get(it.id).pass, note: ans.get(it.id).note || null }));
  const result = answers.some((a) => a.required && !a.pass) ? 'FAIL' : 'PASS';
  const row = await prisma.inspection.create({
    data: {
      templateId: tpl.id, batchId: b.batchId, productionOrderId: b.productionOrderId, goodsReceiptId: b.goodsReceiptId, inspectorId: req.user.id,
      result, answers, notes: b.notes, defects: { create: b.defects },
    },
    include: inspInclude,
  });
  await record(req, { action: 'CREATE', entity: 'Inspection', entityId: row.id, after: { result, batchId: b.batchId } });
  res.status(201).json({ data: shapeInsp(row, { [req.user.id]: req.user.fullName }) });
});

// ---------------- batches: release / reject ----------------
exports.listBatches = asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.search) where.batchNo = { contains: q.search, mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.batch.count({ where }),
    prisma.batch.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit,
      include: { product: { select: { sku: true, name: true, unit: true, kind: true } }, inspections: { orderBy: { inspectedAt: 'desc' }, take: 1, select: { result: true } }, certificates: { select: { number: true } } },
    }),
  ]);
  const sums = rows.length ? await prisma.stockLevel.groupBy({ by: ['batchId'], where: { batchId: { in: rows.map((r) => r.id) } }, _sum: { quantity: true } }) : [];
  const m = Object.fromEntries(sums.map((s) => [s.batchId, num(s._sum.quantity)]));
  res.json({
    data: rows.map((b) => ({
      id: b.id, batchNo: b.batchNo, status: b.status, createdAt: b.createdAt, sku: b.product.sku, name: b.product.name, unit: b.product.unit, kind: b.product.kind,
      onHand: m[b.id] || 0, lastResult: b.inspections[0] ? b.inspections[0].result : null, certificate: b.certificates[0] ? b.certificates[0].number : null,
    })),
    meta: pageMeta(total, paging),
  });
});

async function getBatch(id) {
  const b = await prisma.batch.findUnique({ where: { id } });
  if (!b) throw ApiError.notFound('Batch not found');
  return b;
}
exports.releaseBatch = asyncHandler(async (req, res) => {
  const b = await getBatch(req.params.id);
  if (b.status !== 'QUARANTINE') throw ApiError.badRequest(`This batch is already ${b.status}`);
  const last = await prisma.inspection.findFirst({ where: { batchId: b.id }, orderBy: { inspectedAt: 'desc' } });
  if (!last) throw ApiError.badRequest('Inspect this batch first');
  if (last.result !== 'PASS') throw ApiError.badRequest('The latest inspection failed. Inspect again or reject the batch.');
  await prisma.batch.update({ where: { id: b.id }, data: { status: 'RELEASED' } });
  await record(req, { action: 'RELEASE', entity: 'Batch', entityId: b.id, before: { status: b.status }, after: { status: 'RELEASED' } });
  res.json({ data: { ok: true } });
});
exports.rejectBatch = asyncHandler(async (req, res) => {
  const b = await getBatch(req.params.id);
  if (b.status !== 'QUARANTINE') throw ApiError.badRequest('Only quarantined batches can be rejected. Use a stock adjustment for released stock.');
  await prisma.batch.update({ where: { id: b.id }, data: { status: 'REJECTED' } });
  await record(req, { action: 'REJECT', entity: 'Batch', entityId: b.id, before: { status: b.status }, after: { status: 'REJECTED', comment: req.body.comment } });
  res.json({ data: { ok: true } });
});

// ---------------- certificates ----------------
exports.listCertificates = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const [total, rows] = await Promise.all([
    prisma.certificate.count(),
    prisma.certificate.findMany({ include: { batch: { select: { batchNo: true, product: { select: { sku: true, name: true } } } } }, orderBy: { issuedAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map((c) => ({ id: c.id, number: c.number, issuedAt: c.issuedAt, batchNo: c.batch.batchNo, sku: c.batch.product.sku, name: c.batch.product.name })), meta: pageMeta(total, paging) });
});
exports.createCertificate = asyncHandler(async (req, res) => {
  const b = await getBatch(req.body.batchId);
  if (b.status !== 'RELEASED') throw ApiError.badRequest('Certificates are issued for released batches only');
  const existing = await prisma.certificate.findFirst({ where: { batchId: b.id } });
  if (existing) return res.json({ data: existing });
  const row = await createWithNumber({ prefix: 'CERT', model: 'certificate' }, (number) => prisma.certificate.create({ data: { number, batchId: b.id } }));
  await record(req, { action: 'CREATE', entity: 'Certificate', entityId: row.id, after: row });
  res.status(201).json({ data: row });
});