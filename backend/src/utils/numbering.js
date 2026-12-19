const prisma = require('./prisma');

async function nextNumber({ prefix, model, field = 'number', year = true, pad = 5 }) {
  const stem = year ? `${prefix}-${new Date().getFullYear()}-` : `${prefix}-`;
  const last = await prisma[model].findFirst({
    where: { [field]: { startsWith: stem } }, orderBy: { [field]: 'desc' }, select: { [field]: true },
  });
  const seq = (last ? parseInt(last[field].slice(stem.length), 10) || 0 : 0) + 1;
  return stem + String(seq).padStart(pad, '0');
}

// build(number) must create the record. If another request took the same number, it is retried.
async function createWithNumber(opts, build) {
  const field = opts.field || 'number';
  for (let i = 0; i < 6; i += 1) {
    const number = await nextNumber(opts);
    try {
      return await build(number);
    } catch (e) {
      const target = String((e.meta && e.meta.target) || '');
      if (e.code === 'P2002' && i < 5 && target.includes(field)) continue;
      throw e;
    }
  }
  throw new Error('Could not allocate a document number');
}
module.exports = { nextNumber, createWithNumber };