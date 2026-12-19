const { z } = require('zod');
const env = require('../../config/env');
const { emailSchema, phoneSchema } = require('../../utils/schemas');

const str = (max, min = 0) => z.string().trim().min(min).max(max);
const slug = z.string().trim().toLowerCase().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers and dashes');
const httpUrl = z.string().trim().max(600).regex(/^https?:\/\//i, 'Must start with http:// or https://');
const urlOpt = z.string().trim().max(600).refine((v) => v === '' || /^https?:\/\//i.test(v), 'Must start with http:// or https://').transform((v) => v || null).nullable().optional();
const linkOpt = z.string().trim().max(300).refine((v) => v === '' || /^(https?:\/\/|\/)/i.test(v), 'Use a full http(s) link or a path starting with /').transform((v) => v || null).nullable().optional();
const strOpt = (max) => z.string().trim().max(max).transform((v) => v || null).nullable().optional();
const loc = (max) => z.object({ en: z.string().trim().min(1, 'English text is required').max(max), am: z.string().trim().max(max).default('') });
const locOpt = (max) => z.object({ en: z.string().trim().max(max).default(''), am: z.string().trim().max(max).default('') }).optional();
const sort = z.coerce.number().int().min(0).max(9999).default(0);
const bool = (d) => z.boolean().default(d);
const dateOpt = z.union([z.literal('').transform(() => null), z.null(), z.coerce.date()]).optional();
const mk = (shape) => ({ create: z.object(shape), update: z.object(shape).partial() });

exports.slugParam = z.object({ slug });

exports.pages = mk({ slug, title: loc(150), content: loc(50000), isPublished: bool(true) });
exports.banners = mk({ placement: z.enum(['HOME_HERO']).default('HOME_HERO'), title: loc(120), subtitle: locOpt(250), imageUrl: httpUrl, linkUrl: linkOpt, sortOrder: sort, isActive: bool(true) });
exports.news = mk({ slug, title: loc(200), excerpt: locOpt(400), body: loc(30000), coverUrl: urlOpt, isPublished: bool(false) });
exports.gallery = mk({ title: locOpt(150), imageUrl: httpUrl, category: strOpt(60), sortOrder: sort });
exports.faqs = mk({ question: loc(300), answer: loc(4000), sortOrder: sort, isActive: bool(true) });
exports.jobs = mk({
  slug, title: loc(150), description: loc(10000), department: strOpt(80), location: strOpt(80),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP']).default('FULL_TIME'),
  deadline: dateOpt, isOpen: bool(true),
});
exports.categories = mk({ slug, name: loc(80), description: locOpt(500), imageUrl: urlOpt, sortOrder: sort, isActive: bool(true) });
exports.products = mk({
  sku: z.string().trim().toUpperCase().min(2).max(40),
  slug, categoryId: z.string().uuid(), name: loc(150), description: locOpt(6000),
  specs: z.array(z.object({ label: str(80, 1), value: str(300, 1) })).max(40).default([]),
  unit: str(20).default('pcs'), basePrice: z.coerce.number().min(0).max(1000000000).default(0),
  isPublished: bool(false), isFeatured: bool(false),
  images: z.array(httpUrl).max(12).default([]),
  downloads: z.array(z.object({ label: str(100, 1), url: httpUrl })).max(10).default([]),
});

const APP_STATUS = ['NEW', 'REVIEWING', 'SHORTLISTED', 'APPROVED', 'REJECTED', 'HIRED'];
exports.APP_STATUS = APP_STATUS;
exports.contactUpdate = z.object({ isRead: z.boolean() });
exports.jobAppUpdate = z.object({ status: z.enum(APP_STATUS).optional(), notes: strOpt(2000) });
exports.distAppUpdate = z.object({ status: z.enum(APP_STATUS).optional(), decisionNote: strOpt(2000) });

// ---------- public forms ----------
const captcha = { website: z.string().max(200).optional(), captchaToken: z.string().max(4000).optional() };
const phoneOpt = z.union([z.literal('').transform(() => undefined), phoneSchema]).optional();
const cloudUrl = z.string().trim().max(600).refine((u) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && x.hostname === 'res.cloudinary.com' && x.pathname.startsWith(`/${env.CLOUDINARY_CLOUD_NAME}/`);
  } catch { return false; }
}, 'Invalid file link');

exports.contactForm = z.object({ name: str(100, 2), email: emailSchema, phone: phoneOpt, subject: strOpt(150), message: str(3000, 5), ...captcha });
exports.jobApplicationForm = z.object({ jobId: z.string().uuid(), fullName: str(120, 2), email: emailSchema, phone: phoneSchema, coverLetter: strOpt(4000), cvUrl: cloudUrl.optional(), ...captcha });
exports.distributorForm = z.object({ companyName: str(150, 2), contactName: str(100, 2), email: emailSchema, phone: phoneSchema, tin: strOpt(30), region: strOpt(80), message: strOpt(2000), ...captcha });