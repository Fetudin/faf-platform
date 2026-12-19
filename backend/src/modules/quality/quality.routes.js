const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { idParam } = require('../../utils/schemas');
const c = require('./quality.controller');
const v = require('./quality.validators');

router.use(authenticate);
const A = authorize;
router.get('/templates', A('quality', 'VIEW'), c.listTemplates);
router.get('/templates/:id', A('quality', 'VIEW'), validate({ params: idParam }), c.getTemplate);
router.post('/templates', A('quality', 'CREATE'), validate({ body: v.templateBody }), c.createTemplate);
router.patch('/templates/:id', A('quality', 'EDIT'), validate({ params: idParam, body: v.templateUpdate }), c.updateTemplate);
router.delete('/templates/:id', A('quality', 'DELETE'), validate({ params: idParam }), c.removeTemplate);

router.get('/inspections', A('quality', 'VIEW'), validate({ query: v.inspectionQuery }), c.listInspections);
router.post('/inspections', A('quality', 'CREATE'), validate({ body: v.inspection }), c.createInspection);

router.get('/batches', A('quality', 'VIEW'), validate({ query: v.batchQuery }), c.listBatches);
router.post('/batches/:id/release', A('quality', 'APPROVE'), validate({ params: idParam }), c.releaseBatch);
router.post('/batches/:id/reject', A('quality', 'APPROVE'), validate({ params: idParam, body: v.comment }), c.rejectBatch);

router.get('/certificates', A('quality', 'VIEW'), validate({ query: v.certQuery }), c.listCertificates);
router.post('/certificates', A('quality', 'APPROVE'), validate({ body: v.certificate }), c.createCertificate);

module.exports = router;