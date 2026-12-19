const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../../utils/prisma');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth');
const validate = require('../../middleware/validate');
const { record } = require('../audit/audit.service');
const makeCrud = require('./crud');
const v = require('./cms.validators');

// ---------- website content ----------
router.use('/pages', makeCrud({ model: 'cmsPage', entity: 'CmsPage', schema: v.pages, searchFields: ['slug'], orderBy: { slug: 'asc' } }));
router.use('/banners', makeCrud({ model: 'banner', entity: 'Banner', schema: v.banners, orderBy: { sortOrder: 'asc' } }));
router.use('/gallery', makeCrud({ model: 'galleryItem', entity: 'GalleryItem', schema: v.gallery, searchFields: ['category'], orderBy: { sortOrder: 'asc' } }));
router.use('/faqs', makeCrud({ model: 'faq', entity: 'Faq', schema: v.faqs, orderBy: { sortOrder: 'asc' } }));
router.use('/jobs', makeCrud({ model: 'jobPosting', entity: 'JobPosting', schema: v.jobs, searchFields: ['slug', 'department'] }));
router.use('/categories', makeCrud({ model: 'category', entity: 'Category', schema: v.categories, searchFields: ['slug'], orderBy: { sortOrder: 'asc' } }));

router.use('/news', makeCrud({
  model: 'news', entity: 'News', schema: v.news, searchFields: ['slug'],
  beforeCreate: (d, req) => ({ ...d, authorId: req.user.id, publishedAt: d.isPublished ? new Date() : null }),
  beforeUpdate: (d, ex) => (d.isPublished && !ex.publishedAt ? { ...d, publishedAt: new Date() } : d),
}));

// ---------- products (website catalog = finished goods) ----------
const productInclude = {
  category: { select: { id: true, slug: true, name: true } },
  images: { orderBy: { sortOrder: 'asc' } },
  downloads: true,
};
const productShape = (p) => ({
  ...p,
  basePrice: Number(p.basePrice), costPrice: undefined,
  images: (p.images || []).map((i) => i.url),
  downloads: (p.downloads || []).map((d) => ({ label: (d.label && d.label.en) || '', url: d.url })),
});
function productWrite(d, update) {
  const { images, downloads, ...rest } = d;
  const out = { ...rest };
  if (images) {
    const create = images.map((url, i) => ({ url, sortOrder: i }));
    out.images = update ? { deleteMany: {}, create } : { create };
  }
  if (downloads) {
    const create = downloads.map((x) => ({ label: { en: x.label, am: x.label }, url: x.url }));
    out.downloads = update ? { deleteMany: {}, create } : { create };
  }
  return out;
}
async function assertCategory(id) {
  if (!(await prisma.category.findUnique({ where: { id } }))) throw ApiError.badRequest('Category not found');
}
router.use('/products', makeCrud({
  model: 'product', entity: 'Product', schema: v.products, include: productInclude, shape: productShape,
  baseWhere: { kind: 'FINISHED_GOOD', deletedAt: null }, softDelete: true, searchFields: ['sku', 'slug'],
  filters: { categoryId: true }, orderBy: { createdAt: 'desc' },
  beforeCreate: async (d) => { await assertCategory(d.categoryId); return { ...productWrite(d, false), kind: 'FINISHED_GOOD' }; },
  beforeUpdate: async (d) => { if (d.categoryId) await assertCategory(d.categoryId); return productWrite(d, true); },
}));

// ---------- inboxes (created by the public forms) ----------
router.use('/contact-messages', makeCrud({
  model: 'contactMessage', entity: 'ContactMessage', noCreate: true, schema: { update: v.contactUpdate },
  searchFields: ['name', 'email', 'subject'], filters: { isRead: true },
  beforeUpdate: (d, ex, req) => ({ ...d, handledById: req.user.id }),
}));
router.use('/job-applications', makeCrud({
  model: 'jobApplication', entity: 'JobApplication', noCreate: true, schema: { update: v.jobAppUpdate },
  include: { job: { select: { id: true, slug: true, title: true } } },
  searchFields: ['fullName', 'email'], filters: { status: v.APP_STATUS, jobId: true },
}));
router.use('/distributor-applications', makeCrud({
  model: 'distributorApplication', entity: 'DistributorApplication', noCreate: true, schema: { update: v.distAppUpdate },
  searchFields: ['companyName', 'contactName', 'email'], filters: { status: v.APP_STATUS },
  beforeUpdate: (d, ex, req) => ({ ...d, reviewedById: req.user.id }),
}));

// ---------- public site settings (site.* keys) ----------
const URL_KEYS = ['site.facebook', 'site.linkedin', 'site.instagram', 'site.catalog_url'];
const siteSettingsBody = z.record(z.string().regex(/^site\.[a-z0-9_]{1,40}$/), z.string().max(500)).superRefine((o, ctx) => {
  for (const k of URL_KEYS) {
    if (o[k] && !/^https?:\/\//i.test(o[k])) ctx.addIssue({ code: 'custom', path: [k], message: `${k} must start with http:// or https://` });
  }
});
const readSite = async () => {
  const rows = await prisma.siteSetting.findMany({ where: { key: { startsWith: 'site.' } } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
};
router.get('/site-settings', authenticate, authorize('cms', 'VIEW'), asyncHandler(async (req, res) => {
  res.json({ data: await readSite() });
}));
router.put('/site-settings', authenticate, authorize('cms', 'EDIT'), validate({ body: siteSettingsBody }), asyncHandler(async (req, res) => {
  const before = await readSite();
  await prisma.$transaction(Object.entries(req.body).map(([key, value]) =>
    prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } })));
  await record(req, { action: 'UPDATE', entity: 'SiteSetting', entityId: 'site.*', before, after: req.body });
  res.json({ data: await readSite() });
}));

module.exports = router;