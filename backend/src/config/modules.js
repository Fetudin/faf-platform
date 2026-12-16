// Single source of truth for permission modules. The seed and the API both use it.
const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'];

const MODULES = [
  { key: 'dashboard', label: 'Dashboard', group: 'Admin' },
  { key: 'users', label: 'Users', group: 'Admin' },
  { key: 'roles', label: 'Roles & Permissions', group: 'Admin' },
  { key: 'audit', label: 'Audit Log', group: 'Admin' },
  { key: 'settings', label: 'Company Settings', group: 'Admin' },
  { key: 'announcements', label: 'Announcements', group: 'Admin' },
  { key: 'notifications', label: 'Notifications', group: 'Admin' },
  { key: 'cms', label: 'Website CMS', group: 'Website' },
  { key: 'distributors', label: 'Distributor Management', group: 'Sales' },
  { key: 'requests', label: 'Distributor Requests', group: 'Sales' },
  { key: 'inventory', label: 'Inventory', group: 'Operations' },
  { key: 'production', label: 'Production', group: 'Operations' },
  { key: 'quality', label: 'Quality Control', group: 'Operations' },
  { key: 'procurement', label: 'Procurement', group: 'Operations' },
  { key: 'sales', label: 'Sales & Orders', group: 'Sales' },
  { key: 'logistics', label: 'Logistics', group: 'Operations' },
  { key: 'finance', label: 'Finance', group: 'Finance' },
  { key: 'hr', label: 'Human Resources', group: 'HR' },
  { key: 'maintenance', label: 'Maintenance', group: 'Operations' },
  { key: 'tasks', label: 'Tasks', group: 'Internal' },
  { key: 'documents', label: 'Document Library', group: 'Internal' },
  { key: 'tickets', label: 'Support Tickets', group: 'Internal' },
  { key: 'approvals', label: 'Approvals', group: 'Internal' },
  { key: 'reports', label: 'Reports', group: 'Reports' },
  { key: 'my_space', label: 'My Space', group: 'Employee' },
  { key: 'portal', label: 'Distributor Portal', group: 'Portal' },
];

const SUPER_ADMIN = 'Super Admin';
const DISTRIBUTOR_ROLE = 'Distributor';

module.exports = { ACTIONS, MODULES, MODULE_KEYS: MODULES.map((m) => m.key), SUPER_ADMIN, DISTRIBUTOR_ROLE };