const prisma = require('../../utils/prisma');
const asyncHandler = require('../../utils/asyncHandler');
const { record } = require('../audit/audit.service');

const readAll = async () => {
  const rows = await prisma.siteSetting.findMany();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
};

exports.get = asyncHandler(async (req, res) => {
  res.json({ data: await readAll() });
});

exports.update = asyncHandler(async (req, res) => {
  const keys = Object.keys(req.body);
  const beforeRows = await prisma.siteSetting.findMany({ where: { key: { in: keys } } });
  const before = Object.fromEntries(beforeRows.map((r) => [r.key, r.value]));

  await prisma.$transaction(
    keys.map((key) =>
      prisma.siteSetting.upsert({ where: { key }, update: { value: req.body[key] }, create: { key, value: req.body[key] } })
    )
  );
  await record(req, { action: 'UPDATE', entity: 'SiteSetting', entityId: keys.join(','), before, after: req.body });
  res.json({ data: await readAll() });
});