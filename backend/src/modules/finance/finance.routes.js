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
const { uuid, money, str, optStr, comment } = require('../../utils/zodx');
const { dayEnd, assertNotSelf, userMap } = require('../../utils/helpers');
const { vatRate } = require('../../utils/money');
const { record } = require('../audit/audit.service');
const { post, CODES } = require('./posting');
const { notifyUsers } = require('../notifications/notify.service');

router.use(authenticate);
const A = authorize;
const range = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });

async function balances(from, to) {
  const where = from || to ? { entry: { date: { ...(from && { gte: from }), ...(to && { lte: dayEnd(to) }) } } } : {};
  const sums = await prisma.journalLine.groupBy({ by: ['accountId'], where, _sum: { debit: true, credit: true } });
  const accounts = await prisma.ledgerAccount.findMany({ orderBy: { code: 'asc' } });
  const m = Object.fromEntries(sums.map((s) => [s.accountId, s]));
  return accounts.map((a) => {
    const debit = m[a.id] ? num(m[a.id]._sum.debit) : 0;
    const credit = m[a.id] ? num(m[a.id]._sum.credit) : 0;
    const natural = ['ASSET', 'EXPENSE'].includes(a.type) ? r2(debit - credit) : r2(credit - debit);
    return { id: a.id, code: a.code, name: a.name, type: a.type, debit: r2(debit), credit: r2(credit), balance: natural };
  });
}

router.get('/accounts', A('finance', 'VIEW'), asyncHandler(async (req, res) => { res.json({ data: await balances() }); }));
router.post('/accounts', A('finance', 'CREATE'), validate({ body: z.object({ code: z.string().trim().regex(/^\d{4,6}$/, 'Use 4 to 6 digits'), name: str(100, 2), type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']) }) }), asyncHandler(async (req, res) => {
  const a = await prisma.ledgerAccount.create({ data: req.body });
  await record(req, { action: 'CREATE', entity: 'LedgerAccount', entityId: a.id, after: a });
  res.status(201).json({ data: a });
}));

router.get('/journal', A('finance', 'VIEW'), validate({ query: z.object({ ...pagingShape, ...range.shape }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = q.from || q.to ? { date: { ...(q.from && { gte: q.from }), ...(q.to && { lte: dayEnd(q.to) }) } } : {};
  const [total, rows] = await Promise.all([
    prisma.journalEntry.count({ where }),
    prisma.journalEntry.findMany({ where, include: { lines: { include: { account: { select: { code: true, name: true } } } } }, orderBy: { date: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  res.json({
    data: rows.map((e) => ({ id: e.id, date: e.date, description: e.description, refType: e.refType, lines: e.lines.map((l) => ({ code: l.account.code, name: l.account.name, debit: num(l.debit), credit: num(l.credit) })) })),
    meta: pageMeta(total, paging),
  });
}));
router.post('/journal', A('finance', 'CREATE'), validate({ body: z.object({
  date: z.coerce.date().optional(), description: str(200, 3),
  lines: z.array(z.object({ accountId: uuid, debit: money.default(0), credit: money.default(0) })).min(2).max(30),
}) }), asyncHandler(async (req, res) => {
  const accs = await prisma.ledgerAccount.findMany({ where: { id: { in: req.body.lines.map((l) => l.accountId) } } });
  const code = Object.fromEntries(accs.map((a) => [a.id, a.code]));
  if (req.body.lines.some((l) => !code[l.accountId])) throw ApiError.badRequest('Unknown account');
  if (req.body.lines.some((l) => l.debit > 0 && l.credit > 0)) throw ApiError.badRequest('A line is either debit or credit, not both');
  const d = r2(req.body.lines.reduce((s, l) => s + l.debit, 0));
  const c = r2(req.body.lines.reduce((s, l) => s + l.credit, 0));
  if (d !== c || d === 0) throw ApiError.badRequest(`The entry must balance (debit ${d}, credit ${c})`);
  const e = await transact((tx) => post(tx, { date: req.body.date, description: req.body.description, refType: 'MANUAL', userId: req.user.id, lines: req.body.lines.map((l) => ({ code: code[l.accountId], debit: l.debit, credit: l.credit })) }));
  await record(req, { action: 'CREATE', entity: 'JournalEntry', entityId: e.id, after: req.body });
  res.status(201).json({ data: { id: e.id } });
}));

const expBody = z.object({ category: str(60, 2), amount: z.coerce.number().positive().max(1e11), date: z.coerce.date(), description: optStr(300), departmentId: uuid.optional(), receiptUrl: optStr(600) });
const shapeExp = (e, users) => ({ id: e.id, category: e.category, amount: num(e.amount), date: e.date, description: e.description, status: e.status, department: e.department, receiptUrl: e.receiptFileId, createdBy: users[e.createdById] || '', createdById: e.createdById });
router.get('/expenses', A('finance', 'VIEW'), validate({ query: z.object({ ...pagingShape, status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(), ...range.shape }) }), asyncHandler(async (req, res) => {
  const q = req.query; const paging = parsePagination(q);
  const where = {};
  if (q.status) where.status = q.status;
  if (q.from || q.to) where.date = { ...(q.from && { gte: q.from }), ...(q.to && { lte: dayEnd(q.to) }) };
  const [total, rows] = await Promise.all([
    prisma.expense.count({ where }),
    prisma.expense.findMany({ where, include: { department: { select: { id: true, name: true } } }, orderBy: { date: 'desc' }, skip: paging.skip, take: paging.limit }),
  ]);
  const users = await userMap(rows.map((r) => r.createdById));
  res.json({ data: rows.map((e) => shapeExp(e, users)), meta: pageMeta(total, paging) });
}));
router.post('/expenses', A('finance', 'CREATE'), validate({ body: expBody }), asyncHandler(async (req, res) => {
  const { receiptUrl, ...rest } = req.body;
  const e = await prisma.expense.create({ data: { ...rest, receiptFileId: receiptUrl, createdById: req.user.id }, include: { department: { select: { id: true, name: true } } } });
  await record(req, { action: 'CREATE', entity: 'Expense', entityId: e.id, after: rest });
  res.status(201).json({ data: shapeExp(e, { [req.user.id]: req.user.fullName }) });
}));
async function decideExpense(req, res, approve) {
  const e = await prisma.expense.findUnique({ where: { id: req.params.id } });
  if (!e) throw ApiError.notFound('Expense not found');
  if (e.status !== 'PENDING') throw ApiError.badRequest('Only pending expenses can be decided');
  assertNotSelf(req, e.createdById, 'expense');
  await transact(async (tx) => {
    await tx.expense.update({ where: { id: e.id }, data: { status: approve ? 'APPROVED' : 'REJECTED', approvedById: req.user.id } });
    if (approve) await post(tx, { date: e.date, description: `Expense: ${e.category}`, refType: 'EXPENSE', refId: e.id, userId: req.user.id, lines: [{ code: CODES.EXPENSE, debit: num(e.amount) }, { code: CODES.CASH, credit: num(e.amount) }] });
  });
  await notifyUsers([e.createdById], { title: `Expense ${approve ? 'approved' : 'rejected'}`, body: `${e.category}: ${num(e.amount)} ETB`, link: '/app/finance/expenses' });
  await record(req, { action: approve ? 'APPROVE' : 'REJECT', entity: 'Expense', entityId: e.id, after: { comment: req.body.comment } });
  res.json({ data: { ok: true } });
}
router.post('/expenses/:id/approve', A('finance', 'APPROVE'), validate({ params: idParam, body: comment }), asyncHandler((req, res) => decideExpense(req, res, true)));
router.post('/expenses/:id/reject', A('finance', 'APPROVE'), validate({ params: idParam, body: comment }), asyncHandler((req, res) => decideExpense(req, res, false)));
router.delete('/expenses/:id', A('finance', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  const e = await prisma.expense.findUnique({ where: { id: req.params.id } });
  if (!e) throw ApiError.notFound('Expense not found');
  if (e.status !== 'PENDING') throw ApiError.badRequest('Only pending expenses can be deleted');
  await prisma.expense.delete({ where: { id: e.id } });
  await record(req, { action: 'DELETE', entity: 'Expense', entityId: e.id, before: e });
  res.json({ data: { message: 'Deleted' } });
}));
router.get('/budgets', A('finance', 'VIEW'), validate({ query: z.object({ year: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()) }) }), asyncHandler(async (req, res) => {
  const year = req.query.year;
  const budgets = await prisma.budget.findMany({ where: { year }, include: { department: { select: { id: true, name: true } } }, orderBy: { category: 'asc' } });
  const exp = await prisma.expense.findMany({ where: { status: 'APPROVED', date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } }, select: { category: true, departmentId: true, amount: true } });
  res.json({ data: budgets.map((b) => {
    const actual = r2(exp.filter((e) => e.category === b.category && (b.departmentId ? e.departmentId === b.departmentId : true)).reduce((s, e) => s + num(e.amount), 0));
    return { id: b.id, year: b.year, category: b.category, department: b.department, amount: num(b.amount), actual, remaining: r2(num(b.amount) - actual) };
  }) });
}));
router.put('/budgets', A('finance', 'EDIT'), validate({ body: z.object({ year: z.coerce.number().int().min(2000).max(2100), category: str(60, 2), departmentId: uuid.nullable().optional(), amount: money }) }), asyncHandler(async (req, res) => {
  const { year, category, departmentId, amount } = req.body;
  const ex = await prisma.budget.findFirst({ where: { year, category, departmentId: departmentId || null } });
  const row = ex ? await prisma.budget.update({ where: { id: ex.id }, data: { amount } }) : await prisma.budget.create({ data: { year, category, departmentId: departmentId || null, amount } });
  await record(req, { action: ex ? 'UPDATE' : 'CREATE', entity: 'Budget', entityId: row.id, after: req.body });
  res.json({ data: { id: row.id } });
}));
router.delete('/budgets/:id', A('finance', 'DELETE'), validate({ params: idParam }), asyncHandler(async (req, res) => {
  await prisma.budget.delete({ where: { id: req.params.id } });
  await record(req, { action: 'DELETE', entity: 'Budget', entityId: req.params.id });
  res.json({ data: { message: 'Deleted' } });
}));

router.get('/receivables', A('finance', 'VIEW'), asyncHandler(async (req, res) => {
  const invs = await prisma.invoice.findMany({
    where: { status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
    include: { customer: { select: { name: true } }, distributor: { select: { name: true } } }, orderBy: { dueDate: 'asc' },
  });
  const now = Date.now();
  const buckets = { current: 0, d1_30: 0, d31_60: 0, d61_plus: 0 };
  const rows = invs.map((i) => {
    const out = r2(num(i.total) - num(i.paidAmount));
    const late = i.dueDate ? Math.floor((now - i.dueDate.getTime()) / 86400000) : 0;
    const key = late <= 0 ? 'current' : late <= 30 ? 'd1_30' : late <= 60 ? 'd31_60' : 'd61_plus';
    buckets[key] = r2(buckets[key] + out);
    return { id: i.id, number: i.number, party: (i.customer || i.distributor || {}).name || '', dueDate: i.dueDate, total: num(i.total), outstanding: out, daysLate: Math.max(late, 0) };
  });
  res.json({ data: { rows, buckets, total: r2(rows.reduce((s, r) => s + r.outstanding, 0)) } });
}));
router.get('/payables', A('finance', 'VIEW'), asyncHandler(async (req, res) => {
  const pos = await prisma.purchaseOrder.findMany({
    where: { status: { in: ['APPROVED', 'COMPLETED'] } },
    include: { supplier: { select: { name: true } }, items: true, payments: true }, orderBy: { orderDate: 'asc' },
  });
  const rows = pos.map((o) => {
    const rate = num(o.subtotal) > 0 ? num(o.vat) / num(o.subtotal) : 0;
    const received = r2(o.items.reduce((s, i) => s + num(i.receivedQty) * num(i.unitPrice), 0) * (1 + rate));
    const paid = r2(o.payments.reduce((s, p) => s + num(p.amount), 0));
    return { id: o.id, number: o.number, supplier: o.supplier.name, orderDate: o.orderDate, total: num(o.total), received, paid, outstanding: r2(received - paid) };
  }).filter((r) => r.outstanding > 0.005);
  res.json({ data: { rows, total: r2(rows.reduce((s, r) => s + r.outstanding, 0)) } });
}));

router.get('/reports/trial-balance', A('finance', 'VIEW'), validate({ query: range }), asyncHandler(async (req, res) => {
  const rows = (await balances(req.query.from, req.query.to)).filter((r) => r.debit || r.credit);
  res.json({ data: { rows, totalDebit: r2(rows.reduce((s, r) => s + r.debit, 0)), totalCredit: r2(rows.reduce((s, r) => s + r.credit, 0)) } });
}));
router.get('/reports/vat', A('finance', 'VIEW'), validate({ query: range }), asyncHandler(async (req, res) => {
  const b = await balances(req.query.from, req.query.to);
  const out = (b.find((x) => x.code === CODES.VAT_OUT) || {}).balance || 0;
  const input = (b.find((x) => x.code === CODES.VAT_IN) || {}).balance || 0;
  res.json({ data: { rate: await vatRate(), outputVat: out, inputVat: input, payable: r2(out - input) } });
}));
router.get('/reports/profit', A('finance', 'VIEW'), validate({ query: range }), asyncHandler(async (req, res) => {
  const b = await balances(req.query.from, req.query.to);
  const revenue = r2(b.filter((x) => x.type === 'REVENUE').reduce((s, x) => s + x.balance, 0));
  const cogs = (b.find((x) => x.code === CODES.COGS) || {}).balance || 0;
  const operating = r2(b.filter((x) => x.type === 'EXPENSE' && x.code !== CODES.COGS).reduce((s, x) => s + x.balance, 0));
  res.json({ data: { revenue, cogs, grossProfit: r2(revenue - cogs), operatingExpenses: operating, netProfit: r2(revenue - cogs - operating) } });
}));

module.exports = router;
