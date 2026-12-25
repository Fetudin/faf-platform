const app = require('./app');
const env = require('./config/env');

app.listen(env.PORT, () => console.log(`FAF API running on http://localhost:${env.PORT}/api/v1`));
// keepalive: a cheap query every 3 minutes so Neon does not suspend or drop the connection (development only)
if (process.env.NODE_ENV !== 'production') {
  const prisma = require('./utils/prisma');
  setInterval(() => prisma.$queryRaw`SELECT 1`.catch(() => {}), 3 * 60 * 1000);
}
// development worker: sends queued emails every 30 s (in production Vercel Cron calls /api/v1/cron/jobs)
if (process.env.NODE_ENV !== 'production') {
  const { processJobs } = require('./modules/jobs/worker');
  setInterval(() => processJobs().catch((e) => console.error('Job worker:', e.message)), 30 * 1000);
}