const prisma = require('../../utils/prisma');

async function notifyUsers(userIds, { title, body, link }) {
  try {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (!ids.length) return;
    await prisma.notification.createMany({ data: ids.map((userId) => ({ userId, title, body, link })) });
  } catch (e) {
    console.error('Notification failed:', e.message);
  }
}

// Every active staff user who holds the permission (Super Admin always included)
async function notifyPermission(module, action, payload) {
  try {
    const users = await prisma.user.findMany({
      where: {
        isActive: true, deletedAt: null, type: 'STAFF',
        roles: { some: { role: { OR: [{ name: 'Super Admin' }, { permissions: { some: { permission: { module, action } } } }] } } },
      },
      select: { id: true },
    });
    await notifyUsers(users.map((u) => u.id), payload);
  } catch (e) {
    console.error('Notification failed:', e.message);
  }
}

async function notifyDistributor(distributorId, payload) {
  if (!distributorId) return;
  const users = await prisma.user.findMany({ where: { distributorId, isActive: true, deletedAt: null }, select: { id: true } });
  await notifyUsers(users.map((u) => u.id), payload);
}
// Super Admins only; the person who logged in is not notified about themselves
async function notifyLogin(user) {
  try {
    const admins = await prisma.user.findMany({
      where: { isActive: true, deletedAt: null, id: { not: user.id }, roles: { some: { role: { name: 'Super Admin' } } } },
      select: { id: true },
    });
    const time = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa', dateStyle: 'medium', timeStyle: 'short' });
    await notifyUsers(admins.map((a) => a.id), { title: 'New login', body: `${user.fullName} (${user.email}) logged in, ${time}`, link: '/app/admin/audit' });
  } catch (e) {
    console.error('Notification failed:', e.message);
  }
}

module.exports = { notifyUsers, notifyPermission, notifyDistributor, notifyLogin };