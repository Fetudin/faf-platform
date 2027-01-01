const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const env = require('../../config/env');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { pagingShape } = require('../../utils/schemas');
const { parsePagination, pageMeta } = require('../../utils/pagination');
const { signUpload } = require('../../utils/cloudinary');
const { notifyPermission } = require('../notifications/notify.service');
const v = require('../cms/cms.validators');

// Short browser/CDN cache for read-only content
router.use((req, res, next) => {
  if (req.method === 'GET') res.set('Cache-Control', 'public, max-age=30, s-maxage=120');
  next();
});

const limiter = (limit) => rateLimit({
  windowMs: 60 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
});
const formLimiter = limiter(10);
const uploadLimiter = limiter(15);

async function verifyCaptcha(token) {
  if (!env.RECAPTCHA_SECRET) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: env.RECAPTCHA_SECRET, response: token }),
    });
    const j = await r.json();
    return !!j.success && (j.score === undefined || j.score >= 0.4);
  } catch { return false; }
}
// Bots fill the hidden "website" field: answer OK and store nothing
const formGuard = asyncHandler(async (req, res, next) => {
  if (req.body.website) return res.json({ data: { ok: true } });
  if (!(await verifyCaptcha(req.body.captchaToken))) throw ApiError.badRequest('Spam check failed. Please try again.', 'CAPTCHA_FAILED');
  next();
});

const pubProduct = { kind: 'FINISHED_GOOD', isPublished: true, deletedAt: null };
const productCard = {
  id: true, slug: true, sku: true, name: true,
  category: { select: { slug: true, name: true } },
  images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
};
const newsCard = { id: true, slug: true, title: true, excerpt: true, coverUrl: true, publishedAt: true };

// ---------- settings ----------
router.get('/settings', asyncHandler(async (req, res) => {
  const rows = await prisma.siteSetting.findMany({
    where: { OR: [{ key: { startsWith: 'site.' } }, { key: { in: ['company.name', 'company.email', 'company.phone', 'company.address', 'finance.currency', 'i18n.default'] } }] },
  });
  res.json({ data: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}));

// ---------- home ----------
router.get('/home', asyncHandler(async (req, res) => {
  const [banners, featured, categories, news] = await Promise.all([
    prisma.banner.findMany({ where: { isActive: true, placement: 'HOME_HERO' }, orderBy: { sortOrder: 'asc' } }),
    prisma.product.findMany({ where: { ...pubProduct, isFeatured: true }, select: productCard, orderBy: { updatedAt: 'desc' }, take: 8 }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, slug: true, name: true, imageUrl: true } }),
    prisma.news.findMany({ where: { isPublished: true }, orderBy: { publishedAt: 'desc' }, take: 3, select: newsCard }),
  ]);
  res.json({ data: { banners, featured, categories, news } });
}));

router.get('/pages/:slug', validate({ params: v.slugParam }), asyncHandler(async (req, res) => {
  const page = await prisma.cmsPage.findFirst({ where: { slug: req.params.slug, isPublished: true } });
  if (!page) throw ApiError.notFound('Page not found');
  res.json({ data: { slug: page.slug, title: page.title, content: page.content } });
}));

router.get('/categories', asyncHandler(async (req, res) => {
  res.json({ data: await prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, slug: true, name: true, description: true, imageUrl: true } }) });
}));

// ---------- products ----------
const productQuery = z.object({
  ...pagingShape,
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
});
router.get('/products', validate({ query: productQuery }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { ...pubProduct, ...(req.query.category ? { category: { slug: req.query.category } } : {}) };
  let rows = await prisma.product.findMany({ where, select: productCard, orderBy: { sku: 'asc' } });
  if (req.query.search) {
    const needle = req.query.search.toLowerCase();
    rows = rows.filter((r) => `${r.sku} ${r.slug} ${JSON.stringify(r.name)}`.toLowerCase().includes(needle));
  }
  res.json({ data: rows.slice(paging.skip, paging.skip + paging.limit), meta: pageMeta(rows.length, paging) });
}));

router.get('/products/:slug', validate({ params: v.slugParam }), asyncHandler(async (req, res) => {
  const p = await prisma.product.findFirst({
    where: { slug: req.params.slug, ...pubProduct },
    select: {
      id: true, slug: true, sku: true, name: true, description: true, specs: true, unit: true, updatedAt: true, categoryId: true,
      category: { select: { slug: true, name: true } },
      images: { orderBy: { sortOrder: 'asc' }, select: { url: true } },
      downloads: { select: { label: true, url: true } },
    },
  });
  if (!p) throw ApiError.notFound('Product not found');
  const related = await prisma.product.findMany({ where: { ...pubProduct, categoryId: p.categoryId, id: { not: p.id } }, select: productCard, take: 4 });
  res.json({ data: { product: p, related } });
}));

// ---------- news ----------
router.get('/news', validate({ query: z.object({ ...pagingShape }) }), asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query);
  const where = { isPublished: true };
  const [total, rows] = await Promise.all([
    prisma.news.count({ where }),
    prisma.news.findMany({ where, orderBy: { publishedAt: 'desc' }, skip: paging.skip, take: paging.limit, select: newsCard }),
  ]);
  res.json({ data: rows, meta: pageMeta(total, paging) });
}));
router.get('/news/:slug', validate({ params: v.slugParam }), asyncHandler(async (req, res) => {
  const n = await prisma.news.findFirst({ where: { slug: req.params.slug, isPublished: true }, select: { ...newsCard, body: true } });
  if (!n) throw ApiError.notFound('Article not found');
  res.json({ data: n });
}));

// ---------- gallery, faq, careers, locations ----------
router.get('/gallery', asyncHandler(async (req, res) => {
  res.json({ data: await prisma.galleryItem.findMany({ orderBy: { sortOrder: 'asc' } }) });
}));
router.get('/faqs', asyncHandler(async (req, res) => {
  res.json({ data: await prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }) });
}));
const openJob = () => ({ isOpen: true, OR: [{ deadline: null }, { deadline: { gte: new Date() } }] });
router.get('/jobs', asyncHandler(async (req, res) => {
  res.json({ data: await prisma.jobPosting.findMany({
    where: openJob(), orderBy: { createdAt: 'desc' },
    select: { id: true, slug: true, title: true, department: true, location: true, employmentType: true, deadline: true },
  }) });
}));
router.get('/jobs/:slug', validate({ params: v.slugParam }), asyncHandler(async (req, res) => {
  const job = await prisma.jobPosting.findFirst({ where: { slug: req.params.slug, ...openJob() } });
  if (!job) throw ApiError.notFound('This position is closed or does not exist');
  res.json({ data: job });
}));
router.get('/distributors/locations', asyncHandler(async (req, res) => {
  res.json({ data: await prisma.distributor.findMany({
    where: { isActive: true, showOnMap: true, deletedAt: null, latitude: { not: null }, longitude: { not: null } },
    select: { id: true, name: true, city: true, region: true, address: true, phone: true, latitude: true, longitude: true },
    orderBy: { name: 'asc' },
  }) });
}));

// ---------- sitemap ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
router.get('/sitemap.xml', asyncHandler(async (req, res) => {
  const base = env.CLIENT_URL.split(',')[0].trim().replace(/\/$/, '');
  const [products, news, jobs] = await Promise.all([
    prisma.product.findMany({ where: pubProduct, select: { slug: true, updatedAt: true } }),
    prisma.news.findMany({ where: { isPublished: true }, select: { slug: true, publishedAt: true } }),
    prisma.jobPosting.findMany({ where: openJob(), select: { slug: true, createdAt: true } }),
  ]);
  const urls = [
    ...['', '/about', '/products', '/projects', '/news', '/careers', '/distributors', '/become-a-distributor', '/contact', '/faq', '/privacy', '/terms'].map((p) => ({ loc: base + p })),
    ...products.map((p) => ({ loc: `${base}/products/${p.slug}`, lastmod: p.updatedAt })),
    ...news.map((n) => ({ loc: `${base}/news/${n.slug}`, lastmod: n.publishedAt })),
    ...jobs.map((j) => ({ loc: `${base}/careers/${j.slug}`, lastmod: j.createdAt })),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>';
  res.type('application/xml').send(xml);
}));

// ---------- forms ----------
router.post('/contact', formLimiter, validate({ body: v.contactForm }), formGuard, asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  await prisma.contactMessage.create({ data: { name, email, phone, subject, message } });
  await notifyPermission('cms', 'VIEW', { title: 'New contact message', body: `${name}: ${subject || message.slice(0, 60)}`, link: '/app/cms/contact-messages' });
  res.status(201).json({ data: { ok: true } });
}));

router.post('/job-applications', formLimiter, validate({ body: v.jobApplicationForm }), formGuard, asyncHandler(async (req, res) => {
  const { jobId, fullName, email, phone, coverLetter, cvUrl } = req.body;
  const job = await prisma.jobPosting.findFirst({ where: { id: jobId, ...openJob() } });
  if (!job) throw ApiError.badRequest('This position is no longer open');
  await prisma.jobApplication.create({ data: { jobId, fullName, email, phone, coverLetter, cvUrl } });
  await notifyPermission('cms', 'VIEW', { title: 'New job application', body: `${fullName} applied for ${job.title.en}`, link: '/app/cms/job-applications' });
  res.status(201).json({ data: { ok: true } });
}));

router.post('/distributor-applications', formLimiter, validate({ body: v.distributorForm }), formGuard, asyncHandler(async (req, res) => {
  const { companyName, contactName, email, phone, tin, region, message } = req.body;
  await prisma.distributorApplication.create({ data: { companyName, contactName, email, phone, tin, region, message } });
  await notifyPermission('distributors', 'APPROVE', { title: 'New distributor application', body: companyName, link: '/app/erp/distributors/applications' });
  res.status(201).json({ data: { ok: true } });
}));

// CV upload for anonymous applicants: documents only, strict rate limit, fixed folder
router.post('/uploads/sign', uploadLimiter, (req, res) => {
  res.json({ data: signUpload('document', 'cvs') });
});

module.exports = router;