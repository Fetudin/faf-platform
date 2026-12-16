require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { MODULES, ACTIONS, SUPER_ADMIN, DISTRIBUTOR_ROLE } = require('../src/config/modules');

const prisma = new PrismaClient();
const ALL = ACTIONS;

// ---------- role -> permission matrix ----------
const COMMON_MANAGER = {
  dashboard: ['VIEW'], reports: ['VIEW', 'EXPORT'], my_space: ['VIEW', 'CREATE', 'EDIT'],
  tasks: ALL, documents: ['VIEW', 'CREATE', 'EDIT'], tickets: ['VIEW', 'CREATE', 'EDIT'],
  approvals: ['VIEW', 'APPROVE'], notifications: ['VIEW'], announcements: ['VIEW'],
};
const mgr = (own, extra = {}) => ({ ...COMMON_MANAGER, ...extra, ...own });

const BUSINESS = ['inventory', 'production', 'quality', 'procurement', 'sales', 'logistics', 'finance', 'hr', 'maintenance', 'requests', 'distributors', 'cms'];
const GM = { ...COMMON_MANAGER, announcements: ['VIEW', 'CREATE'], tickets: ['VIEW'], documents: ['VIEW'] };
for (const m of BUSINESS) GM[m] = ['VIEW', 'APPROVE', 'EXPORT'];

const ROLES = [
  { name: SUPER_ADMIN, description: 'Full access to everything, including users, roles, settings and audit logs', grants: 'ALL' },
  { name: 'General Manager', description: 'Read all dashboards and reports, approve requests', grants: GM },
  { name: 'Stock Manager', description: 'Inventory department manager', grants: mgr({ inventory: ALL }, { production: ['VIEW'], procurement: ['VIEW'] }) },
  { name: 'Production Manager', description: 'Production department manager', grants: mgr({ production: ALL }, { inventory: ['VIEW'], quality: ['VIEW'] }) },
  { name: 'Procurement Manager', description: 'Procurement department manager', grants: mgr({ procurement: ALL }, { inventory: ['VIEW'], finance: ['VIEW'] }) },
  { name: 'Sales Manager', description: 'Sales department manager', grants: mgr({ sales: ALL, distributors: ALL, requests: ALL }, { inventory: ['VIEW'], logistics: ['VIEW'] }) },
  { name: 'Finance Manager', description: 'Finance department manager', grants: mgr({ finance: ALL }, { sales: ['VIEW', 'EXPORT'], procurement: ['VIEW', 'EXPORT'], hr: ['VIEW'] }) },
  { name: 'HR Manager', description: 'Human resources manager', grants: mgr({ hr: ALL }, { announcements: ['VIEW', 'CREATE', 'EDIT'] }) },
  { name: 'Quality Control Manager', description: 'Quality control manager', grants: mgr({ quality: ALL }, { production: ['VIEW'], inventory: ['VIEW'] }) },
  { name: 'Logistics Manager', description: 'Logistics manager', grants: mgr({ logistics: ALL }, { sales: ['VIEW'], inventory: ['VIEW'] }) },
  { name: 'Maintenance Manager', description: 'Maintenance manager', grants: mgr({ maintenance: ALL }, { production: ['VIEW'], inventory: ['VIEW'] }) },
  {
    name: 'Staff', description: 'Worker or employee: own tasks, profile, attendance, leave and payslips',
    grants: { my_space: ['VIEW', 'CREATE', 'EDIT'], tasks: ['VIEW', 'EDIT'], documents: ['VIEW'], tickets: ['VIEW', 'CREATE'], notifications: ['VIEW'], announcements: ['VIEW'] },
  },
  { name: DISTRIBUTOR_ROLE, description: 'External distributor: sees only its own data', grants: { portal: ['VIEW', 'CREATE', 'EDIT'] } },
];

const DEPARTMENTS = [
  ['MGT', 'Management'], ['STK', 'Stock'], ['PRD', 'Production'], ['PRC', 'Procurement'], ['SAL', 'Sales'],
  ['FIN', 'Finance'], ['HR', 'Human Resources'], ['QC', 'Quality Control'], ['LOG', 'Logistics'], ['MNT', 'Maintenance'],
];

// email, name, role, dept, job title, salary
const DEMO = [
  ['gm@faf.local', 'General Manager Demo', 'General Manager', 'MGT', 'General Manager', 80000],
  ['stock@faf.local', 'Stock Manager Demo', 'Stock Manager', 'STK', 'Stock Manager', 45000],
  ['production@faf.local', 'Production Manager Demo', 'Production Manager', 'PRD', 'Production Manager', 50000],
  ['procurement@faf.local', 'Procurement Manager Demo', 'Procurement Manager', 'PRC', 'Procurement Manager', 45000],
  ['sales@faf.local', 'Sales Manager Demo', 'Sales Manager', 'SAL', 'Sales Manager', 45000],
  ['finance@faf.local', 'Finance Manager Demo', 'Finance Manager', 'FIN', 'Finance Manager', 50000],
  ['hr@faf.local', 'HR Manager Demo', 'HR Manager', 'HR', 'HR Manager', 45000],
  ['qc@faf.local', 'QC Manager Demo', 'Quality Control Manager', 'QC', 'QC Manager', 45000],
  ['logistics@faf.local', 'Logistics Manager Demo', 'Logistics Manager', 'LOG', 'Logistics Manager', 45000],
  ['maintenance@faf.local', 'Maintenance Manager Demo', 'Maintenance Manager', 'MNT', 'Maintenance Manager', 45000],
  ['staff@faf.local', 'Staff Worker Demo', 'Staff', 'PRD', 'Machine Operator', 12000],
];

async function main() {
  // 1) permissions
  await prisma.permission.createMany({
    data: MODULES.flatMap((m) => ACTIONS.map((action) => ({ module: m.key, action }))),
    skipDuplicates: true,
  });
  const perms = await prisma.permission.findMany();
  const permId = Object.fromEntries(perms.map((p) => [`${p.module}:${p.action}`, p.id]));

  // 2) roles (permissions are only set on creation, so your UI changes survive a re-run)
  const roleByName = {};
  for (const def of ROLES) {
    let role = await prisma.role.findUnique({ where: { name: def.name } });
    if (!role) {
      role = await prisma.role.create({ data: { name: def.name, description: def.description, isSystem: true } });
      const keys = def.grants === 'ALL'
        ? Object.keys(permId)
        : Object.entries(def.grants).flatMap(([m, acts]) => acts.map((a) => `${m}:${a}`));
      await prisma.rolePermission.createMany({
        data: keys.filter((k) => permId[k]).map((k) => ({ roleId: role.id, permissionId: permId[k] })),
        skipDuplicates: true,
      });
      console.log(`  role created: ${def.name}`);
    }
    roleByName[def.name] = role;
  }

  // 3) reference data
  for (const [code, name] of DEPARTMENTS) {
    await prisma.department.upsert({ where: { code }, update: {}, create: { code, name } });
  }
  const dept = Object.fromEntries((await prisma.department.findMany()).map((d) => [d.code, d]));

  for (const s of [['Day', '08:00', '17:00'], ['Night', '20:00', '05:00']]) {
    await prisma.shift.upsert({ where: { name: s[0] }, update: {}, create: { name: s[0], startTime: s[1], endTime: s[2] } });
  }
  for (const [name, days] of [['Annual', 16], ['Sick', 30], ['Maternity', 120], ['Paternity', 3], ['Unpaid', 30]]) {
    await prisma.leaveType.upsert({ where: { name }, update: {}, create: { name, daysPerYear: days } });
  }
  const tiers = {};
  for (const [name, discountPct] of [['Gold', 10], ['Silver', 5], ['Standard', 0]]) {
    tiers[name] = await prisma.priceTier.upsert({ where: { name }, update: {}, create: { name, discountPct } });
  }

  const defaults = {
    'company.name': 'FAF Sanitary Manufacturing PLC',
    'company.email': 'info@faf.local',
    'company.phone': '+251911000000',
    'company.address': 'Addis Ababa, Ethiopia',
    'company.tin': '',
    'finance.currency': 'ETB',
    'finance.vat_rate': 0.15,
    'i18n.languages': ['en', 'am'],
    'i18n.default': 'en',
    'i18n.calendar': 'gregorian',
  };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.siteSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  // 4) super admin
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@faf.local').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: adminEmail, fullName: 'System Administrator', type: 'STAFF',
        passwordHash: await bcrypt.hash(adminPassword, 12),
        roles: { create: [{ roleId: roleByName[SUPER_ADMIN].id }] },
      },
    });
    console.log(`  super admin created: ${adminEmail}`);
  }

  // 5) demo users, one per role
  const created = [];
  if (process.env.SEED_DEMO !== 'false') {
    const demoHash = await bcrypt.hash('Demo@12345', 12);
    let n = 1;
    for (const [email, fullName, roleName, deptCode, jobTitle, salary] of DEMO) {
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: { email, fullName, type: 'STAFF', passwordHash: demoHash, roles: { create: [{ roleId: roleByName[roleName].id }] } },
        });
        created.push([roleName, email]);
      }
      await prisma.employee.upsert({
        where: { userId: user.id }, update: {},
        create: {
          userId: user.id, employeeNo: `EMP-${String(n).padStart(4, '0')}`, departmentId: dept[deptCode].id,
          jobTitle, hireDate: new Date('2024-01-01'), baseSalary: salary,
        },
      });
      n += 1;
    }

    const distributor = await prisma.distributor.upsert({
      where: { code: 'DST-001' }, update: {},
      create: {
        code: 'DST-001', name: 'Demo Distributor PLC', contactName: 'Demo Distributor', phone: '+251911223344',
        email: 'distributor@faf.local', region: 'Addis Ababa', city: 'Addis Ababa', tierId: tiers.Gold.id, creditLimit: 500000,
      },
    });
    if (!(await prisma.user.findUnique({ where: { email: 'distributor@faf.local' } }))) {
      await prisma.user.create({
        data: {
          email: 'distributor@faf.local', fullName: 'Demo Distributor', type: 'DISTRIBUTOR',
          distributorId: distributor.id, passwordHash: demoHash,
          roles: { create: [{ roleId: roleByName[DISTRIBUTOR_ROLE].id }] },
        },
      });
      created.push([DISTRIBUTOR_ROLE, 'distributor@faf.local']);
    }
  }

  console.log('\nSeed finished.');
  console.log(`Super Admin : ${adminEmail}  (password from SEED_ADMIN_PASSWORD, default Admin@12345)`);
  if (created.length) {
    console.log('Demo users created (password Demo@12345):');
    created.forEach(([role, email]) => console.log(`  ${role.padEnd(26)} ${email}`));
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());