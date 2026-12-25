const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const prisma = require('./utils/prisma');
const ApiError = require('./utils/ApiError');
const errorHandler = require('./middleware/error');

const app = express();
app.set('trust proxy', 1); // Vercel sits behind a proxy
app.disable('x-powered-by');

app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));
if (env.NODE_ENV !== 'production') app.use(morgan('dev'));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later' } },
  })
);

const api = express.Router();
api.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'up', time: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

api.use('/auth', require('./modules/auth/auth.routes'));
api.use('/users', require('./modules/users/users.routes'));
const roles = require('./modules/roles/roles.routes');
api.use('/roles', roles);
api.use('/permissions', roles.permissionsRouter);
api.use('/audit-logs', require('./modules/audit/audit.routes'));
api.use('/settings', require('./modules/settings/settings.routes'));
api.use('/files', require('./modules/files/files.routes'));
api.use('/cms', require('./modules/cms/cms.routes'));
api.use('/public', require('./modules/public/public.routes'));
api.use('/notifications', require('./modules/notifications/notifications.routes'));
api.use('/lookup', require('./modules/lookups/lookups.routes'));
api.use('/inventory', require('./modules/inventory/inventory.routes'));
api.use('/production', require('./modules/production/production.routes'));
api.use('/quality', require('./modules/quality/quality.routes'));
api.use('/procurement', require('./modules/procurement/procurement.routes'));
api.use('/sales', require('./modules/sales/sales.routes'));
api.use('/sales-summary', require('./modules/sales/sales.summary'));
api.use('/distributors', require('./modules/distributors/distributors.routes'));
api.use('/finance', require('./modules/finance/finance.routes'));
api.use('/lookup', require('./modules/lookups/lookups2.routes'));
api.use('/hr', require('./modules/hr/hr.routes'));
api.use('/me', require('./modules/hr/me.routes'));
api.use('/maintenance', require('./modules/maintenance/maintenance.routes'));
api.use('/logistics', require('./modules/logistics/logistics.routes'));
api.use('/internal', require('./modules/internal/internal.routes'));
api.use('/portal', require('./modules/portal/portal.routes'));
api.use('/requests', require('./modules/requests/requests.routes'));
api.use('/onboarding', require('./modules/onboarding/onboarding.routes'));
api.use('/cron', require('./modules/jobs/cron.routes'));
api.use('/reports', require('./modules/reports/reports.routes'));

app.use('/api/v1', api);

app.use((req, res, next) => next(ApiError.notFound('Route not found')));
app.use(errorHandler);

module.exports = app;