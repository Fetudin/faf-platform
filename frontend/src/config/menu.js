import {
  FiHome, FiTruck, FiShoppingCart, FiLayers, FiPackage, FiActivity, FiUser, FiUsers, FiShield, FiClipboard, FiSettings, FiImage, FiFileText, FiBox, FiGrid,
  FiRss, FiCamera, FiHelpCircle, FiBriefcase, FiInbox, FiUserPlus, FiMail, FiGlobe, FiCheckSquare, FiDollarSign, FiList, FiShoppingBag,
} from 'react-icons/fi';

// perm = "module:ACTION". Items without perm are visible to every logged-in user.
export const MENU = [
  { to: '/app', label: 'Home', icon: FiHome, end: true },
  { to: '/app/overview', label: 'Control Center', icon: FiActivity, perm: 'reports:VIEW' },
  { to: '/app/profile', label: 'My Profile', icon: FiUser },
  { section: 'Website' },
  { to: '/app/cms/banners', label: 'Banners', icon: FiImage, perm: 'cms:VIEW' },
  { to: '/app/cms/pages', label: 'Pages', icon: FiFileText, perm: 'cms:VIEW' },
  { to: '/app/cms/products', label: 'Products', icon: FiBox, perm: 'cms:VIEW' },
  { to: '/app/cms/categories', label: 'Categories', icon: FiGrid, perm: 'cms:VIEW' },
  { to: '/app/cms/news', label: 'News', icon: FiRss, perm: 'cms:VIEW' },
  { to: '/app/cms/gallery', label: 'Gallery', icon: FiCamera, perm: 'cms:VIEW' },
  { to: '/app/cms/faqs', label: 'FAQ', icon: FiHelpCircle, perm: 'cms:VIEW' },
  { to: '/app/cms/jobs', label: 'Job postings', icon: FiBriefcase, perm: 'cms:VIEW' },
  { to: '/app/cms/job-applications', label: 'Job applications', icon: FiInbox, perm: 'cms:VIEW' },
  { to: '/app/cms/distributor-applications', label: 'Distributor requests', icon: FiUserPlus, perm: 'cms:VIEW' },
  { to: '/app/cms/contact-messages', label: 'Contact messages', icon: FiMail, perm: 'cms:VIEW' },
  { to: '/app/cms/site-settings', label: 'Site settings', icon: FiGlobe, perm: 'cms:VIEW' },
  { section: 'Operations' },
  { to: '/app/inventory', label: 'Inventory', icon: FiPackage, perm: 'inventory:VIEW' },
  { to: '/app/warehouse-3d', label: 'Warehouse 3D', icon: FiLayers, perm: 'inventory:VIEW' },
  { to: '/app/erp/production/orders', label: 'Production orders', icon: FiList, perm: 'production:VIEW' },
  { to: '/app/erp/production/boms', label: 'Bills of materials', icon: FiLayers, perm: 'production:VIEW' },
  { to: '/app/erp/quality/batches', label: 'Batches & release', icon: FiCheckSquare, perm: 'quality:VIEW' },
  { to: '/app/erp/quality/inspections', label: 'Inspections', icon: FiClipboard, perm: 'quality:VIEW' },
  { to: '/app/erp/procurement/requests', label: 'Purchase requests', icon: FiShoppingBag, perm: 'procurement:VIEW' },
  { to: '/app/erp/procurement/orders', label: 'Purchase orders', icon: FiShoppingBag, perm: 'procurement:VIEW' },
  { to: '/app/erp/procurement/receipts', label: 'Goods received', icon: FiTruck, perm: 'procurement:VIEW' },
  { section: 'Sales' },
  { to: '/app/sales', label: 'Orders & Invoices', icon: FiShoppingCart, perm: 'sales:VIEW' },
  { to: '/app/distributors', label: 'Distributors', icon: FiTruck, perm: 'distributors:VIEW' },
  { section: 'Finance' },
  { to: '/app/erp/finance/expenses', label: 'Expenses', icon: FiDollarSign, perm: 'finance:VIEW' },
  { to: '/app/erp/finance/receivables', label: 'Receivables', icon: FiDollarSign, perm: 'finance:VIEW' },
  { to: '/app/erp/finance/payables', label: 'Payables', icon: FiDollarSign, perm: 'finance:VIEW' },
  { to: '/app/erp/finance/journal', label: 'Ledger journal', icon: FiFileText, perm: 'finance:VIEW' },
  { section: 'Administration' },
  { to: '/app/admin/users', label: 'Users', icon: FiUsers, perm: 'users:VIEW' },
  { to: '/app/admin/roles', label: 'Roles & Permissions', icon: FiShield, perm: 'roles:VIEW' },
  { to: '/app/admin/audit', label: 'Audit Log', icon: FiClipboard, perm: 'audit:VIEW' },
  { to: '/app/admin/settings', label: 'Company Settings', icon: FiSettings, perm: 'settings:VIEW' },
];

export function visibleMenu(has) {
  const items = MENU.filter((i) => i.section || !i.perm || has(...i.perm.split(':')));
  return items.filter((it, idx) => !it.section || (items[idx + 1] && !items[idx + 1].section));
}