const prisma = require('./prisma');
const ApiError = require('./ApiError');

const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

async function userMap(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const users = await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, fullName: true } });
  return Object.fromEntries(users.map((u) => [u.id, u.fullName]));
}

// A person may not approve what they created themselves (Super Admin excepted)
function assertNotSelf(req, creatorId, what = 'request') {
  if (!req.user.isSuperAdmin && creatorId && creatorId === req.user.id) {
    throw ApiError.forbidden(`You cannot approve your own ${what}`);
  }
}

const dayEnd = (d) => { const x = new Date(d); x.setUTCHours(23, 59, 59, 999); return x; };

async function getSetting(key, fallback) {
  const r = await prisma.siteSetting.findUnique({ where: { key } });
  return r ? r.value : fallback;
}
module.exports = { slugify, userMap, assertNotSelf, dayEnd, getSetting };