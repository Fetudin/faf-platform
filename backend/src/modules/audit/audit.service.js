const prisma = require('../../utils/prisma');

const SENSITIVE = ['passwordHash', 'twoFactorSecret', 'tokenHash'];
const clean = (obj) =>
  obj === undefined || obj === null
    ? undefined
    : JSON.parse(JSON.stringify(obj, (k, v) => (SENSITIVE.includes(k) ? undefined : v)));

// record(req, { action, entity, entityId, before, after, userId? })
async function record(req, { action, entity, entityId, before, after, userId }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId || (req.user && req.user.id) || null,
        action,
        entity,
        entityId: entityId || null,
        before: clean(before),
        after: clean(after),
        ip: req.ip,
      },
    });
  } catch (e) {
    console.error('Audit log write failed:', e.message);
  }
}
module.exports = { record };