const { r2 } = require('./num');
const { getSetting } = require('./helpers');

async function vatRate() {
  const v = Number(await getSetting('finance.vat_rate', 0.15));
  return Number.isFinite(v) && v >= 0 && v < 1 ? v : 0.15;
}
async function termsDays() {
  const v = Number(await getSetting('finance.payment_terms_days', 30));
  return Number.isFinite(v) && v >= 0 ? v : 30;
}
// lines: [{ quantity, unitPrice, discountPct }]
function totals(lines, rate) {
  let gross = 0;
  let disc = 0;
  for (const l of lines) {
    const g = l.quantity * l.unitPrice;
    gross += g;
    disc += g * ((l.discountPct || 0) / 100);
  }
  gross = r2(gross); disc = r2(disc);
  const net = r2(gross - disc);
  const vat = r2(net * rate);
  return { gross, discount: disc, net, vat, total: r2(net + vat) };
}
module.exports = { vatRate, termsDays, totals };