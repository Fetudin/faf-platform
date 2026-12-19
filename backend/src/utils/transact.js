const prisma = require('./prisma');
// Neon is slow per query, so interactive transactions get a long timeout
module.exports = (fn) => prisma.$transaction(fn, { maxWait: 15000, timeout: 60000 });