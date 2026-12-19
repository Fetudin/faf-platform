const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const r3 = (n) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
const num = (d) => (d === null || d === undefined ? 0 : Number(d));
module.exports = { r2, r3, num };