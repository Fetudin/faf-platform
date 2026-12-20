require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
const prices = { 'TLT-001': 5000, 'TLT-002': 7500, 'BSN-001': 2200, 'BSN-002': 3100, 'BTH-001': 14000, 'TAP-001': 1800, 'PIP-001': 350, 'FIT-001': 650 };
(async () => {
  for (const [sku, basePrice] of Object.entries(prices)) {
    const r = await p.product.updateMany({ where: { sku, basePrice: 0 }, data: { basePrice } });
    console.log(sku, r.count ? `set to ${basePrice}` : 'unchanged');
  }
  await p.$disconnect();
})();
