const bcrypt = require('bcryptjs');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { record } = require('../audit/audit.service');
const { SUPER_ADMIN, DISTRIBUTOR_ROLE } = require('../../config/modules');

const select = {
  id: true, email: true, phone: true, fullName: true, type: true, isActive: true,
  twoFactorEnabled: true, locale: true, lastLoginAt: true, distributorId: true, createdAt: true,
  roles: { select: { role: { select: { id: true, name: true } } } },
};
const shape = (u) => u && { ...u, roles: u.roles.map((r) => r.role) };

async function getTarget(id) {
  const user = await prisma.user.findFirst({ where: { id, deletedAt: null }, select });
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

// Returns true if the target is a Super Admin. Only a Super Admin may touch one.
function guardTarget(target, actor) {
  const isSA = target.roles.some((r) => r.role.name === SUPER_ADMIN);
  if (isSA && !actor.isSuperAdmin) throw ApiError.forbidden('Only a Super Admin can modify a Super Admin');
  return isSA;
}

async function assertNotLastSuperAdmin(targetId) {
  const others = await prisma.user.count({
    where: {
      id: { not: targetId }, isActive: true, deletedAt: null,
      roles: { some: { role: { name: SUPER_ADMIN } } },
    },
  });
  if (others === 0) throw ApiError.badRequest('At least one active Super Admin is required', 'LAST_SUPER_ADMIN');
}

async function resolveRoles(type, roleIds, actor) {
  if (type === 'DISTRIBUTOR') {
    const r = await prisma.role.findUnique({ where: { name: DISTRIBUTOR_ROLE } });
    if (!r) throw new ApiError(500, 'Distributor role is missing. Run the seed.', 'MISSING_ROLE');
    return [r];
  }
  const unique = [...new Set(roleIds)];
  const roles = await prisma.role.findMany({ where: { id: { in: unique } } });
  if (roles.length !== unique.length) throw ApiError.badRequest('One or more roles do not exist');
  for (const r of roles) {
    if (r.name === DISTRIBUTOR_ROLE) throw ApiError.badRequest('The Distributor role is only for distributor users');
    if (r.name === SUPER_ADMIN && !actor.isSuperAdmin) throw ApiError.forbidden('Only a Super Admin can assign the Super Admin role');
  }
  return roles;
}

exports.list = asyncHandler(async (req, res) => {
  const q = req.query;
  const paging = parsePagination(q);
  const where = { deletedAt: null };
  if (q.type) where.type = q.type;
  if (q.isActive) where.isActive = q.isActive === 'true';
  if (q.roleId) where.roles = { some: { roleId: q.roleId } };
  if (q.search) {
    where.OR = [
      { fullName: { contains: q.search, mode: 'insensitive' } },
      { email: { contains: q.search, mode: 'insensitive' } },
      { phone: { contains: q.search } },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shape), meta: pageMeta(total, paging) });
});

exports.get = asyncHandler(async (req, res) => {
  res.json({ data: shape(await getTarget(req.params.id)) });
});

exports.create = asyncHandler(async (req, res) => {
  const b = req.body;
  if (b.type === 'DISTRIBUTOR') {
    if (!b.distributorId) throw ApiError.badRequest('distributorId is required for distributor users');
    const d = await prisma.distributor.findFirst({ where: { id: b.distributorId, deletedAt: null } });
    if (!d) throw ApiError.badRequest('Distributor not found');
  } else if (b.distributorId) {
    throw ApiError.badRequest('distributorId is only for distributor users');
  }
  const roles = await resolveRoles(b.type, b.roleIds, req.user);
  const passwordHash = await bcrypt.hash(b.password, 12);

  const user = await prisma.user.create({
    data: {
      email: b.email, fullName: b.fullName, phone: b.phone, type: b.type,
      distributorId: b.distributorId, locale: b.locale, passwordHash,
      roles: { create: roles.map((r) => ({ roleId: r.id })) },
    },
    select,
  });
  await record(req, { action: 'CREATE', entity: 'User', entityId: user.id, after: shape(user) });
  res.status(201).json({ data: shape(user) });
});

exports.update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const b = req.body;
  const target = await getTarget(id);
  const isSA = guardTarget(target, req.user);

  const data = {};
  for (const k of ['email', 'fullName', 'phone', 'locale']) if (b[k] !== undefined) data[k] = b[k];

  let roles;
  if (b.roleIds) {
    if (id === req.user.id) throw ApiError.forbidden('You cannot change your own roles');
    if (target.type === 'DISTRIBUTOR') throw ApiError.badRequest('Distributor users have a fixed role');
    roles = await resolveRoles('STAFF', b.roleIds, req.user);
    if (isSA && !roles.some((r) => r.name === SUPER_ADMIN)) await assertNotLastSuperAdmin(id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (roles) {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id })) });
    }
    return tx.user.update({ where: { id }, data, select });
  });
  await record(req, { action: 'UPDATE', entity: 'User', entityId: id, before: shape(target), after: shape(updated) });
  res.json({ data: shape(updated) });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const target = await getTarget(req.params.id);
  guardTarget(target, req.user);
  await prisma.user.update({
    where: { id: target.id },
    data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12) },
  });
  await record(req, { action: 'ADMIN_RESET_PASSWORD', entity: 'User', entityId: target.id });
  res.json({ data: { message: 'Password updated. The user must log in again.' } });
});

exports.toggleActive = asyncHandler(async (req, res) => {
  const target = await getTarget(req.params.id);
  if (target.id === req.user.id) throw ApiError.badRequest('You cannot disable your own account');
  const isSA = guardTarget(target, req.user);
  if (isSA && target.isActive) await assertNotLastSuperAdmin(target.id);

  const updated = await prisma.user.update({ where: { id: target.id }, data: { isActive: !target.isActive }, select });
  await record(req, {
    action: updated.isActive ? 'ENABLE' : 'DISABLE', entity: 'User', entityId: target.id,
    before: { isActive: target.isActive }, after: { isActive: updated.isActive },
  });
  res.json({ data: shape(updated) });
});

// Soft delete. The email stays reserved so history remains consistent.
exports.remove = asyncHandler(async (req, res) => {
  const target = await getTarget(req.params.id);
  if (target.id === req.user.id) throw ApiError.badRequest('You cannot delete your own account');
  const isSA = guardTarget(target, req.user);
  if (isSA) await assertNotLastSuperAdmin(target.id);

  await prisma.user.update({ where: { id: target.id }, data: { deletedAt: new Date(), isActive: false } });
  await record(req, { action: 'DELETE', entity: 'User', entityId: target.id, before: shape(target) });
  res.json({ data: { message: 'User deleted' } });
});

exports.loginHistory = asyncHandler(async (req, res) => {
  const target = await getTarget(req.params.id);
  const paging = parsePagination(req.query);
  const where = { userId: target.id };
  const [total, rows] = await Promise.all([
    prisma.loginHistory.count({ where }),
    prisma.loginHistory.findMany({ where, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows, meta: pageMeta(total, paging) });
});