const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const { num } = require('../../utils/num');
const { uuid, optStr } = require('../../utils/zodx');
const { record } = require('../audit/audit.service');
const H = require('./hr.service');

router.use(authenticate);
const V = authorize('my_space', 'VIEW');
const C = authorize('my_space', 'CREATE');

router.get('/profile', V, asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  res.json({ data: {
    employeeNo: e.employeeNo, jobTitle: e.jobTitle, hireDate: e.hireDate, department: e.department, shift: e.shift && { name: e.shift.name, startTime: e.shift.startTime, endTime: e.shift.endTime },
    phone: e.phone, address: e.address, balances: await H.leaveBalances(e.id, new Date().getUTCFullYear()),
  } });
}));

router.get('/tasks', V, asyncHandler(async (req, res) => {
  const rows = await prisma.task.findMany({ where: { assigneeId: req.user.id }, include: { creator: { select: { fullName: true } } }, orderBy: [{ status: 'asc' }, { dueDate: 'asc' }], take: 100 });
  res.json({ data: rows.map((t) => ({ id: t.id, title: t.title, description: t.description, status: t.status, priority: t.priority, dueDate: t.dueDate, from: t.creator.fullName })) });
}));

router.get('/attendance', V, validate({ query: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }) }), asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const [y, m] = (req.query.month || H.todayEat().iso.slice(0, 7)).split('-').map(Number);
  const rows = await prisma.attendance.findMany({ where: { employeeId: e.id, date: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } }, orderBy: { date: 'desc' } });
  res.json({ data: rows, meta: { today: H.todayEat().iso } });
}));
router.post('/attendance/check-in', C, asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const t = H.todayEat();
  const ex = await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: e.id, date: t.date } } });
  if (ex && ex.checkIn) throw ApiError.badRequest('You already checked in today');
  const data = { checkIn: new Date(), status: H.isLate(e.shift, t.hhmm) ? 'LATE' : 'PRESENT' };
  const row = ex ? await prisma.attendance.update({ where: { id: ex.id }, data }) : await prisma.attendance.create({ data: { employeeId: e.id, date: t.date, ...data } });
  await record(req, { action: 'CHECK_IN', entity: 'Attendance', entityId: row.id });
  res.status(201).json({ data: row });
}));
router.post('/attendance/check-out', C, asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const ex = await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: e.id, date: H.todayEat().date } } });
  if (!ex || !ex.checkIn) throw ApiError.badRequest('Check in first');
  if (ex.checkOut) throw ApiError.badRequest('You already checked out today');
  const row = await prisma.attendance.update({ where: { id: ex.id }, data: { checkOut: new Date() } });
  await record(req, { action: 'CHECK_OUT', entity: 'Attendance', entityId: row.id });
  res.json({ data: row });
}));

router.get('/leaves', V, asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const rows = await prisma.leaveRequest.findMany({ where: { employeeId: e.id }, include: { leaveType: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 50 });
  res.json({ data: rows.map((l) => ({ id: l.id, type: l.leaveType.name, startDate: l.startDate, endDate: l.endDate, days: num(l.days), status: l.status, reason: l.reason })) });
}));
router.post('/leaves', C, validate({ body: z.object({ leaveTypeId: uuid, startDate: z.coerce.date(), endDate: z.coerce.date(), reason: optStr(300) }) }), asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const row = await H.requestLeave(e, req.body);
  await record(req, { action: 'CREATE', entity: 'LeaveRequest', entityId: row.id, after: { days: num(row.days) } });
  res.status(201).json({ data: { id: row.id } });
}));
router.post('/leaves/:id/cancel', C, validate({ params: idParam }), asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const l = await prisma.leaveRequest.findFirst({ where: { id: req.params.id, employeeId: e.id } });
  if (!l) throw ApiError.notFound('Leave request not found');
  if (!['PENDING', 'APPROVED'].includes(l.status) || l.startDate < H.todayEat().date) throw ApiError.badRequest('This request can no longer be cancelled');
  await prisma.leaveRequest.update({ where: { id: l.id }, data: { status: 'CANCELLED' } });
  await record(req, { action: 'CANCEL', entity: 'LeaveRequest', entityId: l.id });
  res.json({ data: { ok: true } });
}));

router.get('/payslips', V, asyncHandler(async (req, res) => {
  const e = await H.employeeOf(req.user.id);
  const rows = await prisma.payslip.findMany({ where: { employeeId: e.id, run: { status: 'APPROVED' } }, include: { run: { select: { period: true } } }, orderBy: { run: { period: 'desc' } }, take: 24 });
  res.json({ data: rows.map((p) => ({ id: p.id, period: p.run.period, basic: num(p.basic), allowances: num(p.allowances), gross: num(p.gross), incomeTax: num(p.incomeTax), pensionEmployee: num(p.pensionEmployee), otherDeductions: num(p.otherDeductions), net: num(p.net) })) });
}));

module.exports = router;