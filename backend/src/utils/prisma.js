const { PrismaClient } = require('@prisma/client');

const base = new PrismaClient({ log: process.env.NODE_ENV === 'production' ? ['error'] : ['error'] });

const TRANSIENT = ['P1001', 'P1002', 'P1008', 'P1017'];
const isTransient = (e) => TRANSIENT.includes(e && e.code) || /closed the connection|Connection reset|Can't reach database|timed out/i.test((e && e.message) || '');
const WAITS = [1000, 2500, 5000, 8000];

// Retries dropped connections up to 4 times with growing pauses
const prisma = base.$extends({
  query: {
    async $allOperations({ args, query }) {
      for (let i = 0; ; i += 1) {
        try { return await query(args); } catch (e) {
          if (!isTransient(e) || i >= WAITS.length) throw e;
          await new Promise((r) => setTimeout(r, WAITS[i]));
        }
      }
    },
  },
});

module.exports = global.__prisma || (global.__prisma = prisma);