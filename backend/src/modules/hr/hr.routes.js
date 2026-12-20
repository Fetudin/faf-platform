const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const transact = require('../../utils/transact');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam, pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { r2, num } = require('../../utils/num');
const { uuid, money, str, optStr, mk, comment } = require('../../utils/zodx');
const { createWithNumber } = require('../../utils/numbering');
const { assertNotSelf } = require('../../utils/helpers');
const { record } = require('../audit/audit.service');
const { post, CODES } = require('../finance/posting');
const { notifyUsers } = require('../notifications/notify.service');
const makeCrud = require('../cms/crud');
const H = require('./hr.service');

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
router.use('/departments', makeCrud({ model: 'department', entity: 'Department', perm: 'hr', schema: mk({ code: z.string().trim().toUpperCase().min(2).max(10), name: str(80, 2) }), searchFields: ['code', 'name'], orderBy: { name: 'asc' } }));
router.use('/shifts', makeCrud({ model: 'shift', entity: 'Shift', perm: 'hr', schema: mk({ name: str(40, 2), startTime: hhmm, endTime: hhmm }), orderBy: { name: 'asc' } }));
router.use('/leave-types', makeCrud({ model: 'leaveType', entity: 'LeaveType', perm: 'hr', schema: mk({ name: str(40, 2), daysPerYear: z.coerce.number().int().min(0).max(365) }), orderBy: { name: 'asc' } }));

router.use(authenticate);
const A = authorize;
const ins = 'insensitive';

// ---------- employees ----------
const empShape = {
  departmentId: uuid, shiftId: uuid.nullable().optional(), jobTitle: str(100, 2), hireDate: z.coerce.date(), baseSalary: money,
  tin: optStr(30), pensionNo: optStr(30), bankAccount: optStr(40), phone: optStr(30), address: optStr(200),
};
const empCreate = z.object({ userId: uuid, ...empShape });
const empUpdate = z.object(empShape).partial().extend({ status: z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED']).optional() });
const empInclude = { user: { select: { id: true, email: true, fullName: true } }, department: { select: { id: true, name: true } }, shift: { select: { id: true, name: true } } };
const shapeEmp = (e) => ({ ...e, baseSalary: num(e.baseSalary) });

router.get('/employees', A('hr', 'VIEW'), validate({ query: z.object({ ...pagingShape, search: str(60).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = { deletedAt: null };
  if (q.search) where.OR = [{ employeeNo: { contains: q.search, mode: ins } }, { jobTitle: { contains: q.search, mode: ins } }, { user: { fullName: { contains: q.search, mode: ins } } }];
  const [total, rows] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({ where, include: empInclude, orderBy: { employeeNo: 'asc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(shapeEmp), meta: pageMeta(total, paging) });
}));
router.get('/candidates', A('hr', 'VIEW'), asyncHandler(async (req, res) => {
  res.json({ data: await prisma.user.findMany({ where: { type: 'STAFF', isActive: true, deletedAt: null, employee: { is: null } }, select: { id: true, fullName: true, email: true }, orderBy: { fullName: 'asc' } }) });
}));
router.post('/employees', A('hr', 'CREATE'), validate({ body: empCreate }), asyncHandler(async (req, res) => {
  const b = req.body;
  const u = await prisma.user.findFirst({ where: { id: b.userId, type: 'STAFF', deletedAt: null }, include: { employee: true } });
  if (!u) throw ApiError.badRequest('Staff user not found');
  if (u.employee) throw ApiError.conflict('This user already has an employee record');
  const row = await createWithNumber({ prefix: 'EMP', model: 'employee', field: 'employeeNo', year: false, pad: 4 }, (employeeNo) =>
    prisma.employee.create({ data: { ...b, employeeNo }, include: empInclude }));
  await record(req, { action: 'CREATE', entity: 'Employee', entityId: row.id, after: { employeeNo: row.employeeNo } });
  res.status(201).json({ data: shapeEmp(row) });
}));
router.patch('/employees/:id', A('hr', 'EDIT'), validate({ params: idParam, body: empUpdate }), asyncHandler(async (req, res) => {
  const ex = await prisma.employee.findFirst({ where: { id: req.params.id, deletedAt: null } });
  if (!ex) throw ApiError.notFound('Employee not found');
  const row = await prisma.employee.update({ where: { id: ex.id }, data: req.body, include: empInclude });
  await record(req, { action: 'UPDATE', entity: 'Employee', entityId: ex.id, before: { ...ex, baseSalary: undefined }, after: { ...req.body, baseSalary: undefined } });
  res.json({ data: shapeEmp(row) });
}));
router.delete('/employees/:id', A('hr', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const ex = await prisma.employee.findFirst({ where: { id: req.params.id, deletedAt: null } });
  if (!ex) throw ApiError.notFound('Employee not found');
  await prisma.employee.update({ where: { id: ex.id }, data: { deletedAt: new Date(), status: 'TERMINATED' } });
  await record(req, { action: 'DELETE', entity: 'Employee', entityId: ex.id, before: { employeeNo: ex.employeeNo } });
  res.json({ data: { message: 'Deleted' } });
}));

// ---------- attendance ----------
router.get('/attendance', A('hr', 'VIEW'), validate({ query: z.object({ ...pagingShape, date: z.coerce.date().optional(), employeeId: uuid.optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.date) where.date = q.date;
  if (q.employeeId) where.employeeId = q.employeeId;
  const [total, rows] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({ where, include: { employee: { select: { employeeNo: true, user: { select: { fullName: true } } } } }, orderBy: [{ date: 'desc' }, { checkIn: 'asc' }], skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map((a) => ({ id: a.id, date: a.date, checkIn: a.checkIn, checkOut: a.checkOut, status: a.status, employeeNo: a.employee.employeeNo, name: a.employee.user.fullName })), meta: pageMeta(total, paging) });
}));
router.post('/attendance/manual', A('hr', 'EDIT'), validate({ body: z.object({
  employeeId: uuid, date: z.coerce.date(), checkIn: z.coerce.date().optional(), checkOut: z.coerce.date().optional(), status: z.enum(['PRESENT', 'LATE', 'ABSENT', 'LEAVE']),
}) }), asyncHandler(async (req, res) => {
  const { employeeId, date, ...rest } = req.body;
  const row = await prisma.attendance.upsert({ where: { employeeId_date: { employeeId, date } }, update: rest, create: { employeeId, date, ...rest } });
  await record(req, { action: 'MANUAL_ATTENDANCE', entity: 'Attendance', entityId: row.id, after: req.body });
  res.json({ data: { id: row.id } });
}));

// ---------- leave ----------
const leaveShape = (l) => ({ id: l.id, status: l.status, startDate: l.startDate, endDate: l.endDate, days: num(l.days), reason: l.reason, createdAt: l.createdAt, type: l.leaveType.name, employeeNo: l.employee.employeeNo, name: l.employee.user.fullName });
const leaveInclude = { leaveType: { select: { name: true } }, employee: { select: { employeeNo: true, userId: true, user: { select: { fullName: true } } } } };
router.get('/leave-requests', A('hr', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional() }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = q.status ? { status: q.status } : {};
  const [total, rows] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({ where, include: leaveInclude, orderBy: { createdAt: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({ data: rows.map(leaveShape), meta: pageMeta(total, paging) });
}));
async function decideLeave(req, res, approve) {
  const l = await prisma.leaveRequest.findUnique({ where: { id: req.params.id }, include: leaveInclude });
  if (!l) throw ApiError.notFound('Leave request not found');
  if (l.status !== 'PENDING') throw ApiError.badRequest('Only pending requests can be decided');
  assertNotSelf(req, l.employee.userId, 'leave request');
  await prisma.leaveRequest.update({ where: { id: l.id }, data: { status: approve ? 'APPROVED' : 'REJECTED', approverId: req.user.id, decidedAt: new Date() } });
  await notifyUsers([l.employee.userId], { title: `Leave ${approve ? 'approved' : 'rejected'}`, body: `${num(l.days)} day(s) of ${l.leaveType.name}${req.body.comment ? `: ${req.body.comment}` : ''}`, link: '/app/my-space' });
  await record(req, { action: approve ? 'APPROVE' : 'REJECT', entity: 'LeaveRequest', entityId: l.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}
router.post('/leave-requests/:id/approve', A('hr', 'APPROVE'), validate({ params: idParam, body: comment }), asyncHandler((req, res) => decideLeave(req, res, true)));
router.post('/leave-requests/:id/reject', A('hr', 'APPROVE'), validate({ params: idParam, body: comment }), asyncHandler((req, res) => decideLeave(req, res, false)));

// ---------- payroll ----------
const sum = (list, k) => r2(list.reduce((s, x) => s + num(x[k]), 0));
router.get('/payroll-runs', A('hr', 'VIEW'), asyncHandler(async (req, res) => {
  const runs = await prisma.payrollRun.findMany({ include: { payslips: true }, orderBy: { period: 'desc' }, take: 36 });
  res.json({ data: runs.map((r) => ({ id: r.id, period: r.period, status: r.status, employees: r.payslips.length, gross: sum(r.payslips, 'gross'), tax: sum(r.payslips, 'incomeTax'), pension: r2(sum(r.payslips, 'pensionEmployee') + sum(r.payslips, 'pensionEmployer')), net: sum(r.payslips, 'net') })) });
}));
router.get('/payroll-runs/:id/payslips', A('hr', 'VIEW'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const rows = await prisma.payslip.findMany({ where: { runId: req.params.id }, include: { employee: { select: { employeeNo: true, user: { select: { fullName: true } }, department: { select: { name: true } } } } } });
  res.json({ data: rows.map((p) => ({ id: p.id, employeeNo: p.employee.employeeNo, name: p.employee.user.fullName, department: p.employee.department.name, basic: num(p.basic), allowances: num(p.allowances), gross: num(p.gross), incomeTax: num(p.incomeTax), pensionEmployee: num(p.pensionEmployee), pensionEmployer: num(p.pensionEmployer), net: num(p.net) })) });
}));
router.post('/payroll-runs/generate', A('hr', 'CREATE'), validate({ body: z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM') }) }), asyncHandler(async (req, res) => {
  const { period } = req.body;
  const cfg = await H.payrollConfig();
  const emps = await prisma.employee.findMany({ where: { status: 'ACTIVE', deletedAt: null } });
  if (!emps.length) throw ApiError.badRequest('There are no active employees');
  const run = await transact(async (tx) => {
    let r = await tx.payrollRun.findUnique({ where: { period } });
    if (r && r.status !== 'DRAFT') throw ApiError.conflict('This period is already approved');
    if (!r) r = await tx.payrollRun.create({ data: { period } });
    else await tx.payslip.deleteMany({ where: { runId: r.id } });
    await tx.payslip.createMany({ data: emps.map((e) => ({ runId: r.id, employeeId: e.id, ...H.calcPayslip(num(e.baseSalary), 0, cfg) })) });
    return r;
  });
  await record(req, { action: 'GENERATE', entity: 'PayrollRun', entityId: run.id, after: { period, employees: emps.length } });
  res.status(201).json({ data: { id: run.id, period, employees: emps.length } });
}));
router.post('/payroll-runs/:id/approve', A('hr', 'APPROVE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const run = await prisma.payrollRun.findUnique({ where: { id: req.params.id }, include: { payslips: { include: { employee: { select: { userId: true } } } } } });
  if (!run) throw ApiError.notFound('Payroll run not found');
  if (run.status !== 'DRAFT') throw ApiError.badRequest('Only draft runs can be approved');
  if (!run.payslips.length) throw ApiError.badRequest('This run has no payslips');
  const p = run.payslips;
  const gross = sum(p, 'gross'); const er = sum(p, 'pensionEmployer'); const net = sum(p, 'net');
  const withheld = r2(sum(p, 'incomeTax') + sum(p, 'pensionEmployee') + er + sum(p, 'otherDeductions'));
  await transact(async (tx) => {
    await tx.payrollRun.update({ where: { id: run.id }, data: { status: 'APPROVED', approvedById: req.user.id } });
    await post(tx, { description: `Payroll ${run.period}`, refType: 'PAYROLL', refId: run.id, userId: req.user.id, lines: [{ code: CODES.EXPENSE, debit: r2(gross + er) }, { code: CODES.CASH, credit: net }, { code: CODES.AP, credit: withheld }] });
  });
  await notifyUsers(p.map((x) => x.employee.userId), { title: `Payslip ready: ${run.period}`, body: 'Your payslip is available in My Space.', link: '/app/my-space' });
  await record(req, { action: 'APPROVE', entity: 'PayrollRun', entityId: run.id, after: { period: run.period, gross, net } });
  res.json({ data: { ok: true } });
}));
router.delete('/payroll-runs/:id', A('hr', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const run = await prisma.payrollRun.findUnique({ where: { id: req.params.id } });
  if (!run) throw ApiError.notFound('Payroll run not found');
  if (run.status !== 'DRAFT') throw ApiError.badRequest('Only draft runs can be deleted');
  await transact(async (tx) => { await tx.payslip.deleteMany({ where: { runId: run.id } }); await tx.payrollRun.delete({ where: { id: run.id } }); });
  await record(req, { action: 'DELETE', entity: 'PayrollRun', entityId: run.id, before: { period: run.period } });
  res.json({ data: { message: 'Deleted' } });
}));

module.exports = router;