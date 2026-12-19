const L = (o) => (o && (o.en || o.am)) || '';
const yes = (v) => <span className={`badge ${v ? 'green' : ''}`}>{v ? 'Yes' : 'No'}</span>;
const thumb = (u) => (u ? <img src={u} alt="" style={{ width: 56, height: 40, objectFit: 'cover', borderRadius: 4 }} /> : <span className="muted">-</span>);
const date = (d) => (d ? new Date(d).toLocaleDateString() : '-');

const loc = (name, label, extra = {}) => ({ name, label, type: 'loc', ...extra });
const text = (name, label, extra = {}) => ({ name, label, type: 'text', half: true, ...extra });

export const RESOURCES = {
  banners: {
    title: 'Banners', subtitle: 'Hero slides on the home page. The first active banner (lowest order) shows first.', endpoint: '/cms/banners',
    columns: [{ label: 'Image', render: (r) => thumb(r.imageUrl) }, { label: 'Title', render: (r) => L(r.title) }, { label: 'Order', key: 'sortOrder' }, { label: 'Active', render: (r) => yes(r.isActive) }],
    fields: [
      loc('title', 'Title', { required: true }), loc('subtitle', 'Subtitle'),
      { name: 'imageUrl', label: 'Image (wide, at least 1600 px)', type: 'image', required: true },
      text('linkUrl', 'Button link', { hint: 'e.g. /products or https://...' }),
      { name: 'sortOrder', label: 'Order', type: 'number', half: true },
      { name: 'isActive', label: 'Active', type: 'checkbox', default: true, checkLabel: 'Show on the website' },
    ],
  },
  pages: {
    title: 'Pages', subtitle: 'About Us, Privacy Policy and Terms. Leave a blank line between paragraphs.', endpoint: '/cms/pages', searchable: true,
    columns: [{ label: 'Slug', key: 'slug' }, { label: 'Title', render: (r) => L(r.title) }, { label: 'Published', render: (r) => yes(r.isPublished) }],
    fields: [
      text('slug', 'Slug', { required: true, hint: 'about, privacy and terms are used by the site' }),
      loc('title', 'Title', { required: true }), loc('content', 'Content', { multiline: true, rows: 12, required: true }),
      { name: 'isPublished', label: 'Published', type: 'checkbox', default: true, checkLabel: 'Visible on the website' },
    ],
  },
  products: {
    title: 'Products', subtitle: 'The public catalog. Prices are never shown on the website.', endpoint: '/cms/products', searchable: true,
    columns: [
      { label: 'SKU', key: 'sku' }, { label: 'Name', render: (r) => L(r.name) }, { label: 'Category', render: (r) => L(r.category && r.category.name) },
      { label: 'Photos', render: (r) => r.images.length }, { label: 'Published', render: (r) => yes(r.isPublished) }, { label: 'Featured', render: (r) => yes(r.isFeatured) },
    ],
    fields: [
      loc('name', 'Name', { required: true }), text('sku', 'SKU (code)', { required: true }),
      { name: 'slug', label: 'Slug', type: 'slug', from: 'name', half: true, required: true },
      { name: 'categoryId', label: 'Category', type: 'select', half: true, required: true, optionsUrl: '/cms/categories', optionMap: (c) => ({ value: c.id, label: L(c.name) }) },
      text('unit', 'Unit', { default: 'pcs' }),
      { name: 'basePrice', label: 'Internal list price (ETB)', type: 'number', half: true, hint: 'Not shown publicly' },
      loc('description', 'Description', { multiline: true, rows: 5 }),
      { name: 'specs', label: 'Specifications', type: 'specs' },
      { name: 'images', label: 'Photos (first one is the main photo)', type: 'images' },
      { name: 'downloads', label: 'Downloads (brochures, data sheets)', type: 'links' },
      { name: 'isPublished', label: 'Published', type: 'checkbox', half: true, checkLabel: 'Visible on the website' },
      { name: 'isFeatured', label: 'Featured', type: 'checkbox', half: true, checkLabel: 'Show on the home page' },
    ],
  },
  categories: {
    title: 'Categories', subtitle: 'Product groups shown on the website.', endpoint: '/cms/categories', searchable: true,
    columns: [{ label: 'Image', render: (r) => thumb(r.imageUrl) }, { label: 'Name', render: (r) => L(r.name) }, { label: 'Slug', key: 'slug' }, { label: 'Order', key: 'sortOrder' }, { label: 'Active', render: (r) => yes(r.isActive) }],
    fields: [
      loc('name', 'Name', { required: true }), { name: 'slug', label: 'Slug', type: 'slug', from: 'name', half: true, required: true },
      { name: 'sortOrder', label: 'Order', type: 'number', half: true }, loc('description', 'Description', { multiline: true, rows: 3 }),
      { name: 'imageUrl', label: 'Image', type: 'image' },
      { name: 'isActive', label: 'Active', type: 'checkbox', default: true, checkLabel: 'Show on the website' },
    ],
  },
  news: {
    title: 'News', subtitle: 'Articles and announcements.', endpoint: '/cms/news', searchable: true,
    columns: [{ label: 'Cover', render: (r) => thumb(r.coverUrl) }, { label: 'Title', render: (r) => L(r.title) }, { label: 'Published', render: (r) => yes(r.isPublished) }, { label: 'Date', render: (r) => date(r.publishedAt) }],
    fields: [
      loc('title', 'Title', { required: true }), { name: 'slug', label: 'Slug', type: 'slug', from: 'title', required: true },
      loc('excerpt', 'Short summary', { multiline: true, rows: 2 }),
      loc('body', 'Article', { multiline: true, rows: 12, required: true, hint: 'Leave a blank line between paragraphs' }),
      { name: 'coverUrl', label: 'Cover image', type: 'image' },
      { name: 'isPublished', label: 'Published', type: 'checkbox', checkLabel: 'Visible on the website' },
    ],
  },
  gallery: {
    title: 'Gallery', subtitle: 'Projects and photos.', endpoint: '/cms/gallery',
    columns: [{ label: 'Image', render: (r) => thumb(r.imageUrl) }, { label: 'Title', render: (r) => L(r.title) }, { label: 'Category', key: 'category' }, { label: 'Order', key: 'sortOrder' }],
    fields: [
      { name: 'imageUrl', label: 'Image', type: 'image', required: true }, loc('title', 'Caption'),
      text('category', 'Category', { hint: 'e.g. Hotels, Homes' }), { name: 'sortOrder', label: 'Order', type: 'number', half: true },
    ],
  },
  faqs: {
    title: 'FAQ', subtitle: 'Frequently asked questions.', endpoint: '/cms/faqs',
    columns: [{ label: 'Question', render: (r) => L(r.question) }, { label: 'Order', key: 'sortOrder' }, { label: 'Active', render: (r) => yes(r.isActive) }],
    fields: [
      loc('question', 'Question', { required: true }), loc('answer', 'Answer', { multiline: true, rows: 4, required: true }),
      { name: 'sortOrder', label: 'Order', type: 'number', half: true },
      { name: 'isActive', label: 'Active', type: 'checkbox', default: true, half: true, checkLabel: 'Show on the website' },
    ],
  },
  jobs: {
    title: 'Job postings', subtitle: 'Open positions on the Careers page.', endpoint: '/cms/jobs', searchable: true,
    columns: [{ label: 'Title', render: (r) => L(r.title) }, { label: 'Department', key: 'department' }, { label: 'Deadline', render: (r) => date(r.deadline) }, { label: 'Open', render: (r) => yes(r.isOpen) }],
    fields: [
      loc('title', 'Job title', { required: true }), { name: 'slug', label: 'Slug', type: 'slug', from: 'title', required: true },
      text('department', 'Department'), text('location', 'Location'),
      { name: 'employmentType', label: 'Type', type: 'select', half: true, default: 'FULL_TIME', options: [{ value: 'FULL_TIME', label: 'Full time' }, { value: 'PART_TIME', label: 'Part time' }, { value: 'CONTRACT', label: 'Contract' }, { value: 'INTERNSHIP', label: 'Internship' }] },
      { name: 'deadline', label: 'Application deadline', type: 'date', half: true },
      loc('description', 'Description and requirements', { multiline: true, rows: 10, required: true }),
      { name: 'isOpen', label: 'Open', type: 'checkbox', default: true, checkLabel: 'Accepting applications' },
    ],
  },
};