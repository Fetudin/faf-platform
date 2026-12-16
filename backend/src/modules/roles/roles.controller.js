const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { record } = require('../audit/audit.service');
const { can } = require('../../middleware/auth');
const { MODULES, ACTIONS, SUPER_ADMIN, DISTRIBUTOR_ROLE } = require('../../config/modules');

const withPermissions = {
  permissions: { include: { permission: true } },
  _count: { select: { users: true } },
};
const shape = (r) => ({
  id: r.id, name: r.name, description: r.description, isSystem: r.isSystem,
  userCount: r._count ? r._count.users : undefined,
  permissions: r.permissions.map((rp) => ({ module: rp.permission.module, action: rp.permission.action })),
});

async function getRole(id) {
  const role = await prisma.role.findUnique({ where: { id }, include: withPermissions });
  if (!role) throw ApiError.notFound('Role not found');
  return role;
}

function assertEditable(role) {
  if (role.name === SUPER_ADMIN) throw ApiError.forbidden('The Super Admin role cannot be changed');
}

// Non Super Admins can only hand out permissions they hold themselves
function assertCanGrant(actor, perms) {
  if (actor.isSuperAdmin) return;
  for (const p of perms) {
    if (!can(actor, p.module, p.action)) {
      throw ApiError.forbidden(`You cannot grant ${p.module}:${p.action} because you do not have it`);
    }
  }
}

async function replacePermissions(tx, roleId, perms) {
  await tx.rolePermission.deleteMany({ where: { roleId } });
  if (!perms.length) return;
  const found = await tx.permission.findMany({ where: { OR: perms.map((p) => ({ module: p.module, action: p.action })) } });
  await tx.rolePermission.createMany({ data: found.map((p) => ({ roleId, permissionId: p.id })), skipDuplicates: true });
}

exports.list = asyncHandler(async (req, res) => {
  const roles = await prisma.role.findMany({ orderBy: { name: 'asc' }, include: withPermissions });
  res.json({
    data: roles.map((r) => {
      const s = shape(r);
      return { ...s, permissionCount: s.permissions.length, permissions: undefined };
    }),
  });
});

exports.get = asyncHandler(async (req, res) => {
  res.json({ data: shape(await getRole(req.params.id)) });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, description, permissions } = req.body;
  if ([SUPER_ADMIN, DISTRIBUTOR_ROLE].includes(name)) throw ApiError.badRequest('That role name is reserved');
  assertCanGrant(req.user, permissions);

  const role = await prisma.$transaction(async (tx) => {
    const created = await tx.role.create({ data: { name, description } });
    await replacePermissions(tx, created.id, permissions);
    return created;
  });
  const full = shape(await getRole(role.id));
  await record(req, { action: 'CREATE', entity: 'Role', entityId: role.id, after: full });
  res.status(201).json({ data: full });
});

exports.update = asyncHandler(async (req, res) => {
  const role = await getRole(req.params.id);
  assertEditable(role);
  if (req.body.name && req.body.name !== role.name) {
    if (role.isSystem) throw ApiError.badRequest('System roles cannot be renamed');
    if ([SUPER_ADMIN, DISTRIBUTOR_ROLE].includes(req.body.name)) throw ApiError.badRequest('That role name is reserved');
  }
  const updated = await prisma.role.update({
    where: { id: role.id },
    data: { name: req.body.name, description: req.body.description },
    include: withPermissions,
  });
  await record(req, { action: 'UPDATE', entity: 'Role', entityId: role.id, before: shape(role), after: shape(updated) });
  res.json({ data: shape(updated) });
});

exports.setPermissions = asyncHandler(async (req, res) => {
  const role = await getRole(req.params.id);
  assertEditable(role);
  const { permissions } = req.body;
  assertCanGrant(req.user, permissions);

  await prisma.$transaction((tx) => replacePermissions(tx, role.id, permissions));
  const updated = shape(await getRole(role.id));
  await record(req, { action: 'UPDATE_PERMISSIONS', entity: 'Role', entityId: role.id, before: shape(role), after: updated });
  res.json({ data: updated });
});

exports.remove = asyncHandler(async (req, res) => {
  const role = await getRole(req.params.id);
  assertEditable(role);
  if (role.isSystem) throw ApiError.badRequest('System roles cannot be deleted');
  if (role._count.users > 0) {
    throw ApiError.conflict(`This role is assigned to ${role._count.users} user(s). Reassign them first.`, 'ROLE_IN_USE');
  }
  await prisma.role.delete({ where: { id: role.id } });
  await record(req, { action: 'DELETE', entity: 'Role', entityId: role.id, before: shape(role) });
  res.json({ data: { message: 'Role deleted' } });
});

// GET /permissions : the catalog used to build the permission matrix in the UI
exports.catalog = asyncHandler(async (req, res) => {
  res.json({ data: { modules: MODULES, actions: ACTIONS } });
});