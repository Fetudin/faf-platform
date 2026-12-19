const express = require('express');
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { record } = require('../audit/audit.service');

const listQuery = z.object({
  ...pagingShape,
  search: z.string().trim().max(100).optional(),
  status: z.string().trim().max(30).optional(),
  jobId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  isRead: z.enum(['true', 'false']).optional(),
});

// Generic CRUD router. Every route needs the permission (module, action) and writes the audit log.
module.exports = function makeCrud(o) {
  const router = express.Router();
  const perm = o.perm || 'cms';
  const delegate = prisma[o.model];
  const baseWhere = o.baseWhere || {};
  const shape = o.shape || ((r) => r);
  const findOne = async (id) => {
    const row = await delegate.findFirst({ where: { id, ...baseWhere }, include: o.include });
    if (!row) throw ApiError.notFound();
    return row;
  };

  router.use(authenticate);

  router.get('/', authorize(perm, 'VIEW'), validate({ query: listQuery }), asyncHandler(async (req, res) => {
    const q = req.query;
    const paging = parsePagination(q);
    const where = { ...baseWhere };
    if (q.search && o.searchFields && o.searchFields.length) {
      where.OR = o.searchFields.map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } }));
    }
    for (const [key, spec] of Object.entries(o.filters || {})) {
      if (q[key] === undefined) continue;
      if (Array.isArray(spec) && !spec.includes(q[key])) throw ApiError.badRequest(`Invalid ${key}`);
      where[key] = key === 'isRead' ? q[key] === 'true' : q[key];
    }
    const [total, rows] = await Promise.all([
      delegate.count({ where }),
      delegate.findMany({ where, include: o.include, orderBy: o.orderBy || { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
    ]);
    res.json({ data: rows.map(shape), meta: pageMeta(total, paging) });
  }));

  router.get('/:id', authorize(perm, 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
    res.json({ data: shape(await findOne(req.params.id)) });
  }));

  if (!o.noCreate) {
    router.post('/', authorize(perm, 'CREATE'), validate({ body: o.schema.create }), asyncHandler(async (req, res) => {
      let data = { ...req.body };
      if (o.beforeCreate) data = await o.beforeCreate(data, req);
      const row = await delegate.create({ data, include: o.include });
      await record(req, { action: 'CREATE', entity: o.entity, entityId: row.id, after: row });
      res.status(201).json({ data: shape(row) });
    }));
  }

  router.patch('/:id', authorize(perm, 'EDIT'), validate({ params: idParam, body: o.schema.update }), asyncHandler(async (req, res) => {
    const existing = await findOne(req.params.id);
    let data = { ...req.body };
    if (o.beforeUpdate) data = await o.beforeUpdate(data, existing, req);
    const row = await delegate.update({ where: { id: existing.id }, data, include: o.include });
    await record(req, { action: 'UPDATE', entity: o.entity, entityId: row.id, before: existing, after: row });
    res.json({ data: shape(row) });
  }));

  router.delete('/:id', authorize(perm, 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
    const existing = await findOne(req.params.id);
    if (o.softDelete) await delegate.update({ where: { id: existing.id }, data: { deletedAt: new Date() } });
    else await delegate.delete({ where: { id: existing.id } });
    await record(req, { action: 'DELETE', entity: o.entity, entityId: existing.id, before: existing });
    res.json({ data: { message: 'Deleted' } });
  }));

  return router;
};