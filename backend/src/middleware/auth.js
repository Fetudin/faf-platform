const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../utils/prisma');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sha256 } = require('../utils/crypto');
const { MODULES, ACTIONS, SUPER_ADMIN } = require('../config/modules');

const ALL_PERMISSIONS = MODULES.flatMap((m) => ACTIONS.map((a) => `${m.key}:${a}`));

function loadUser(id) {
  return prisma.user.findFirst({
    where: { id, deletedAt: null },
    include: {
      roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
    },
  });
}

function buildPrincipal(user) {
  const roles = user.roles.map((r) => r.role.name);
  const permissions = new Set();
  for (const ur of user.roles) {
    for (const rp of ur.role.permissions) permissions.add(`${rp.permission.module}:${rp.permission.action}`);
  }
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    type: user.type,
    locale: user.locale,
    distributorId: user.distributorId,
    twoFactorEnabled: user.twoFactorEnabled,
    roles,
    isSuperAdmin: roles.includes(SUPER_ADMIN),
    permissions,
  };
}

// Safe object to send to the frontend (permissions as an array of "module:ACTION")
function publicPrincipal(p) {
  return {
    id: p.id,
    email: p.email,
    fullName: p.fullName,
    phone: p.phone,
    type: p.type,
    locale: p.locale,
    distributorId: p.distributorId,
    twoFactorEnabled: p.twoFactorEnabled,
    roles: p.roles,
    isSuperAdmin: p.isSuperAdmin,
    permissions: p.isSuperAdmin ? ALL_PERMISSIONS : [...p.permissions],
  };
}

const passwordFingerprint = (hash) => sha256(hash).slice(0, 16);

function signToken(user) {
  return jwt.sign({ sub: user.id, pv: passwordFingerprint(user.passwordHash) }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (e) {
    throw ApiError.unauthorized('Session expired, please log in again', 'TOKEN_INVALID');
  }

  const user = await loadUser(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not available', 'ACCOUNT_UNAVAILABLE');
  if (payload.pv !== passwordFingerprint(user.passwordHash)) {
    throw ApiError.unauthorized('Password changed, please log in again', 'TOKEN_INVALID');
  }
  req.user = buildPrincipal(user);
  next();
});

function can(principal, module, action) {
  if (principal.isSuperAdmin) return true;
  if (principal.type === 'DISTRIBUTOR' && module !== 'portal') return false;
  return principal.permissions.has(`${module}:${action}`);
}

// authorize('inventory', 'VIEW')
const authorize = (module, action) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!can(req.user, module, action)) return next(ApiError.forbidden());
  next();
};

module.exports = { authenticate, authorize, can, loadUser, buildPrincipal, publicPrincipal, signToken };