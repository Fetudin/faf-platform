const router = require('express').Router();
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, can } = require('../../middleware/auth');

router.use(authenticate);
const any = (...mods) => (req, res, next) => (mods.some((m) => can(req.user, m, 'VIEW')) ? next() : next(ApiError.forbidden()));
const defs = {
  employees: { mods: ['hr'], run: async () => (await prisma.employee.findMany({ where: { deletedAt: null }, select: { id: true, employeeNo: true, user: { select: { fullName: true } } }, orderBy: { employeeNo: 'asc' } })).map((e) => ({ id: e.id, name: `${e.employeeNo} ${e.user.fullName}` })) },
  candidates: { mods: ['hr'], run: async () => (await prisma.user.findMany({ where: { type: 'STAFF', isActive: true, deletedAt: null, employee: { is: null } }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } })).map((u) => ({ id: u.id, name: u.fullName })) },
  'leave-types': { mods: ['hr', 'my_space'], run: async () => (await prisma.leaveType.findMany({ orderBy: { name: 'asc' } })).map((t) => ({ id: t.id, name: `${t.name} (${t.daysPerYear} days/year)` })) },
  machines: { mods: ['maintenance'], run: async () => (await prisma.machine.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } })).map((m) => ({ id: m.id, name: `${m.code} ${m.name}` })) },
  vehicles: { mods: ['logistics'], run: async () => (await prisma.vehicle.findMany({ where: { isActive: true }, orderBy: { plateNo: 'asc' } })).map((v) => ({ id: v.id, name: `${v.plateNo} (${v.type})` })) },
  drivers: { mods: ['logistics'], run: async () => (await prisma.driver.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } })).map((d) => ({ id: d.id, name: d.name })) },
  people: { mods: ['my_space'], run: async () => (await prisma.user.findMany({ where: { type: 'STAFF', isActive: true, deletedAt: null }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } })).map((u) => ({ id: u.id, name: u.fullName })) },
  'delivery-orders': { mods: ['logistics'], run: async () => (await prisma.salesOrder.findMany({ where: { deletedAt: null, status: { in: ['READY', 'SHIPPED'] } }, select: { id: true, number: true }, orderBy: { createdAt: 'desc' }, take: 200 })).map((o) => ({ id: o.id, name: o.number })) },
};
for (const [name, d] of Object.entries(defs)) {
  router.get(`/${name}`, any(...d.mods), asyncHandler(async (req, res) => { res.json({ data: await d.run() }); }));
}
module.exports = router;