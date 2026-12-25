import { money, day, Status } from './ErpList';

const text = (name, label) => ({ name, label, type: 'text' });

// shown under /app/portal/<key>
export const PORTAL_LISTS = {
  invoices: {
    module: 'portal', title: 'My invoices', subtitle: 'Issued invoices and what is still unpaid.', endpoint: '/portal/invoices',
    columns: [
      { label: 'Invoice', render: (r) => r.number }, { label: 'Order', render: (r) => r.order || '-' }, { label: 'Issued', render: (r) => day(r.issueDate) }, { label: 'Due', render: (r) => day(r.dueDate) },
      { label: 'Total', render: (r) => money(r.total) }, { label: 'Paid', render: (r) => money(r.paid) }, { label: 'Outstanding', render: (r) => money(r.outstanding) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
  },
  payments: {
    module: 'portal', title: 'Payment history', subtitle: 'Payments FAF has received from you.', endpoint: '/portal/payments',
    columns: [{ label: 'Date', render: (r) => day(r.date) }, { label: 'Invoice', render: (r) => r.invoice }, { label: 'Amount', render: (r) => money(r.amount) }, { label: 'Method', render: (r) => r.method.replace('_', ' ') }, { label: 'Reference', render: (r) => r.reference || '-' }],
  },
  statement: {
    module: 'portal', title: 'Account statement', subtitle: 'Invoices and payments in date order, with the running balance.', endpoint: '/portal/statement', rows: (d) => d.rows.map((x, i) => ({ ...x, id: i })),
    columns: [{ label: 'Date', render: (r) => day(r.date) }, { label: 'Description', render: (r) => r.text }, { label: 'Debit', render: (r) => (r.debit ? money(r.debit) : '-') }, { label: 'Credit', render: (r) => (r.credit ? money(r.credit) : '-') }, { label: 'Balance', render: (r) => money(r.balance) }],
  },
  materials: {
    module: 'portal', title: 'Marketing materials', subtitle: 'Catalogs, price lists and brochures from FAF.', endpoint: '/portal/materials', rows: (d) => d.files,
    columns: [{ label: 'Title', render: (r) => <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> }, { label: 'Type', render: (r) => r.category || '-' }],
  },
  users: {
    module: 'portal', title: 'Team members', subtitle: 'People in your company who can use this portal.', endpoint: '/portal/users',
    create: { label: 'Add user', title: 'Add team member', endpoint: '/portal/users', fields: [text('fullName', 'Full name'), text('email', 'Email'), { name: 'password', label: 'Temporary password (8+, upper, lower, number)', type: 'password' }] },
    columns: [{ label: 'Name', render: (r) => r.fullName }, { label: 'Email', render: (r) => r.email }, { label: 'Last login', render: (r) => (r.lastLoginAt ? day(r.lastLoginAt) : 'Never') }, { label: 'Status', render: (r) => <span className={`badge ${r.isActive ? 'green' : 'red'}`}>{r.isActive ? 'Active' : 'Disabled'}</span> }],
    actions: [{ label: 'Enable / disable', path: (r) => `/portal/users/${r.id}/toggle-active`, perm: 'EDIT' }],
  },
};

// shown under /app/erp/<key>
export const ERP3 = {
  'distributors/applications': {
    module: 'distributors', title: 'Distributor applications', subtitle: 'From the website form. Approving creates the distributor, its login and a set-password email.', endpoint: '/onboarding/applications',
    columns: [
      { label: 'Company', render: (r) => <><strong>{r.companyName}</strong><br /><span className="muted">{r.contactName}</span></> }, { label: 'Contact', render: (r) => <>{r.email}<br />{r.phone}</> },
      { label: 'Region', render: (r) => r.region || '-' }, { label: 'Received', render: (r) => day(r.createdAt) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Approve', perm: 'APPROVE', when: (r) => !['APPROVED', 'REJECTED'].includes(r.status), title: 'Approve distributor', endpoint: (r) => `/onboarding/applications/${r.id}/approve`,
      fields: [{ name: 'tierId', label: 'Price tier (blank = Standard)', type: 'select', lookup: 'tiers' }, { name: 'creditLimit', label: 'Credit limit (ETB, 0 = no limit)', type: 'number', default: 0 }],
    }],
    actions: [{ label: 'Reject', path: (r) => `/onboarding/applications/${r.id}/reject`, perm: 'APPROVE', when: (r) => !['APPROVED', 'REJECTED'].includes(r.status), danger: true }],
  },
};