const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const { r2, num } = require('../../utils/num');
const { getSetting } = require('../../utils/helpers');
const { notifyPermission } = require('../notifications/notify.service');

const EAT = 3 * 3600 * 1000;
function todayEat() {
  const d = new Date(Date.now() + EAT);
  const iso = d.toISOString().slice(0, 10);
  return { iso, hhmm: d.toISOString().slice(11, 16), date: new Date(`${iso}T00:00:00Z`) };
}
const mins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const isLate = (shift, hhmm) => !!shift && mins(hhmm) > mins(shift.startTime) + 15;

async function employeeOf(userId) {
  const e = await prisma.employee.findFirst({
    where: { userId, deletedAt: null },
    include: { department: { select: { id: true, name: true } }, shift: true },
  });
  if (!e) throw ApiError.notFound('You do not have an employee record. Ask HR to create one.');
  return e;
}

// Sundays are not working days
function leaveDays(start, end) {
  let n = 0;
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) if (d.getUTCDay() !== 0) n += 1;
  return n;
}

async function leaveBalances(employeeId, year) {
  const types = await prisma.leaveType.findMany({ orderBy: { name: 'asc' } });
  const used = await prisma.leaveRequest.groupBy({
    by: ['leaveTypeId'], _sum: { days: true },
    where: { employeeId, status: { in: ['PENDING', 'APPROVED'] }, startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
  });
  const m = Object.fromEntries(used.map((u) => [u.leaveTypeId, num(u._sum.days)]));
  return types.map((t) => ({ leaveTypeId: t.id, name: t.name, total: t.daysPerYear, used: m[t.id] || 0, remaining: t.daysPerYear - (m[t.id] || 0) }));
}

async function requestLeave(employee, b) {
  if (b.endDate < b.startDate) throw ApiError.badRequest('The end date is before the start date');
  const type = await prisma.leaveType.findUnique({ where: { id: b.leaveTypeId } });
  if (!type) throw ApiError.badRequest('Leave type not found');
  const days = leaveDays(b.startDate, b.endDate);
  if (days <= 0) throw ApiError.badRequest('The selected dates have no working days');
  const clash = await prisma.leaveRequest.findFirst({
    where: { employeeId: employee.id, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: b.endDate }, endDate: { gte: b.startDate } },
  });
  if (clash) throw ApiError.conflict('You already have leave in these dates');
  const year = b.startDate.getUTCFullYear();
  const bal = (await leaveBalances(employee.id, year)).find((x) => x.leaveTypeId === type.id);
  if (bal && days > bal.remaining) throw ApiError.badRequest(`Only ${bal.remaining} day(s) of ${type.name} leave remain this year`);
  const row = await prisma.leaveRequest.create({
    data: { employeeId: employee.id, leaveTypeId: type.id, startDate: b.startDate, endDate: b.endDate, days, reason: b.reason },
  });
  await notifyPermission('hr', 'APPROVE', { title: 'Leave request to approve', body: `${days} day(s) of ${type.name} leave`, link: '/app/erp/hr/leaves' });
  return row;
}

// ---------- payroll ----------
const DEFAULT_BRACKETS = [
  { upTo: 2000, rate: 0, deduct: 0 }, { upTo: 4000, rate: 0.15, deduct: 300 }, { upTo: 7000, rate: 0.2, deduct: 500 },
  { upTo: 10000, rate: 0.25, deduct: 850 }, { upTo: 14000, rate: 0.3, deduct: 1350 }, { upTo: null, rate: 0.35, deduct: 2050 },
];
async function payrollConfig() {
  const brackets = await getSetting('payroll.tax_brackets', DEFAULT_BRACKETS);
  return {
    brackets: Array.isArray(brackets) && brackets.length ? brackets : DEFAULT_BRACKETS,
    pe: Number(await getSetting('payroll.pension_employee', 0.07)),
    pr: Number(await getSetting('payroll.pension_employer', 0.11)),
  };
}
function incomeTax(taxable, brackets) {
  for (const b of brackets) if (b.upTo === null || taxable <= b.upTo) return Math.max(0, r2(taxable * b.rate - b.deduct));
  return 0;
}
function calcPayslip(basic, allowances, cfg) {
  const gross = r2(basic + allowances);
  const pensionEmployee = r2(basic * cfg.pe);
  const pensionEmployer = r2(basic * cfg.pr);
  const tax = incomeTax(Math.max(gross - pensionEmployee, 0), cfg.brackets);
  return { basic: r2(basic), allowances: r2(allowances), gross, incomeTax: tax, pensionEmployee, pensionEmployer, otherDeductions: 0, net: r2(gross - tax - pensionEmployee) };
}

module.exports = { todayEat, isLate, employeeOf, leaveDays, leaveBalances, requestLeave, payrollConfig, calcPayslip };