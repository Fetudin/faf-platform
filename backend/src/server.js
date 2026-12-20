const app = require('./app');
const env = require('./config/env');

app.listen(env.PORT, () => console.log(`FAF API running on http://localhost:${env.PORT}/api/v1`));
// keepalive: a cheap query every 3 minutes so Neon does not suspend or drop the connection (development only)
if (process.env.NODE_ENV !== 'production') {
  const prisma = require('./utils/prisma');
  setInterval(() => prisma.$queryRaw`SELECT 1`.catch(() => {}), 3 * 60 * 1000);
}