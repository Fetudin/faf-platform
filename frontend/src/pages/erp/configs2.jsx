import { money, day, nm, Status } from './ErpList';

const is = (...s) => (r) => s.includes(r.status);
const act = (label, base, perm, when, danger) => ({ label, path: (r) => `${base}/${r.id}/${label.toLowerCase()}`, perm, when, danger });
const opts = (...v) => v.map((x) => ({ value: x, label: x.replace('_', ' ') }));
const today = () => new Date().toISOString().slice(0, 10);
const tm = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-');
const text = (name, label, extra = {}) => ({ name, label, type: 'text', ...extra });

export const ERP2 = {
  // ---------------- HR ----------------
  'hr/employees': {
    module: 'hr', title: 'Employees', subtitle: 'Staff records. Create the user account first (Users), then add the employee here.', endpoint: '/hr/employees',
    create: {
      label: 'New employee', title: 'New employee', endpoint: '/hr/employees',
      fields: [
        { name: 'userId', label: 'User account', type: 'select', lookup: 'candidates' },
        { name: 'departmentId', label: 'Department', type: 'select', lookup: 'departments' },
        { name: 'shiftId', label: 'Shift', type: 'select', lookup: 'shifts' },
        text('jobTitle', 'Job title'), { name: 'hireDate', label: 'Hire date', type: 'date', default: today() },
        { name: 'baseSalary', label: 'Basic monthly salary (ETB)', type: 'number' }, text('tin', 'TIN'), text('phone', 'Phone'),
      ],
    },
    columns: [
      { label: 'No.', render: (r) => r.employeeNo }, { label: 'Name', render: (r) => r.user.fullName }, { label: 'Department', render: (r) => r.department.name },
      { label: 'Job', render: (r) => r.jobTitle }, { label: 'Salary', render: (r) => money(r.baseSalary) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Edit', perm: 'EDIT', method: 'patch', title: 'Edit employee', endpoint: (r) => `/hr/employees/${r.id}`,
      fields: [
        { name: 'departmentId', label: 'Department', type: 'select', lookup: 'departments' }, { name: 'shiftId', label: 'Shift', type: 'select', lookup: 'shifts' },
        text('jobTitle', 'Job title'), { name: 'baseSalary', label: 'Basic monthly salary (ETB)', type: 'number' },
        { name: 'status', label: 'Status', type: 'select', options: opts('ACTIVE', 'ON_LEAVE', 'TERMINATED') }, text('phone', 'Phone'),
      ],
      initial: (r) => ({ departmentId: r.department.id, shiftId: r.shift ? r.shift.id : '', jobTitle: r.jobTitle, baseSalary: r.baseSalary, status: r.status, phone: r.phone || '' }),
    }],
  },
  'hr/attendance': {
    module: 'hr', title: 'Attendance', subtitle: 'Staff check in from My Space. Add or correct a record manually here.', endpoint: '/hr/attendance',
    create: {
      label: 'Manual entry', title: 'Manual attendance entry', endpoint: '/hr/attendance/manual',
      fields: [
        { name: 'employeeId', label: 'Employee', type: 'select', lookup: 'employees' }, { name: 'date', label: 'Date', type: 'date', default: today() },
        { name: 'status', label: 'Status', type: 'select', options: opts('PRESENT', 'LATE', 'ABSENT', 'LEAVE'), default: 'PRESENT' },
      ],
    },
    columns: [
      { label: 'Date', render: (r) => day(r.date) }, { label: 'Employee', render: (r) => `${r.employeeNo} ${r.name}` },
      { label: 'In', render: (r) => tm(r.checkIn) }, { label: 'Out', render: (r) => tm(r.checkOut) },
      { label: 'Status', render: (r) => <span className={`badge ${r.status === 'PRESENT' ? 'green' : r.status === 'ABSENT' ? 'red' : 'blue'}`}>{r.status}</span> },
    ],
  },
  'hr/leaves': {
    module: 'hr', title: 'Leave requests', subtitle: 'Approve or reject staff leave. You cannot approve your own.', endpoint: '/hr/leave-requests',
    columns: [
      { label: 'Employee', render: (r) => `${r.employeeNo} ${r.name}` }, { label: 'Type', render: (r) => r.type }, { label: 'From', render: (r) => day(r.startDate) },
      { label: 'To', render: (r) => day(r.endDate) }, { label: 'Days', render: (r) => r.days }, { label: 'Reason', render: (r) => r.reason || '-' }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    actions: [act('Approve', '/hr/leave-requests', 'APPROVE', is('PENDING')), act('Reject', '/hr/leave-requests', 'APPROVE', is('PENDING'), true)],
  },
  'hr/payroll': {
    module: 'hr', title: 'Payroll', subtitle: 'Generate a month (draft), check the totals, then approve. Approving posts to the ledger and releases payslips to staff.', endpoint: '/hr/payroll-runs',
    create: { label: 'Generate month', title: 'Generate payroll', endpoint: '/hr/payroll-runs/generate', fields: [text('period', 'Month (YYYY-MM)', { default: today().slice(0, 7) })] },
    columns: [
      { label: 'Month', render: (r) => r.period }, { label: 'Employees', render: (r) => r.employees }, { label: 'Gross', render: (r) => money(r.gross) },
      { label: 'Income tax', render: (r) => money(r.tax) }, { label: 'Pension (both)', render: (r) => money(r.pension) }, { label: 'Net pay', render: (r) => money(r.net) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    actions: [act('Approve', '/hr/payroll-runs', 'APPROVE', is('DRAFT'))],
  },
  'hr/shifts': {
    module: 'hr', title: 'Shifts', subtitle: 'Late check-in is counted after 15 minutes past the start time.', endpoint: '/hr/shifts',
    create: { label: 'New shift', title: 'New shift', endpoint: '/hr/shifts', fields: [text('name', 'Name'), text('startTime', 'Start (HH:MM)', { default: '08:00' }), text('endTime', 'End (HH:MM)', { default: '17:00' })] },
    columns: [{ label: 'Name', render: (r) => r.name }, { label: 'Start', render: (r) => r.startTime }, { label: 'End', render: (r) => r.endTime }],
  },
  'hr/leave-types': {
    module: 'hr', title: 'Leave types', subtitle: 'Days allowed per year for each type.', endpoint: '/hr/leave-types',
    create: { label: 'New type', title: 'New leave type', endpoint: '/hr/leave-types', fields: [text('name', 'Name'), { name: 'daysPerYear', label: 'Days per year', type: 'number', default: 10 }] },
    columns: [{ label: 'Name', render: (r) => r.name }, { label: 'Days per year', render: (r) => r.daysPerYear }],
  },

  // ---------------- Maintenance ----------------
  'maintenance/machines': {
    module: 'maintenance', title: 'Machines', subtitle: 'Machine register. Reporting a breakdown marks the machine DOWN.', endpoint: '/maintenance/machines',
    create: { label: 'New machine', title: 'New machine', endpoint: '/maintenance/machines', fields: [text('code', 'Code'), text('name', 'Name'), text('location', 'Location'), text('serialNo', 'Serial no.')] },
    columns: [
      { label: 'Code', render: (r) => r.code }, { label: 'Name', render: (r) => r.name }, { label: 'Location', render: (r) => r.location || '-' },
      { label: 'Status', render: (r) => <span className={`badge ${r.status === 'RUNNING' ? 'green' : r.status === 'DOWN' ? 'red' : 'blue'}`}>{r.status}</span> },
    ],
    forms: [{
      label: 'Edit', perm: 'EDIT', method: 'patch', title: 'Edit machine', endpoint: (r) => `/maintenance/machines/${r.id}`,
      fields: [text('name', 'Name'), text('location', 'Location'), { name: 'status', label: 'Status', type: 'select', options: opts('RUNNING', 'DOWN', 'MAINTENANCE', 'RETIRED') }],
      initial: (r) => ({ name: r.name, location: r.location || '', status: r.status }),
    }],
  },
  'maintenance/schedules': {
    module: 'maintenance', title: 'Maintenance schedule', subtitle: 'Planned maintenance. Press Done to roll the next due date forward.', endpoint: '/maintenance/schedules',
    create: {
      label: 'New schedule', title: 'New maintenance schedule', endpoint: '/maintenance/schedules',
      fields: [
        { name: 'machineId', label: 'Machine', type: 'select', lookup: 'machines' }, text('title', 'Task (e.g. Oil change)'),
        { name: 'frequencyDays', label: 'Repeat every (days)', type: 'number', default: 30 }, { name: 'nextDueDate', label: 'Next due', type: 'date', default: today() },
      ],
    },
    columns: [
      { label: 'Machine', render: (r) => r.machine.code }, { label: 'Task', render: (r) => r.title }, { label: 'Every', render: (r) => `${r.frequencyDays} days` },
      { label: 'Next due', render: (r) => (new Date(r.nextDueDate) < new Date() ? <span className="badge red">{day(r.nextDueDate)}</span> : day(r.nextDueDate)) },
    ],
    actions: [act('Done', '/maintenance/schedules', 'EDIT')],
  },
  'maintenance/repairs': {
    module: 'maintenance', title: 'Repair requests', subtitle: 'Report a breakdown, start work, then complete it with spare parts used.', endpoint: '/maintenance/repairs',
    create: {
      label: 'Report breakdown', title: 'Report a breakdown', endpoint: '/maintenance/repairs',
      fields: [
        { name: 'machineId', label: 'Machine', type: 'select', lookup: 'machines' }, text('description', 'What is wrong?'),
        { name: 'priority', label: 'Priority', type: 'select', options: opts('LOW', 'MEDIUM', 'HIGH', 'URGENT'), default: 'MEDIUM' },
      ],
    },
    columns: [
      { label: 'Number', render: (r) => r.number }, { label: 'Machine', render: (r) => r.machine.code }, { label: 'Problem', render: (r) => r.description },
      { label: 'Priority', render: (r) => r.priority }, { label: 'Cost', render: (r) => (r.cost === null ? '-' : money(r.cost)) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Complete', perm: 'EDIT', when: is('OPEN', 'IN_PROGRESS'), title: 'Complete repair', endpoint: (r) => `/maintenance/repairs/${r.id}/complete`,
      fields: [
        { name: 'cost', label: 'Repair cost (ETB)', type: 'number' }, { name: 'warehouseId', label: 'Spare parts from warehouse', type: 'select', lookup: 'warehouses' },
        { name: 'parts', label: 'Spare parts used', type: 'lines', cols: [{ name: 'productId', label: 'Part', type: 'select', lookup: 'products?kind=SPARE_PART' }, { name: 'quantity', label: 'Qty', type: 'number' }] },
      ],
    }],
    actions: [act('Start', '/maintenance/repairs', 'EDIT', is('OPEN'))],
  },
  'maintenance/downtimes': {
    module: 'maintenance', title: 'Machine downtime', subtitle: 'Created automatically when a breakdown is reported and closed when the repair is completed.', endpoint: '/maintenance/downtimes',
    columns: [
      { label: 'Machine', render: (r) => r.machine.code }, { label: 'From', render: (r) => day(r.startedAt) }, { label: 'To', render: (r) => (r.endedAt ? day(r.endedAt) : <span className="badge red">Still down</span>) },
      { label: 'Hours', render: (r) => (r.hours === null ? '-' : r.hours) }, { label: 'Reason', render: (r) => r.reason },
    ],
  },

  // ---------------- Logistics ----------------
  'logistics/deliveries': {
    module: 'logistics', title: 'Deliveries', subtitle: 'Schedule a delivery for a ready or shipped order, track it, and confirm with a recipient name.', endpoint: '/logistics/deliveries',
    create: {
      label: 'Schedule delivery', title: 'Schedule delivery', endpoint: '/logistics/deliveries',
      fields: [
        { name: 'orderId', label: 'Order', type: 'select', lookup: 'delivery-orders' }, { name: 'vehicleId', label: 'Vehicle', type: 'select', lookup: 'vehicles' },
        { name: 'driverId', label: 'Driver', type: 'select', lookup: 'drivers' }, { name: 'scheduledAt', label: 'Date', type: 'date', default: today() }, text('address', 'Address (blank = customer address)'),
      ],
    },
    columns: [
      { label: 'Number', render: (r) => r.number }, { label: 'Order', render: (r) => r.order }, { label: 'To', render: (r) => r.party }, { label: 'Vehicle', render: (r) => r.vehicle || '-' },
      { label: 'Driver', render: (r) => r.driver || '-' }, { label: 'Date', render: (r) => day(r.scheduledAt) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Update', perm: 'EDIT', when: (r) => r.status !== 'DELIVERED', title: 'Update delivery status', endpoint: (r) => `/logistics/deliveries/${r.id}/status`,
      fields: [
        { name: 'status', label: 'New status', type: 'select', options: opts('SCHEDULED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'FAILED') },
        text('recipientName', 'Recipient name (required for DELIVERED)'), text('note', 'Note'),
      ],
    }],
  },
  'logistics/vehicles': {
    module: 'logistics', title: 'Vehicles', subtitle: 'Delivery fleet.', endpoint: '/logistics/vehicles',
    create: { label: 'New vehicle', title: 'New vehicle', endpoint: '/logistics/vehicles', fields: [text('plateNo', 'Plate number'), text('type', 'Type (e.g. Truck)'), { name: 'capacityKg', label: 'Capacity (kg)', type: 'number' }] },
    columns: [{ label: 'Plate', render: (r) => r.plateNo }, { label: 'Type', render: (r) => r.type }, { label: 'Capacity', render: (r) => (r.capacityKg ? `${r.capacityKg} kg` : '-') }],
  },
  'logistics/drivers': {
    module: 'logistics', title: 'Drivers', subtitle: 'Delivery drivers.', endpoint: '/logistics/drivers',
    create: { label: 'New driver', title: 'New driver', endpoint: '/logistics/drivers', fields: [text('name', 'Name'), text('phone', 'Phone (+251...)'), text('licenseNo', 'License no.')] },
    columns: [{ label: 'Name', render: (r) => r.name }, { label: 'Phone', render: (r) => r.phone }, { label: 'License', render: (r) => r.licenseNo || '-' }],
  },

  // ---------------- Internal tools ----------------
  'internal/tasks': {
    module: 'tasks', title: 'Tasks', subtitle: 'Tasks you created or that were assigned to you. Assignees update status in My Space.', endpoint: '/internal/tasks',
    create: {
      label: 'Assign task', title: 'Assign a task', endpoint: '/internal/tasks',
      fields: [
        text('title', 'Task'), text('description', 'Details'), { name: 'assigneeId', label: 'Assign to', type: 'select', lookup: 'people' },
        { name: 'priority', label: 'Priority', type: 'select', options: opts('LOW', 'MEDIUM', 'HIGH', 'URGENT'), default: 'MEDIUM' }, { name: 'dueDate', label: 'Due date', type: 'date' },
      ],
    },
    columns: [
      { label: 'Task', render: (r) => r.title }, { label: 'Assigned to', render: (r) => r.assignee }, { label: 'From', render: (r) => r.creator },
      { label: 'Priority', render: (r) => r.priority }, { label: 'Due', render: (r) => day(r.dueDate) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
  },
  'internal/messages': {
    module: 'my_space', title: 'Messages', subtitle: 'Your inbox.', endpoint: '/internal/messages',
    create: { label: 'New message', title: 'New message', endpoint: '/internal/messages', fields: [{ name: 'recipientId', label: 'To', type: 'select', lookup: 'people' }, text('body', 'Message')] },
    columns: [{ label: 'From', render: (r) => r.from }, { label: 'Message', render: (r) => r.body }, { label: 'Date', render: (r) => day(r.createdAt) }],
  },
  'internal/tickets': {
    module: 'tickets', title: 'Support tickets', subtitle: 'Ask IT or another department for help. Managers see all tickets, others see their own.', endpoint: '/internal/tickets',
    create: { label: 'New ticket', title: 'New support ticket', endpoint: '/internal/tickets', fields: [text('subject', 'Subject'), text('body', 'Describe the problem')] },
    columns: [
      { label: 'Number', render: (r) => r.number }, { label: 'Subject', render: (r) => r.subject }, { label: 'From', render: (r) => r.by },
      { label: 'Handled by', render: (r) => r.assignedTo || '-' }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [
      { label: 'Reply', perm: 'CREATE', when: (r) => r.status !== 'CLOSED', title: 'Reply', endpoint: (r) => `/internal/tickets/${r.id}/messages`, fields: [text('body', 'Message')] },
      { label: 'Status', perm: 'EDIT', title: 'Change status', endpoint: (r) => `/internal/tickets/${r.id}/status`, fields: [{ name: 'status', label: 'Status', type: 'select', options: opts('OPEN', 'IN_REVIEW', 'CLOSED') }] },
    ],
  },
  'internal/announcements': {
    module: 'announcements', title: 'Announcements', subtitle: 'Sent to every staff member as a notification.', endpoint: '/internal/announcements', rows: (d) => d,
    create: { label: 'New announcement', title: 'New announcement', endpoint: '/internal/announcements', fields: [text('title', 'Title'), text('body', 'Text')] },
    columns: [{ label: 'Date', render: (r) => day(r.publishedAt) }, { label: 'Title', render: (r) => r.title }, { label: 'Text', render: (r) => r.body }],
  },
  'internal/documents': {
    module: 'documents', title: 'Document library', subtitle: 'Company documents. Upload the file in Site settings or any image field first, then paste its link here.', endpoint: '/internal/documents',
    create: {
      label: 'Add document', title: 'Add document', endpoint: '/internal/documents',
      fields: [
        text('title', 'Title'), text('category', 'Category'), text('url', 'File link (https://...)'),
        { name: 'scope', label: 'Visible to', type: 'select', options: [{ value: 'all', label: 'Everyone' }, { value: 'dept', label: 'One department' }], default: 'all' },
        { name: 'departmentId', label: 'Department (if one department)', type: 'select', lookup: 'departments' },
      ],
      build: ({ scope, ...rest }) => ({ ...rest, isCompanyWide: scope !== 'dept' }),
    },
    columns: [
      { label: 'Title', render: (r) => (/^https?:/i.test(r.url) ? <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : r.title) },
      { label: 'Category', render: (r) => r.category || '-' }, { label: 'Scope', render: (r) => (r.isCompanyWide ? 'Everyone' : 'Department') }, { label: 'Added', render: (r) => day(r.createdAt) },
    ],
  },
};