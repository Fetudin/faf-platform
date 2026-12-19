require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const ACCOUNTS = [
  ['1000', 'Cash and Bank', 'ASSET'], ['1100', 'Accounts Receivable', 'ASSET'], ['1200', 'Inventory', 'ASSET'], ['1300', 'VAT Receivable (input)', 'ASSET'],
  ['2000', 'Accounts Payable', 'LIABILITY'], ['2100', 'VAT Payable (output)', 'LIABILITY'], ['3000', 'Owner Equity', 'EQUITY'],
  ['4000', 'Sales Revenue', 'REVENUE'], ['5000', 'Cost of Goods Sold', 'EXPENSE'], ['6000', 'Operating Expenses', 'EXPENSE'], ['6100', 'Stock Adjustments and Losses', 'EXPENSE'],
];
const FINAL = ['Glaze is smooth and free of cracks', 'Dimensions within tolerance', 'No visible chips or pinholes', 'Water test: no leaks'];
const INCOMING = ['Quantity matches the delivery note', 'Packaging is intact', 'Material quality matches the specification'];

async function main() {
  await prisma.ledgerAccount.createMany({ data: ACCOUNTS.map(([code, name, type]) => ({ code, name, type })), skipDuplicates: true });
  await prisma.siteSetting.upsert({ where: { key: 'finance.payment_terms_days' }, update: {}, create: { key: 'finance.payment_terms_days', value: 30 } });

  for (const [code, name] of [['MAIN', 'Main warehouse (finished goods)'], ['RAW', 'Raw materials store']]) {
    await prisma.warehouse.upsert({ where: { code }, update: {}, create: { code, name } });
  }
  await prisma.productionLine.upsert({ where: { code: 'L1' }, update: {}, create: { code: 'L1', name: 'Production line 1' } });

  for (const [name, stage, items] of [['Final inspection: sanitary ware', 'FINAL', FINAL], ['Incoming materials', 'INCOMING', INCOMING]]) {
    if (!(await prisma.inspectionTemplate.findUnique({ where: { name } }))) {
      await prisma.inspectionTemplate.create({ data: { name, stage, items: { create: items.map((label) => ({ label })) } } });
    }
  }

  // sample raw materials + a bill of materials for the sample toilet (replace with your real ones)
  const cat = await prisma.category.upsert({ where: { slug: 'internal-materials' }, update: {}, create: { slug: 'internal-materials', name: { en: 'Internal materials', am: '' }, isActive: false, sortOrder: 999 } });
  const raw = {};
  for (const [sku, en, unit, cost] of [['RM-CLAY', 'Ceramic clay', 'kg', 20], ['RM-GLAZE', 'Glaze', 'kg', 80], ['RM-PACK', 'Packaging set', 'pcs', 150]]) {
    raw[sku] = await prisma.product.upsert({
      where: { sku }, update: {},
      create: { sku, slug: sku.toLowerCase(), kind: 'RAW_MATERIAL', categoryId: cat.id, name: { en, am: '' }, unit, costPrice: cost, minStockLevel: 50, isPublished: false },
    });
  }
  const toilet = await prisma.product.findUnique({ where: { sku: 'TLT-001' } });
  if (toilet && !(await prisma.bom.findFirst({ where: { productId: toilet.id } }))) {
    await prisma.bom.create({ data: { productId: toilet.id, outputQty: 1, items: { create: [
      { materialId: raw['RM-CLAY'].id, quantity: 18, wastePct: 5 }, { materialId: raw['RM-GLAZE'].id, quantity: 0.8, wastePct: 3 }, { materialId: raw['RM-PACK'].id, quantity: 1, wastePct: 0 },
    ] } } });
    await prisma.product.update({ where: { id: toilet.id }, data: { basePrice: 5000 } });
  }
  console.log('ERP base data ready (ledger accounts, warehouses, line, checklists, sample materials and BOM).');
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());