const router = require('express').Router();
const { z } = require('zod');
const { authenticate } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { signUpload } = require('../../utils/cloudinary');

// POST /files/sign  { kind: 'image' | 'document' }
router.post('/sign', authenticate, validate({ body: z.object({ kind: z.enum(['image', 'document']) }) }), (req, res) => {
  res.json({ data: signUpload(req.body.kind, req.body.kind === 'image' ? 'images' : 'docs') });
});

module.exports = router;