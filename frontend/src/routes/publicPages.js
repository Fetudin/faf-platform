// One import per public page, shared by the router (lazy) and by hover prefetching.
import { load } from '../services/useApi';

export const pages = {
  content: () => import('../pages/public/ContentPage'),
  products: () => import('../pages/public/Products'),
  product: () => import('../pages/public/ProductDetail'),
  projects: () => import('../pages/public/Projects'),
  news: () => import('../pages/public/News'),
  newsDetail: () => import('../pages/public/NewsDetail'),
  careers: () => import('../pages/public/Careers'),
  job: () => import('../pages/public/JobDetail'),
  become: () => import('../pages/public/BecomeDistributor'),
  distributors: () => import('../pages/public/Distributors'),
  contact: () => import('../pages/public/Contact'),
  faq: () => import('../pages/public/Faq'),
};

// Start downloading a page (code and data) before the click. Errors are left for the page to show.
export function prefetch(href) {
  const u = new URL(href, window.location.origin);
  if (u.origin !== window.location.origin) return;
  const [, a = '', b] = u.pathname.split('/');
  const get = (page, ...req) => { pages[page]().catch(() => {}); req.forEach(([url, params]) => load(url, params).catch(() => {})); };
  if (a === 'about' || a === 'privacy' || a === 'terms') get('content', [`/public/pages/${a}`]);
  else if (a === 'products' && b) get('product', [`/public/products/${b}`]);
  else if (a === 'products') get('products', ['/public/categories'], ['/public/products', { category: u.searchParams.get('category') || undefined, page: 1, limit: 12 }]);
  else if (a === 'projects') get('projects', ['/public/gallery']);
  else if (a === 'news' && b) get('newsDetail', [`/public/news/${b}`]);
  else if (a === 'news') get('news', ['/public/news', { page: 1, limit: 9 }]);
  else if (a === 'careers' && b) get('job', [`/public/jobs/${b}`]);
  else if (a === 'careers') get('careers', ['/public/jobs']);
  else if (a === 'distributors') get('distributors', ['/public/distributors/locations']);
  else if (a === 'become-a-distributor') get('become');
  else if (a === 'contact') get('contact');
  else if (a === 'faq') get('faq', ['/public/faqs']);
}
