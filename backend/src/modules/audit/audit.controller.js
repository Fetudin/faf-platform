const prisma = require('../../utils/prisma');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../../utils/pagination');

exports.list = asyncHandler(async (req, res) => {
  const q = req.query;
  const paging = parsePagination(q);
  const where = {};
  if (q.userId) where.userId = q.userId;
  if (q.entity) where.entity = q.entity;
  if (q.entityId) where.entityId = q.entityId;
  if (q.action) where.action = q.action;
  if (q.from || q.to) where.createdAt = { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) };

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);

  const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, email: true } })
    : [];
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));

  res.json({
    data: rows.map((r) => ({ ...r, user: r.userId ? byId[r.userId] || null : null })),
    meta: pageMeta(total, paging),
  });
});