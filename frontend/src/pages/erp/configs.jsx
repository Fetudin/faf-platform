import api from '../../services/api';
import { money, day, nm, Status } from './ErpList';

const is = (...s) => (r) => s.includes(r.status);
const act = (label, base, perm, when, danger) => ({ label, path: (r) => `${base}/${r.id}/${label.toLowerCase()}`, perm, when, danger });
const METHODS = ['CASH', 'BANK_TRANSFER', 'CHEQUE', 'TELEBIRR', 'CHAPA'].map((m) => ({ value: m, label: m.replace('_', ' ') }));
const PF = [{ value: 'yes', label: 'Pass' }, { value: 'no', label: 'Fail' }];
const today = () => new Date().toISOString().slice(0, 10);

export const ERP = {
  'production/orders': {
    module: 'production', title: 'Production orders', subtitle: 'Release, start, record output (deducts materials automatically) and complete.', endpoint: '/production/orders',
    create: {
      label: 'New order', title: 'New production order', endpoint: '/production/orders',
      fields: [
        { name: 'productId', label: 'Finished product', type: 'select', lookup: 'products?kind=FINISHED_GOOD' },
        { name: 'warehouseId', label: 'Raw material warehouse', type: 'select', lookup: 'warehouses' },
        { name: 'plannedQty', label: 'Planned quantity', type: 'number' },
      ],
    },
    columns: [
      { label: 'Order', render: (r) => r.orderNo }, { label: 'Product', render: (r) => `${r.product.sku} ${nm(r.product.name)}` },
      { label: 'Planned', render: (r) => r.plannedQty }, { label: 'Produced', render: (r) => r.producedQty }, { label: 'Waste', render: (r) => r.wasteQty },
      { label: 'Materials', render: (r) => (r.requirements.some((x) => x.short) ? <span className="badge red">Short</span> : <span className="badge green">OK</span>) },
      { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Record output', perm: 'EDIT', when: is('IN_PROGRESS'), title: 'Record production output', endpoint: (r) => `/production/orders/${r.id}/output`,
      fields: [
        { name: 'qtyGood', label: 'Good units', type: 'number' }, { name: 'qtyWaste', label: 'Waste units', type: 'number', default: 0 },
        { name: 'note', label: 'Note', type: 'text' },
      ],
    }],
    actions: [
      act('Release', '/production/orders', 'EDIT', is('PLANNED')), act('Start', '/production/orders', 'EDIT', is('RELEASED')),
      act('Complete', '/production/orders', 'EDIT', is('IN_PROGRESS')), act('Cancel', '/production/orders', 'EDIT', is('PLANNED', 'RELEASED', 'IN_PROGRESS'), true),
    ],
  },
  'production/boms': {
    module: 'production', title: 'Bills of materials', subtitle: 'Recipe of raw materials for each finished product. A new version replaces the active one.', endpoint: '/production/boms',
    create: {
      label: 'New BOM', title: 'New bill of materials', endpoint: '/production/boms',
      fields: [
        { name: 'productId', label: 'Finished product', type: 'select', lookup: 'products?kind=FINISHED_GOOD' },
        { name: 'outputQty', label: 'Makes (units)', type: 'number', default: 1 },
        { name: 'items', label: 'Materials', type: 'lines', cols: [
          { name: 'materialId', label: 'Raw material', type: 'select', lookup: 'products?kind=RAW_MATERIAL' },
          { name: 'quantity', label: 'Quantity', type: 'number' }, { name: 'wastePct', label: 'Waste %', type: 'number', default: 0 },
        ] },
      ],
    },
    columns: [
      { label: 'Product', render: (r) => `${r.product.sku} ${nm(r.product.name)}` }, { label: 'Version', render: (r) => `v${r.version}` },
      { label: 'Materials', render: (r) => r.items.map((i) => `${i.material.sku} x${i.quantity}`).join(', ') }, { label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') },
    ],
  },
  'quality/batches': {
    module: 'quality', title: 'Batches and release', subtitle: 'New production batches wait in quarantine until Quality Control passes and releases them.', endpoint: '/quality/batches',
    columns: [
      { label: 'Batch', render: (r) => r.batchNo }, { label: 'Product', render: (r) => `${r.sku} ${nm(r.name)}` }, { label: 'On hand', render: (r) => r.onHand },
      { label: 'Last inspection', render: (r) => (r.lastResult ? <Status v={r.lastResult} /> : '-') }, { label: 'Certificate', render: (r) => r.certificate || '-' },
      { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Inspect', perm: 'CREATE', when: is('QUARANTINE'), title: 'Inspect batch', endpoint: () => '/quality/inspections',
      prepare: async (row) => {
        const list = (await api.get('/quality/templates')).data.data;
        const tpl = list.find((x) => x.stage === 'FINAL') || list[0];
        if (!tpl) throw new Error('Create an inspection checklist first');
        return {
          fields: [
            { name: 'templateId', type: 'hidden' }, { name: 'batchId', type: 'hidden' },
            { name: 'answers', label: tpl.name, type: 'lines', fixed: true, cols: [
              { name: 'itemId', type: 'hidden' }, { name: 'label', label: 'Check', type: 'ro' }, { name: 'pass', label: 'Result', type: 'select', options: PF, default: 'yes' },
            ] },
            { name: 'notes', label: 'Notes', type: 'text' },
          ],
          initial: { templateId: tpl.id, batchId: row.id, answers: tpl.items.map((i) => ({ itemId: i.id, label: i.label, pass: 'yes' })) },
        };
      },
      build: (v) => ({ ...v, answers: v.answers.map((a) => ({ itemId: a.itemId, pass: a.pass === 'yes' })) }),
    }],
    actions: [act('Release', '/quality/batches', 'APPROVE', is('QUARANTINE')), act('Reject', '/quality/batches', 'APPROVE', is('QUARANTINE'), true)],
  },
  'quality/inspections': {
    module: 'quality', title: 'Inspections', subtitle: 'Checklist results per batch. Start an inspection from Batches and release.', endpoint: '/quality/inspections',
    columns: [
      { label: 'Date', render: (r) => day(r.inspectedAt) }, { label: 'Checklist', render: (r) => r.template.name }, { label: 'Batch', render: (r) => (r.batch ? r.batch.batchNo : '-') },
      { label: 'Inspector', render: (r) => r.inspector }, { label: 'Defects', render: (r) => r.defects.length }, { label: 'Result', render: (r) => <Status v={r.result} /> },
    ],
  },
  'procurement/requests': {
    module: 'procurement', title: 'Purchase requests', subtitle: 'Create, submit, then a manager approves.', endpoint: '/procurement/requests',
    create: {
      label: 'New request', title: 'New purchase request', endpoint: '/procurement/requests',
      fields: [
        { name: 'reason', label: 'Reason', type: 'text' },
        { name: 'items', label: 'Items', type: 'lines', cols: [{ name: 'productId', label: 'Item', type: 'select', lookup: 'products' }, { name: 'quantity', label: 'Quantity', type: 'number' }] },
      ],
    },
    columns: [
      { label: 'Number', render: (r) => r.number }, { label: 'Requested by', render: (r) => r.requester }, { label: 'Items', render: (r) => r.items.map((i) => `${i.sku} x${i.quantity}`).join(', ') },
      { label: 'Date', render: (r) => day(r.createdAt) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [{
      label: 'Make order', perm: 'CREATE', when: (r) => r.status === 'APPROVED' && !r.orders.length, title: 'Create purchase order', endpoint: (r) => `/procurement/requests/${r.id}/create-order`,
      fields: [{ name: 'supplierId', label: 'Supplier', type: 'select', lookup: 'suppliers' }],
    }],
    actions: [
      act('Submit', '/procurement/requests', 'EDIT', is('DRAFT')), act('Approve', '/procurement/requests', 'APPROVE', is('PENDING')), act('Reject', '/procurement/requests', 'APPROVE', is('PENDING'), true),
    ],
  },
  'procurement/orders': {
    module: 'procurement', title: 'Purchase orders', subtitle: 'Approved orders can be received into stock and paid.', endpoint: '/procurement/orders',
    create: {
      label: 'New order', title: 'New purchase order', endpoint: '/procurement/orders',
      fields: [
        { name: 'supplierId', label: 'Supplier', type: 'select', lookup: 'suppliers' },
        { name: 'items', label: 'Items', type: 'lines', cols: [
          { name: 'productId', label: 'Item', type: 'select', lookup: 'products' }, { name: 'quantity', label: 'Quantity', type: 'number' }, { name: 'unitPrice', label: 'Unit price (ETB)', type: 'number' },
        ] },
      ],
    },
    columns: [
      { label: 'Number', render: (r) => r.number }, { label: 'Supplier', render: (r) => r.supplier.name }, { label: 'Total', render: (r) => money(r.total) },
      { label: 'Paid', render: (r) => money(r.paid) }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    forms: [
      {
        label: 'Receive', perm: 'CREATE', when: is('APPROVED'), title: 'Receive goods', endpoint: () => '/procurement/receipts',
        prepare: async (row) => ({
          fields: [
            { name: 'warehouseId', label: 'Into warehouse', type: 'select', lookup: 'warehouses' },
            { name: 'items', label: 'Quantities received', type: 'lines', fixed: true, cols: [
              { name: 'orderItemId', type: 'hidden' }, { name: 'label', label: 'Item', type: 'ro' }, { name: 'open', label: 'Still open', type: 'ro' },
              { name: 'quantity', label: 'Receive now', type: 'number' }, { name: 'batchNo', label: 'Batch no. (if tracked)', type: 'text' },
            ] },
          ],
          initial: { items: row.items.filter((i) => i.remaining > 0).map((i) => ({ orderItemId: i.id, label: `${i.sku} ${nm(i.name)}`, open: i.remaining, quantity: i.remaining, batchNo: '' })) },
        }),
        build: (v, row) => ({ orderId: row.id, warehouseId: v.warehouseId, items: v.items.filter((i) => i.quantity > 0) }),
      },
      {
        label: 'Pay', perm: 'CREATE', when: (r) => ['APPROVED', 'COMPLETED'].includes(r.status) && r.outstanding > 0, title: 'Pay supplier', endpoint: () => '/procurement/payments',
        fields: [
          { name: 'amount', label: 'Amount (ETB)', type: 'number' }, { name: 'method', label: 'Method', type: 'select', options: METHODS, default: 'BANK_TRANSFER' }, { name: 'reference', label: 'Reference', type: 'text' },
        ],
        initial: (r) => ({ amount: r.outstanding }),
        build: (v, row) => ({ ...v, orderId: row.id }),
      },
    ],
    actions: [
      act('Submit', '/procurement/orders', 'EDIT', is('DRAFT')), act('Approve', '/procurement/orders', 'APPROVE', is('PENDING')),
      act('Reject', '/procurement/orders', 'APPROVE', is('PENDING'), true), act('Cancel', '/procurement/orders', 'EDIT', is('DRAFT', 'PENDING', 'APPROVED'), true),
    ],
  },
  'procurement/receipts': {
    module: 'procurement', title: 'Goods received', subtitle: 'Stock received against purchase orders.', endpoint: '/procurement/receipts',
    columns: [
      { label: 'GRN', render: (r) => r.number }, { label: 'Order', render: (r) => r.order }, { label: 'Supplier', render: (r) => r.supplier },
      { label: 'Warehouse', render: (r) => r.warehouse }, { label: 'Date', render: (r) => day(r.receivedAt) }, { label: 'Items', render: (r) => r.items.map((i) => `${i.sku} x${i.quantity}`).join(', ') },
    ],
  },
  'finance/expenses': {
    module: 'finance', title: 'Expenses', subtitle: 'Approved expenses post to the ledger automatically.', endpoint: '/finance/expenses',
    create: {
      label: 'New expense', title: 'New expense', endpoint: '/finance/expenses',
      fields: [
        { name: 'category', label: 'Category (e.g. Rent, Fuel)', type: 'text' }, { name: 'amount', label: 'Amount (ETB)', type: 'number' },
        { name: 'date', label: 'Date', type: 'date', default: today() }, { name: 'departmentId', label: 'Department', type: 'select', lookup: 'departments' }, { name: 'description', label: 'Description', type: 'text' },
      ],
    },
    columns: [
      { label: 'Date', render: (r) => day(r.date) }, { label: 'Category', render: (r) => r.category }, { label: 'Amount', render: (r) => money(r.amount) },
      { label: 'By', render: (r) => r.createdBy }, { label: 'Status', render: (r) => <Status v={r.status} /> },
    ],
    actions: [act('Approve', '/finance/expenses', 'APPROVE', is('PENDING')), act('Reject', '/finance/expenses', 'APPROVE', is('PENDING'), true)],
  },
  'finance/receivables': {
    module: 'finance', title: 'Receivables', subtitle: 'Unpaid customer and distributor invoices.', endpoint: '/finance/receivables', rows: (d) => d.rows,
    columns: [
      { label: 'Invoice', render: (r) => r.number }, { label: 'Customer', render: (r) => r.party }, { label: 'Due', render: (r) => day(r.dueDate) },
      { label: 'Outstanding', render: (r) => money(r.outstanding) }, { label: 'Days late', render: (r) => r.daysLate },
    ],
  },
  'finance/payables': {
    module: 'finance', title: 'Payables', subtitle: 'Unpaid supplier balances for goods received.', endpoint: '/finance/payables', rows: (d) => d.rows,
    columns: [
      { label: 'Order', render: (r) => r.number }, { label: 'Supplier', render: (r) => r.supplier }, { label: 'Received', render: (r) => money(r.received) },
      { label: 'Paid', render: (r) => money(r.paid) }, { label: 'Outstanding', render: (r) => money(r.outstanding) },
    ],
  },
  'finance/journal': {
    module: 'finance', title: 'Ledger journal', subtitle: 'Every posting made by the system.', endpoint: '/finance/journal',
    columns: [
      { label: 'Date', render: (r) => day(r.date) }, { label: 'Description', render: (r) => r.description },
      { label: 'Debit / Credit', render: (r) => r.lines.map((l) => `${l.code} ${l.debit ? `Dr ${l.debit}` : `Cr ${l.credit}`}`).join('  |  ') },
    ],
  },
};