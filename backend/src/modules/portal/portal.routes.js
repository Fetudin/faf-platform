const router = require('express').Router();
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const { idParam } = require('../../utils/schemas');
const { record } = require('../audit/audit.service');
const s = require('./portal.service');
const v = require('./portal.validator');

// Only distributor accounts get in, and the distributor always comes from the logged-in user,
// never from the request. That is what keeps one distributor away from another's data.
const portalOnly = asyncHandler(async (req, res, next) => {
  if (req.user.type !== 'DISTRIBUTOR' || !req.user.distributorId) throw ApiError.forbidden('This area is for distributor accounts');
  const d = await prisma.distributor.findFirst({
    where: { id: req.user.distributorId, deletedAt: null }, include: { tier: true },
  });
  if (!d || !d.isActive) throw ApiError.forbidden('This distributor account is not active');
  req.dist = d;
  next();
});

router.use(authenticate, portalOnly);
router.use(require('./portal.account.routes'));

router.get('/summary', asyncHandler(async (req, res) => { res.json({ data: await s.summary(req.dist) }); }));
router.get('/catalog', asyncHandler(async (req, res) => { res.json({ data: await s.catalog(req.dist) }); }));

router.get('/orders', validate({ query: v.ordersQuery }), asyncHandler(async (req, res) => {
  res.json(await s.listOrders(req.dist, req.query));
}));
router.post('/orders', validate({ body: v.createOrder }), asyncHandler(async (req, res) => {
  const o = await s.createOrder(req.dist, req.user, req.body);
  await record(req, { action: 'PORTAL_ORDER', entity: 'SalesOrder', entityId: o.id, after: { number: o.number, total: o.total } });
  res.status(201).json({ data: o });
}));
router.get('/orders/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  res.json({ data: await s.getOrder(req.dist, req.params.id) });
}));
router.post('/orders/:id/cancel', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const o = await s.cancelOrder(req.dist, req.user, req.params.id);
  await record(req, { action: 'PORTAL_ORDER_CANCEL', entity: 'SalesOrder', entityId: o.id, after: { number: o.number } });
  res.json({ data: o });
}));

router.get('/invoices', validate({ query: v.invoicesQuery }), asyncHandler(async (req, res) => {
  res.json(await s.listInvoices(req.dist, req.query));
}));
router.get('/invoices/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  res.json({ data: await s.getInvoice(req.dist, req.params.id) });
}));

router.get('/requests', validate({ query: v.requestsQuery }), asyncHandler(async (req, res) => {
  res.json(await s.listRequests(req.dist, req.query));
}));
router.post('/requests', validate({ body: v.createRequest }), asyncHandler(async (req, res) => {
  const r = await s.createRequest(req.dist, req.user, req.body);
  await record(req, { action: 'PORTAL_REQUEST', entity: 'Request', entityId: r.id, after: { number: r.number } });
  res.status(201).json({ data: r });
}));
router.get('/requests/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  res.json({ data: await s.getRequest(req.dist, req.params.id) });
}));
router.post('/requests/:id/messages', validate({ params: idParam, body: v.message }), asyncHandler(async (req, res) => {
  const m = await s.addMessage(req.dist, req.user, req.params.id, req.body.body);
  await record(req, { action: 'PORTAL_REPLY', entity: 'Request', entityId: req.params.id, after: { number: m.number } });
  res.status(201).json({ data: { id: m.id } });
}));

module.exports = router;