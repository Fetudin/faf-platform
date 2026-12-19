const ApiError = require('../../utils/ApiError');
const { r2 } = require('../../utils/num');

const CODES = {
  CASH: '1000', AR: '1100', INVENTORY: '1200', VAT_IN: '1300', AP: '2000', VAT_OUT: '2100',
  EQUITY: '3000', REVENUE: '4000', COGS: '5000', EXPENSE: '6000', ADJ: '6100',
};

// Creates a balanced journal entry inside the caller's transaction
async function post(tx, { date, description, refType, refId, userId, lines }) {
  const clean = lines.map((l) => ({ code: l.code, debit: r2(l.debit || 0), credit: r2(l.credit || 0) })).filter((l) => l.debit > 0 || l.credit > 0);
  if (!clean.length) return null;
  const d = r2(clean.reduce((s, l) => s + l.debit, 0));
  const c = r2(clean.reduce((s, l) => s + l.credit, 0));
  if (d !== c) throw new ApiError(500, `Unbalanced journal (${d} vs ${c})`, 'UNBALANCED');
  const accounts = await tx.ledgerAccount.findMany({ where: { code: { in: [...new Set(clean.map((l) => l.code))] } } });
  const byCode = Object.fromEntries(accounts.map((a) => [a.code, a.id]));
  for (const l of clean) {
    if (!byCode[l.code]) throw new ApiError(500, `Ledger account ${l.code} is missing. Run: npm run seed:erp`, 'NO_ACCOUNT');
  }
  return tx.journalEntry.create({
    data: {
      date: date || new Date(), description, refType, refId, createdById: userId,
      lines: { create: clean.map((l) => ({ accountId: byCode[l.code], debit: l.debit, credit: l.credit })) },
    },
  });
}

async function reverseByRef(tx, refType, refId, userId, description) {
  const entries = await tx.journalEntry.findMany({ where: { refType, refId }, include: { lines: { include: { account: true } } } });
  for (const e of entries) {
    await post(tx, {
      description, refType: `${refType}_REV`, refId, userId,
      lines: e.lines.map((l) => ({ code: l.account.code, debit: Number(l.credit), credit: Number(l.debit) })),
    });
  }
}
module.exports = { CODES, post, reverseByRef };