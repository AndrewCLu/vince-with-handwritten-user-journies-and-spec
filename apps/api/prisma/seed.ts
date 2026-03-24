import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';
import { v4 as uuid } from 'uuid';
import { PERMISSIONS, ALL_PERMISSIONS } from '@spectra/shared';

const prisma = new PrismaClient();

const DEV_PASSWORD = 'password';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildSeedReceiptDataUri(
  vendor: string,
  amount: number,
  date: string,
  poNumber: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><rect width="900" height="1200" fill="#ffffff"/><text x="60" y="110" font-size="56" font-family="Arial, sans-serif" fill="#0f172a">Receipt</text><text x="60" y="210" font-size="36" font-family="Arial, sans-serif" fill="#1f2937">Vendor: ${escapeXml(vendor)}</text><text x="60" y="280" font-size="36" font-family="Arial, sans-serif" fill="#1f2937">Amount: $${amount.toFixed(2)}</text><text x="60" y="350" font-size="36" font-family="Arial, sans-serif" fill="#1f2937">Date: ${escapeXml(date)}</text><text x="60" y="420" font-size="36" font-family="Arial, sans-serif" fill="#1f2937">PO: ${escapeXml(poNumber)}</text><line x1="60" y1="470" x2="840" y2="470" stroke="#cbd5e1" stroke-width="2"/><text x="60" y="560" font-size="30" font-family="Arial, sans-serif" fill="#475569">Approved materials and supplies</text></svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function main() {
  console.log('Seeding database...');

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== 'true') {
    console.error('Seed script should not be run in production. Set ALLOW_SEED=true to override.');
    process.exit(1);
  }

  // Clean existing data (order matters for foreign keys)
  await prisma.qbAccountMapping.deleteMany();
  await prisma.payrollBenefitSnapshot.deleteMany();
  await prisma.payrollEntry.deleteMany();
  await prisma.payrollRun.deleteMany();
  await prisma.alertRecipient.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.timeOffRequest.deleteMany();
  await prisma.calendarEvent.deleteMany();
  await prisma.reminder.deleteMany();
  await prisma.subcontractorLogEntry.deleteMany();
  await prisma.dailyLogEntry.deleteMany();
  await prisma.tmSubcontractorEntry.deleteMany();
  await prisma.tmEquipmentEntry.deleteMany();
  await prisma.tmEmployeeEntry.deleteMany();
  await prisma.tmSheet.deleteMany();
  await prisma.projectTmRecipient.deleteMany();
  await prisma.vendorInvoice.deleteMany();
  await prisma.committedCostEntry.deleteMany();
  await prisma.changeOrderEntry.deleteMany();
  await prisma.billingEntry.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.timeSheet.deleteMany();
  await prisma.materialEntry.deleteMany();
  await prisma.expenseCategory.deleteMany();
  await prisma.rentalEntry.deleteMany();
  await prisma.toolsGeneralExpenseEntry.deleteMany();
  await prisma.subcontractorEntry.deleteMany();
  await prisma.employeePermission.deleteMany();
  await prisma.employeeInvitation.deleteMany();
  await prisma.project.deleteMany();
  await prisma.customerRepresentative.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.benefitLineItem.deleteMany();
  await prisma.benefits.deleteMany();
  await prisma.payClassification.deleteMany();
  await prisma.homeBase.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.user.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.department.deleteMany();

  console.log('Cleaned existing data');

  // ─── Expense Categories (system) ─────────────────────────
  const expCatMaterial = await prisma.expenseCategory.create({
    data: { id: uuid(), name: 'Material', entryType: 'material', isSystem: true, sortOrder: 1 },
  });
  const expCatRental = await prisma.expenseCategory.create({
    data: { id: uuid(), name: 'Rental', entryType: 'rental', isSystem: true, sortOrder: 2 },
  });
  await prisma.expenseCategory.create({
    data: {
      id: uuid(),
      name: 'Subcontractor',
      entryType: 'subcontractor',
      isSystem: true,
      sortOrder: 3,
    },
  });
  await prisma.expenseCategory.create({
    data: {
      id: uuid(),
      name: 'Tools & General',
      entryType: 'tools_general',
      isSystem: true,
      sortOrder: 4,
    },
  });
  // Sample custom category
  await prisma.expenseCategory.create({
    data: { id: uuid(), name: 'Vehicles', entryType: null, isSystem: false, sortOrder: 5 },
  });
  console.log('Created expense categories');

  // Suppress unused variable warnings
  void expCatMaterial;
  void expCatRental;

  // ─── Departments ──────────────────────────────────────────
  const deptField = await prisma.department.create({
    data: { id: uuid(), name: 'FIELD', isActive: true },
  });
  const deptOffice = await prisma.department.create({
    data: { id: uuid(), name: 'OFFICE', isActive: true },
  });
  const deptEstimating = await prisma.department.create({
    data: { id: uuid(), name: 'ESTIMATING', isActive: true },
  });

  console.log('Created departments');

  // ─── Home Bases ─────────────────────────────────────────
  const homeBaseLocal = await prisma.homeBase.create({
    data: { id: uuid(), title: 'Local 100', isActive: true },
  });
  const homeBaseIbew = await prisma.homeBase.create({
    data: { id: uuid(), title: 'IBEW 200', isActive: true },
  });
  const homeBaseOffice = await prisma.homeBase.create({
    data: { id: uuid(), title: 'Office', isActive: true },
  });

  console.log('Created home bases');

  // ─── Pay Classifications ────────────────────────────────
  const payClassJW = await prisma.payClassification.create({
    data: {
      id: uuid(),
      homeBaseId: homeBaseLocal.id,
      title: 'Journeyman Wireman',
      isSalary: false,
      hourlyRate: 52.5,
      isActive: true,
    },
  });
  const payClassApprentice = await prisma.payClassification.create({
    data: {
      id: uuid(),
      homeBaseId: homeBaseLocal.id,
      title: 'Apprentice 4th Year',
      isSalary: false,
      hourlyRate: 38.0,
      isActive: true,
    },
  });
  const payClassForeman = await prisma.payClassification.create({
    data: {
      id: uuid(),
      homeBaseId: homeBaseLocal.id,
      title: 'Foreman',
      isSalary: false,
      hourlyRate: 58.0,
      isActive: true,
    },
  });
  const payClassPM = await prisma.payClassification.create({
    data: {
      id: uuid(),
      homeBaseId: homeBaseOffice.id,
      title: 'Project Manager',
      isSalary: true,
      hourlyRate: 65.0,
      isActive: true,
    },
  });

  console.log('Created pay classifications');

  // ─── Benefits ───────────────────────────────────────────
  const benefitsUnion = await prisma.benefits.create({
    data: {
      id: uuid(),
      title: 'Local 100 Benefits',
      isActive: true,
      lineItems: {
        create: [
          {
            id: uuid(),
            title: 'Health & Welfare',
            isDeduction: false,
            isHourly: true,
            hourlyRate: 14.85,
          },
          {
            id: uuid(),
            title: 'Pension',
            isDeduction: false,
            isHourly: true,
            hourlyRate: 12.5,
          },
          {
            id: uuid(),
            title: 'Annuity',
            isDeduction: false,
            isHourly: true,
            hourlyRate: 7.5,
          },
          {
            id: uuid(),
            title: 'NEBF',
            isDeduction: false,
            isHourly: false,
            percentage: 3.0,
          },
          {
            id: uuid(),
            title: 'LMCC',
            isDeduction: false,
            isHourly: true,
            hourlyRate: 0.72,
          },
          {
            id: uuid(),
            title: 'Union Dues',
            isDeduction: true,
            isHourly: false,
            percentage: 4.0,
          },
        ],
      },
    },
  });

  const benefitsOffice = await prisma.benefits.create({
    data: {
      id: uuid(),
      title: 'Office Benefits',
      isActive: true,
      lineItems: {
        create: [
          {
            id: uuid(),
            title: 'Health Insurance',
            isDeduction: false,
            isHourly: true,
            hourlyRate: 8.5,
          },
          {
            id: uuid(),
            title: '401k Match',
            isDeduction: false,
            isHourly: false,
            percentage: 4.0,
          },
        ],
      },
    },
  });

  console.log('Created benefits');

  // ─── Employees ──────────────────────────────────────────
  const empAdmin = await prisma.employee.create({
    data: {
      name: 'Admin',
      lastName: 'User',
      employeeNumber: 'EMP001',
      companyEmail: 'admin@cursive.team',
      phoneNumber: '555-000-0001',
      isHourly: false,
      isProjectManager: true,
      departmentId: deptOffice.id,
      workersCompRate: 0.01,
      annualSalary: 180000,
      isActive: true,
      isWorkspaceOwner: true,
      ptoVacationHours: 160,
      ptoHolidayHours: 80,
      ptoSickHours: 40,
      ptoPersonalHours: 24,
      defaultHomeBaseId: homeBaseOffice.id,
      defaultPayClassificationId: payClassPM.id,
      defaultBenefitsId: benefitsOffice.id,
      benefitsAppliedToPto: true,
    },
  });

  const empPM = await prisma.employee.create({
    data: {
      name: 'Pat',
      lastName: 'Manager',
      employeeNumber: 'EMP002',
      companyEmail: 'pm@cursive.team',
      isHourly: false,
      isProjectManager: true,
      departmentId: deptEstimating.id,
      workersCompRate: 0.02,
      annualSalary: 120000,
      isActive: true,
      ptoVacationHours: 120,
      ptoHolidayHours: 80,
      ptoSickHours: 40,
      ptoPersonalHours: 24,
      defaultHomeBaseId: homeBaseOffice.id,
      defaultPayClassificationId: payClassPM.id,
      defaultBenefitsId: benefitsOffice.id,
      benefitsAppliedToPto: true,
    },
  });

  const empForeman = await prisma.employee.create({
    data: {
      name: 'Frank',
      lastName: 'Foreman',
      employeeNumber: 'EMP003',
      companyEmail: 'foreman@cursive.team',
      phoneNumber: '555-000-0003',
      supervisorId: empPM.id,
      isHourly: true,
      departmentId: deptField.id,
      workersCompRate: 0.05,
      isActive: true,
      ptoVacationHours: 80,
      ptoHolidayHours: 40,
      ptoSickHours: 24,
      ptoPersonalHours: 16,
      defaultHomeBaseId: homeBaseLocal.id,
      defaultPayClassificationId: payClassForeman.id,
      defaultBenefitsId: benefitsUnion.id,
      benefitsAppliedToPto: false,
      additionalHourlyRate: 5.0,
    },
  });

  const empSupervisor = await prisma.employee.create({
    data: {
      name: 'Sam',
      lastName: 'Supervisor',
      employeeNumber: 'EMP007',
      companyEmail: 'supervisor@cursive.team',
      phoneNumber: '555-000-0007',
      supervisorId: empPM.id,
      isHourly: true,
      isProjectManager: true,
      departmentId: deptField.id,
      workersCompRate: 0.05,
      isActive: true,
      ptoVacationHours: 120,
      ptoHolidayHours: 40,
      ptoSickHours: 24,
      ptoPersonalHours: 16,
      defaultHomeBaseId: homeBaseLocal.id,
      defaultPayClassificationId: payClassForeman.id,
      defaultBenefitsId: benefitsUnion.id,
      benefitsAppliedToPto: false,
      additionalHourlyRate: 15.0,
    },
  });

  const empJW = await prisma.employee.create({
    data: {
      name: 'Jay',
      lastName: 'Walker',
      employeeNumber: 'EMP004',
      companyEmail: 'journeyman@cursive.team',
      phoneNumber: '555-000-0004',
      supervisorId: empForeman.id,
      isHourly: true,
      departmentId: deptField.id,
      workersCompRate: 0.05,
      isActive: true,
      ptoVacationHours: 80,
      ptoHolidayHours: 40,
      ptoSickHours: 24,
      ptoPersonalHours: 16,
      defaultHomeBaseId: homeBaseLocal.id,
      defaultPayClassificationId: payClassJW.id,
      defaultBenefitsId: benefitsUnion.id,
      benefitsAppliedToPto: false,
      additionalHourlyRate: 10.0,
    },
  });

  const empOffice = await prisma.employee.create({
    data: {
      name: 'Olivia',
      lastName: 'Office',
      employeeNumber: 'EMP005',
      companyEmail: 'office@cursive.team',
      isHourly: false,
      departmentId: deptOffice.id,
      workersCompRate: 0.01,
      annualSalary: 85000,
      isActive: true,
      ptoVacationHours: 120,
      ptoHolidayHours: 80,
      ptoSickHours: 40,
      ptoPersonalHours: 24,
      defaultHomeBaseId: homeBaseOffice.id,
      defaultPayClassificationId: payClassPM.id,
      defaultBenefitsId: benefitsOffice.id,
      benefitsAppliedToPto: true,
    },
  });

  const empApprentice = await prisma.employee.create({
    data: {
      name: 'Alex',
      lastName: 'Apprentice',
      employeeNumber: 'EMP006',
      companyEmail: 'apprentice@cursive.team',
      supervisorId: empForeman.id,
      isHourly: true,
      departmentId: deptField.id,
      workersCompRate: 0.05,
      isActive: true,
      ptoVacationHours: 40,
      ptoHolidayHours: 40,
      ptoSickHours: 16,
      ptoPersonalHours: 8,
      defaultHomeBaseId: homeBaseLocal.id,
      defaultPayClassificationId: payClassApprentice.id,
      defaultBenefitsId: benefitsUnion.id,
      benefitsAppliedToPto: false,
    },
  });

  console.log('Created employees');

  // ─── Users (BetterAuth) ─────────────────────────────────
  const now = new Date();
  const hashedDevPassword = await hashPassword(DEV_PASSWORD);

  const createUserWithAccount = async (name: string, email: string, employeeId: number) => {
    const userId = uuid();
    await prisma.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: true,
        employeeId,
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.account.create({
      data: {
        id: uuid(),
        userId,
        accountId: userId,
        providerId: 'credential',
        password: hashedDevPassword,
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.employee.update({
      where: { id: employeeId },
      data: { userId },
    });
    return userId;
  };

  const adminUserId = await createUserWithAccount('Admin User', 'admin@cursive.team', empAdmin.id);
  const pmUserId = await createUserWithAccount('Pat Manager', 'pm@cursive.team', empPM.id);
  const foremanUserId = await createUserWithAccount(
    'Frank Foreman',
    'foreman@cursive.team',
    empForeman.id,
  );
  const supervisorUserId = await createUserWithAccount(
    'Sam Supervisor',
    'supervisor@cursive.team',
    empSupervisor.id,
  );
  const jwUserId = await createUserWithAccount('Jay Walker', 'journeyman@cursive.team', empJW.id);
  const officeUserId = await createUserWithAccount(
    'Olivia Office',
    'office@cursive.team',
    empOffice.id,
  );

  console.log('Created users');

  // ─── Permissions ────────────────────────────────────────

  // Admin - every permission
  for (const perm of ALL_PERMISSIONS) {
    await prisma.employeePermission.create({
      data: { employeeId: empAdmin.id, permissionName: perm },
    });
  }

  // Project Manager
  for (const perm of [
    PERMISSIONS.CUSTOMERS_CREATE_EDIT,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_MANAGE_REPS,
    PERMISSIONS.EMPLOYEES_CREATE_FIELD,
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_CREATE_EDIT,
    PERMISSIONS.PROJECTS_VIEW_FINANCIALS,
    PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
    PERMISSIONS.TIMESHEETS_ENTER_EDIT,
    PERMISSIONS.TIMESHEETS_APPROVE,
    PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
    PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS,
    PERMISSIONS.APPROVALS_VIEW,
    PERMISSIONS.APPROVALS_APPROVE,
    PERMISSIONS.ALERTS_VIEW,
    PERMISSIONS.CALENDAR_VIEW,
    PERMISSIONS.CALENDAR_CREATE_EDIT,
    PERMISSIONS.TM_CREATE_EDIT,
    PERMISSIONS.EXPENSES_CREATE_SUBMIT,
    PERMISSIONS.DAILY_LOGS_CREATE_EDIT,
    PERMISSIONS.DAILY_LOGS_VIEW,
    PERMISSIONS.PAYROLL_MANAGE_TIME_OFF,
  ]) {
    await prisma.employeePermission.create({
      data: { employeeId: empPM.id, permissionName: perm },
    });
  }

  // Supervisor
  for (const perm of [
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_CREATE_EDIT,
    PERMISSIONS.PROJECTS_VIEW_FINANCIALS,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CALENDAR_VIEW,
    PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
    PERMISSIONS.TIMESHEETS_ENTER_EDIT,
    PERMISSIONS.TIMESHEETS_APPROVE,
    PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
    PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS,
    PERMISSIONS.APPROVALS_VIEW,
    PERMISSIONS.APPROVALS_APPROVE,
    PERMISSIONS.ALERTS_VIEW,
    PERMISSIONS.TM_CREATE_EDIT,
    PERMISSIONS.EXPENSES_CREATE_SUBMIT,
    PERMISSIONS.DAILY_LOGS_CREATE_EDIT,
    PERMISSIONS.DAILY_LOGS_VIEW,
  ]) {
    await prisma.employeePermission.create({
      data: { employeeId: empSupervisor.id, permissionName: perm },
    });
  }

  // Foreman
  for (const perm of [
    PERMISSIONS.TIMESHEETS_ENTER_EDIT,
    PERMISSIONS.TIMESHEETS_VIEW_BASIC,
    PERMISSIONS.TM_CREATE_EDIT,
    PERMISSIONS.EXPENSES_CREATE_SUBMIT,
    PERMISSIONS.DAILY_LOGS_CREATE_EDIT,
    PERMISSIONS.DAILY_LOGS_VIEW,
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CALENDAR_VIEW,
  ]) {
    await prisma.employeePermission.create({
      data: { employeeId: empForeman.id, permissionName: perm },
    });
  }

  // Office Staff
  for (const perm of [
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
    PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_VIEW_FINANCIALS,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.AR_VIEW,
    PERMISSIONS.AR_MANAGE_BILLING,
    PERMISSIONS.AR_CLOSE_JOBS,
    PERMISSIONS.AP_VIEW,
    PERMISSIONS.AP_MANAGE_COSTS,
    PERMISSIONS.AP_APPROVE_EXPENSES,
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.PAYROLL_PROCESS,
    PERMISSIONS.PAYROLL_EDIT,
    PERMISSIONS.PAYROLL_EXPORT_QB,
    PERMISSIONS.PAYROLL_KICKBACK,
    PERMISSIONS.CALENDAR_VIEW,
    PERMISSIONS.CALENDAR_CREATE_EDIT,
    PERMISSIONS.CALENDAR_MANAGE_ACCESS,
    PERMISSIONS.ALERTS_VIEW,
    PERMISSIONS.APPROVALS_VIEW,
    PERMISSIONS.APPROVALS_APPROVE,
    PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
    PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
    PERMISSIONS.EXPENSES_CREATE_SUBMIT,
    PERMISSIONS.DAILY_LOGS_VIEW,
  ]) {
    await prisma.employeePermission.create({
      data: { employeeId: empOffice.id, permissionName: perm },
    });
  }

  // Journeyman - basic field employee
  for (const perm of [
    PERMISSIONS.TIMESHEETS_ENTER_EDIT,
    PERMISSIONS.EXPENSES_CREATE_SUBMIT,
    PERMISSIONS.DAILY_LOGS_CREATE_EDIT,
    PERMISSIONS.DAILY_LOGS_VIEW,
  ]) {
    await prisma.employeePermission.create({
      data: { employeeId: empJW.id, permissionName: perm },
    });
  }

  console.log('Created permissions');

  // ─── Customers ──────────────────────────────────────────
  const customer1 = await prisma.customer.create({
    data: {
      name: 'Acme Properties LLC',
      address: '100 Main St, Springfield, IL 62701',
      customerNumber: '100',
    },
  });
  const rep1 = await prisma.customerRepresentative.create({
    data: {
      customerId: customer1.id,
      name: 'Bob Builder',
      email: 'bob@acmeproperties.example.com',
      phoneNumber: '555-100-0001',
      canSignTm: true,
      canReceiveTmEmail: true,
    },
  });
  await prisma.customer.update({
    where: { id: customer1.id },
    data: { pointOfContactId: rep1.id },
  });

  const customer2 = await prisma.customer.create({
    data: {
      name: 'Greenfield School District',
      address: '200 Oak Ave, Springfield, IL 62702',
      customerNumber: '200',
    },
  });
  const rep2 = await prisma.customerRepresentative.create({
    data: {
      customerId: customer2.id,
      name: 'Linda Nguyen',
      email: 'lnguyen@greenfield.example.com',
      phoneNumber: '555-200-0002',
      canSignTm: true,
      canReceiveTmEmail: true,
    },
  });
  await prisma.customer.update({
    where: { id: customer2.id },
    data: { pointOfContactId: rep2.id },
  });

  const customer3 = await prisma.customer.create({
    data: {
      name: 'Summit General Contractors',
      address: '300 Elm St, Springfield, IL 62703',
      customerNumber: '300',
    },
  });
  await prisma.customerRepresentative.create({
    data: {
      customerId: customer3.id,
      name: 'Carlos Rivera',
      email: 'crivera@summit-gc.example.com',
      phoneNumber: '555-300-0003',
      canSignTm: true,
    },
  });

  console.log('Created customers');

  // ─── Projects ───────────────────────────────────────────
  const project1 = await prisma.project.create({
    data: {
      name: 'Main St Office Renovation',
      jobNumber: `${customer1.id}-26001`,
      customerId: customer1.id,
      siteAddress: '100 Main St, Floor 3, Springfield, IL 62701',
      billingAddress: '100 Main St, Springfield, IL 62701',
      startDate: new Date('2026-01-15'),
      completionDeadline: new Date('2026-06-30'),
      projectManagerId: empPM.id,
      estimator: 'Pat Manager',
      dateAwarded: new Date('2025-12-20'),
      jobStatus: 'ACTIVE',
      projectBidAmount: 450000,
      bidAverageHourlyRate: 55.0,
      bidTotalHours: 3200,
      estimateNumber: '26-001',
      estimateMaterialAmount: 120000,
      estimateSubcontractorAmount: 80000,
      estimateRentalAmount: 15000,
      estimateToolsGeneralAmount: 10000,
      isRecurringBilling: true,
      pencilCopyMonthlyDate: 25,
      invoiceMonthlyDate: 1,
    },
  });

  const project2 = await prisma.project.create({
    data: {
      name: 'Greenfield Elementary Electrical Upgrade',
      jobNumber: `${customer2.id}-26001`,
      customerId: customer2.id,
      siteAddress: '450 Pine Rd, Springfield, IL 62704',
      billingAddress: '200 Oak Ave, Springfield, IL 62702',
      startDate: new Date('2026-02-01'),
      completionDeadline: new Date('2026-08-15'),
      projectManagerId: empPM.id,
      estimator: 'Admin User',
      dateAwarded: new Date('2026-01-10'),
      jobStatus: 'ACTIVE',
      projectBidAmount: 280000,
      bidAverageHourlyRate: 50.0,
      bidTotalHours: 2000,
      estimateNumber: '26-002',
      estimateMaterialAmount: 75000,
      estimateSubcontractorAmount: 40000,
      estimateRentalAmount: 8000,
      estimateToolsGeneralAmount: 5000,
      isRecurringBilling: false,
      generalContractor: 'Summit General Contractors',
      generalContractorProjectManager: 'Carlos Rivera',
      generalContractorProjectManagerCellNumber: '555-300-0004',
    },
  });

  const project3 = await prisma.project.create({
    data: {
      name: 'Warehouse District Data Center Fit-Out',
      jobNumber: `${customer3.id}-26001`,
      customerId: customer3.id,
      siteAddress: '800 Industrial Blvd, Springfield, IL 62705',
      startDate: new Date('2025-10-01'),
      completionDeadline: new Date('2026-03-01'),
      dateCompleted: new Date('2026-02-10'),
      projectManagerId: empPM.id,
      jobStatus: 'COMPLETED',
      projectBidAmount: 750000,
      bidAverageHourlyRate: 58.0,
      bidTotalHours: 5500,
      isCompleted: true,
    },
  });

  console.log('Created projects');

  // ─── Time Entries ───────────────────────────────────────
  const weekDates = [
    { date: new Date('2026-02-02'), weekday: 'MONDAY' as const },
    { date: new Date('2026-02-03'), weekday: 'TUESDAY' as const },
    { date: new Date('2026-02-04'), weekday: 'WEDNESDAY' as const },
    { date: new Date('2026-02-05'), weekday: 'THURSDAY' as const },
    { date: new Date('2026-02-06'), weekday: 'FRIDAY' as const },
  ];

  // Journeyman's time entries for project 1 (approved by payroll)
  for (const wd of weekDates) {
    await prisma.timeEntry.create({
      data: {
        projectId: project1.id,
        employeeId: empJW.id,
        date: wd.date,
        weekday: wd.weekday,
        shift: 'FIRST',
        standardTimeHours: 8,
        overtimeHours: 0,
        doubleTimeHours: 0,
        status: 'APPROVED_BY_PAYROLL',
        homeBaseId: homeBaseLocal.id,
        payClassificationId: payClassJW.id,
        createdByUserId: jwUserId,
      },
    });
  }

  // Apprentice's time entries for project 2 (pending)
  for (const wd of weekDates.slice(0, 3)) {
    await prisma.timeEntry.create({
      data: {
        projectId: project2.id,
        employeeId: empApprentice.id,
        date: wd.date,
        weekday: wd.weekday,
        shift: 'FIRST',
        standardTimeHours: 8,
        overtimeHours: wd.weekday === 'WEDNESDAY' ? 2 : 0,
        doubleTimeHours: 0,
        status: 'PENDING',
        homeBaseId: homeBaseLocal.id,
        payClassificationId: payClassApprentice.id,
        createdByUserId: foremanUserId,
      },
    });
  }

  // Foreman's time entries for project 1 (sent to supervisor)
  for (const wd of weekDates) {
    await prisma.timeEntry.create({
      data: {
        projectId: project1.id,
        employeeId: empForeman.id,
        date: wd.date,
        weekday: wd.weekday,
        shift: 'FIRST',
        standardTimeHours: 8,
        overtimeHours: 1,
        doubleTimeHours: 0,
        status: 'SENT_TO_SUPERVISOR',
        homeBaseId: homeBaseLocal.id,
        payClassificationId: payClassForeman.id,
        createdByUserId: foremanUserId,
      },
    });
  }

  console.log('Created time entries');

  // ─── Credit Card Expense Entries (via MaterialEntry) ────
  await prisma.materialEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-03'),
      vendor: 'Supply Depot',
      amount: 345.67,
      poNumber: 'PO-2026-001',
      receiptUrl: buildSeedReceiptDataUri('Supply Depot', 345.67, '2026-02-03', 'PO-2026-001'),
      isDraft: false,
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: false,
      createdByUserId: foremanUserId,
    },
  });

  await prisma.materialEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empJW.id,
      date: new Date('2026-02-04'),
      vendor: 'Sparky Electric Supply',
      amount: 1250.0,
      poNumber: 'PO-2026-002',
      isDraft: true,
      isSentToAccountsPayable: false,
      isApprovedByAccountsPayable: false,
      createdByUserId: jwUserId,
    },
  });

  await prisma.materialEntry.create({
    data: {
      projectId: project2.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-05'),
      vendor: 'National Wire Co.',
      amount: 2780.0,
      poNumber: 'PO-2026-003',
      isDraft: false,
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: true,
      createdByUserId: foremanUserId,
    },
  });

  console.log('Created credit card expense entries');

  // ─── Material Entries ─────────────────────────────────
  await prisma.materialEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-03'),
      vendor: 'Supply Depot',
      amount: 345.67,
      poNumber: 'PO-2026-001',
      description: 'Conduit and fittings for floor 3',
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: false,
      createdByUserId: foremanUserId,
    },
  });

  await prisma.materialEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empJW.id,
      date: new Date('2026-02-04'),
      vendor: 'Sparky Electric Supply',
      amount: 1250.0,
      poNumber: 'PO-2026-002',
      description: 'Wire and cable for distribution panel',
      isSentToAccountsPayable: false,
      isApprovedByAccountsPayable: false,
      createdByUserId: jwUserId,
    },
  });

  console.log('Created material entries');

  // ─── Rental Entries ───────────────────────────────────
  await prisma.rentalEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-02'),
      vendor: 'United Rentals',
      amount: 850.0,
      description: 'Scissor lift rental - 1 week',
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: true,
      createdByUserId: foremanUserId,
    },
  });

  console.log('Created rental entries');

  // ─── Subcontractor Entries ────────────────────────────
  await prisma.subcontractorEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empForeman.id,
      subcontractorName: 'Alpha Fire Protection',
      amount: 12500.0,
      poNumber: 'AF-2026-112',
      description: 'Fire alarm rough-in - Phase 1',
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: false,
      createdByUserId: foremanUserId,
    },
  });

  console.log('Created subcontractor entries');

  // ─── Tools & General Expense Entries ──────────────────
  await prisma.toolsGeneralExpenseEntry.create({
    data: {
      projectId: project2.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-05'),
      vendor: 'National Wire Co.',
      amount: 2780.0,
      poNumber: 'PO-2026-003',
      description: 'Misc tools and consumables',
      isSentToAccountsPayable: true,
      isApprovedByAccountsPayable: true,
      createdByUserId: foremanUserId,
    },
  });

  console.log('Created tools & general expense entries');

  // ─── Project T&M Recipients ───────────────────────────
  await prisma.projectTmRecipient.create({
    data: {
      projectId: project1.id,
      email: 'pm@cursive.team',
      name: 'Pat Manager',
    },
  });

  console.log('Created project T&M recipients');

  // ─── Daily Logs ─────────────────────────────────────────
  await prisma.dailyLogEntry.create({
    data: {
      projectId: project1.id,
      employeeId: empForeman.id,
      date: new Date('2026-02-03'),
      weekday: 'TUESDAY',
      weather: 'Partly Cloudy',
      temperature: '28°F',
      projectDelays: 'None',
      notes: 'Continued rough-in on floor 3. Ran conduit for main distribution panel.',
      pictureUrls: [],
      createdByUserId: foremanUserId,
      subcontractors: {
        create: [
          { name: 'Alpha Fire Protection', crewSize: 4, hours: 4 },
          { name: 'Beta Plumbing', crewSize: 6, hours: 6 },
        ],
      },
    },
  });

  console.log('Created daily logs');

  // ─── T&M Sheets ─────────────────────────────────────────
  await prisma.tmSheet.create({
    data: {
      projectId: project1.id,
      description: 'Additional outlet installation per customer request - Suite 305',
      customerRepresentativeName: 'Bob Builder',
      customerRepresentativeEmail: 'bob@acmeproperties.example.com',
      customerRepresentativePhoneNumber: '555-100-0001',
      emailRecipients: ['bob@acmeproperties.example.com', 'pm@cursive.team'],
      pictureUrls: [],
      createdByUserId: foremanUserId,
      employees: {
        create: [
          { employeeId: empJW.id, date: new Date('2026-02-04'), straightTimeHours: 4 },
          { employeeId: empForeman.id, date: new Date('2026-02-04'), straightTimeHours: 2 },
        ],
      },
    },
  });

  // Set T&M sheet numbering to start at #900 for production
  const tmCount = await prisma.tmSheet.count();
  if (tmCount < 900) {
    await prisma.$executeRawUnsafe(`SELECT setval('"TmSheet_tmNumber_seq"', 899, true)`);
    console.log('Set T&M sheet sequence to start at #900');
  }

  console.log('Created T&M sheets');

  // ─── Change Orders ──────────────────────────────────────
  await prisma.changeOrderEntry.create({
    data: {
      projectId: project1.id,
      amount: 32000,
      isApproved: true,
      laborHours: 240,
      laborDollarValue: 14400,
      averageHourlyRate: 60,
      materialAmount: 8000,
      subcontractorAmount: 2500,
      rentalAmount: 0,
      toolsGeneralAmount: 2100,
      description: 'Additional outlets and data drops for Suite 305',
    },
  });

  await prisma.changeOrderEntry.create({
    data: {
      projectId: project2.id,
      amount: 18000,
      isApproved: false,
      laborHours: 120,
      description: 'Exterior lighting upgrade - denied by GC',
    },
  });

  console.log('Created change orders');

  // ─── Committed Costs ────────────────────────────────────
  await prisma.committedCostEntry.create({
    data: {
      projectId: project1.id,
      vendorName: 'Sparky Electric Supply',
      description: 'Primary electrical supply package for rough-in and finish materials.',
      poNumber: 'SE-2026-450',
      poAmount: 85000,
      amountInvoiced: 55000,
      costType: 'MATERIAL',
      poDate: new Date('2026-01-20'),
      retainagePercentage: 10,
      retainedAmount: 8500,
      invoices: {
        create: [
          {
            invoiceNumber: 1001,
            invoiceDate: new Date('2026-02-01'),
            invoiceAmount: 25000,
            isPaid: true,
            paidAmount: 25000,
            paidDate: new Date('2026-02-15'),
          },
          {
            invoiceNumber: 1002,
            invoiceDate: new Date('2026-02-15'),
            invoiceAmount: 30000,
            isPaid: false,
            invoiceDueDate: new Date('2026-03-15'),
          },
        ],
      },
    },
  });

  await prisma.committedCostEntry.create({
    data: {
      projectId: project1.id,
      vendorName: 'Alpha Fire Sprinkler Co.',
      description: 'Fire sprinkler system subcontract package for suite build-out.',
      poNumber: 'AF-2026-112',
      poAmount: 42000,
      amountInvoiced: 0,
      costType: 'SUBCONTRACTOR',
      poDate: new Date('2026-01-25'),
      retainagePercentage: 10,
      retainedAmount: 4200,
    },
  });

  console.log('Created committed costs');

  // ─── Billing Entries ────────────────────────────────────
  await prisma.billingEntry.create({
    data: {
      projectId: project1.id,
      stage: 'FINAL_INVOICE',
      amountBilled: 75000,
      amountReceived: 75000,
      dateBilled: new Date('2026-02-01'),
      dateReceived: new Date('2026-02-20'),
      quickbooksInvoiceNumber: 'INV-2026-001',
      notes: 'Progress billing - January work',
    },
  });

  await prisma.billingEntry.create({
    data: {
      projectId: project1.id,
      stage: 'PENCIL_COPY',
      amountBilled: 85000,
      amountReceived: null,
      dateBilled: new Date('2026-03-01'),
      quickbooksInvoiceNumber: 'INV-2026-002',
      notes: 'Progress billing - February work',
    },
  });

  await prisma.billingEntry.create({
    data: {
      projectId: project3.id,
      stage: 'FINAL_INVOICE',
      amountBilled: 750000,
      amountReceived: 750000,
      dateBilled: new Date('2026-01-15'),
      dateReceived: new Date('2026-02-05'),
      quickbooksInvoiceNumber: 'INV-2026-003',
      notes: 'Final billing',
    },
  });

  console.log('Created billing entries');

  // ─── Reminders ────────────────────────────────────────
  await prisma.reminder.create({
    data: {
      projectId: project1.id,
      title: 'Submit pencil copy billing',
      message: 'Monthly pencil copy due for Main St Office Renovation',
      reminderDate: new Date('2026-02-25'),
      isCompleted: false,
      createdById: pmUserId,
    },
  });

  await prisma.reminder.create({
    data: {
      projectId: project2.id,
      title: 'Schedule GC walkthrough',
      message: 'Coordinate with Summit GC for mid-project walkthrough of Greenfield Elementary',
      reminderDate: new Date('2026-03-01'),
      isCompleted: false,
      createdById: pmUserId,
    },
  });

  await prisma.reminder.create({
    data: {
      projectId: project1.id,
      title: 'Order remaining panel boards',
      reminderDate: new Date('2026-02-10'),
      isCompleted: true,
      createdById: pmUserId,
    },
  });

  console.log('Created reminders');

  // ─── Calendar Events ──────────────────────────────────────
  await prisma.calendarEvent.create({
    data: {
      title: 'Frank Foreman - Vacation',
      startDate: new Date('2026-02-23T00:00:00'),
      endDate: new Date('2026-02-27T23:59:59'),
      allDay: true,
      category: 'PTO',
      employeeId: empForeman.id,
      notes: 'Family vacation',
      createdById: pmUserId,
    },
  });

  await prisma.calendarEvent.create({
    data: {
      title: 'Presidents Day - Office Closed',
      startDate: new Date('2026-02-16T00:00:00'),
      endDate: new Date('2026-02-16T23:59:59'),
      allDay: true,
      category: 'HOLIDAY',
      createdById: adminUserId,
    },
  });

  await prisma.calendarEvent.create({
    data: {
      title: 'Safety Training',
      startDate: new Date('2026-02-18T14:00:00'),
      endDate: new Date('2026-02-18T17:00:00'),
      allDay: false,
      category: 'TRAINING',
      notes: 'Mandatory safety training for all field employees',
      createdById: adminUserId,
    },
  });

  await prisma.calendarEvent.create({
    data: {
      title: 'Weekly PM Standup',
      startDate: new Date('2026-03-02T09:00:00'),
      endDate: new Date('2026-03-02T09:30:00'),
      allDay: false,
      category: 'MEETING',
      notes: 'Weekly project manager sync',
      createdById: pmUserId,
    },
  });

  console.log('Created calendar events');

  // ─── Time Off Requests ──────────────────────────────────────
  await prisma.timeOffRequest.create({
    data: {
      type: 'VACATION',
      startDate: new Date('2026-03-16T00:00:00'),
      endDate: new Date('2026-03-20T23:59:59'),
      status: 'PENDING',
      employeeId: empJW.id,
      requestedByEmployeeId: empJW.id,
      supervisorEmployeeId: empForeman.id,
      notes: 'Spring break trip',
      createdByUserId: jwUserId,
    },
  });

  await prisma.timeOffRequest.create({
    data: {
      type: 'SICK',
      startDate: new Date('2026-02-10T00:00:00'),
      endDate: new Date('2026-02-10T23:59:59'),
      status: 'APPROVED',
      employeeId: empForeman.id,
      requestedByEmployeeId: empForeman.id,
      supervisorEmployeeId: empPM.id,
      reviewedByUserId: pmUserId,
      reviewedAt: new Date('2026-02-10T08:30:00'),
      createdByUserId: foremanUserId,
    },
  });

  console.log('Created time off requests');

  // ─── QB Account Mappings ───────────────────────────────
  const qbMappings = [
    { departmentId: deptField.id, accountType: 'GROSS_PAY' as const, accountNumber: '56100' },
    { departmentId: deptField.id, accountType: 'BENEFITS' as const, accountNumber: '56200' },
    { departmentId: deptField.id, accountType: 'PAYROLL_TAX' as const, accountNumber: '56300' },
    { departmentId: deptField.id, accountType: 'WORKERS_COMP' as const, accountNumber: '56400' },
    { departmentId: deptOffice.id, accountType: 'GROSS_PAY' as const, accountNumber: '66110' },
    { departmentId: deptOffice.id, accountType: 'BENEFITS' as const, accountNumber: '66120' },
    { departmentId: deptOffice.id, accountType: 'PAYROLL_TAX' as const, accountNumber: '66130' },
    { departmentId: deptOffice.id, accountType: 'WORKERS_COMP' as const, accountNumber: '66140' },
    { departmentId: deptEstimating.id, accountType: 'GROSS_PAY' as const, accountNumber: '66210' },
    { departmentId: deptEstimating.id, accountType: 'BENEFITS' as const, accountNumber: '66220' },
    {
      departmentId: deptEstimating.id,
      accountType: 'PAYROLL_TAX' as const,
      accountNumber: '66230',
    },
    {
      departmentId: deptEstimating.id,
      accountType: 'WORKERS_COMP' as const,
      accountNumber: '66240',
    },
  ];
  for (const mapping of qbMappings) {
    await prisma.qbAccountMapping.create({
      data: { ...mapping, id: uuid() },
    });
  }

  console.log('Created QB account mappings');

  // ─── Alerts (shared model with AlertRecipient) ─────────
  const createAlertWithRecipients = async (
    alertData: {
      type: any;
      title: string;
      message: string;
      data?: any;
      linkUrl?: string;
      archived?: boolean;
    },
    recipientUserIds: string[],
  ) => {
    const alert = await prisma.alert.create({
      data: {
        type: alertData.type,
        title: alertData.title,
        message: alertData.message,
        data: alertData.data ?? undefined,
        linkUrl: alertData.linkUrl ?? null,
      },
    });
    if (recipientUserIds.length > 0) {
      await prisma.alertRecipient.createMany({
        data: recipientUserIds.map((userId) => ({
          alertId: alert.id,
          userId,
          archivedAt: alertData.archived ? new Date() : null,
        })),
      });
    }
    return alert;
  };

  await createAlertWithRecipients(
    {
      type: 'VENDOR_INVOICE_DUE',
      title: 'Invoice Due Soon',
      message: 'Sparky Electric Supply invoice #1002 for $30,000 is due on March 15, 2026',
      data: { vendorInvoiceId: 'placeholder', amount: 30000 },
      linkUrl: `/projects/${project1.id}`,
    },
    [officeUserId, supervisorUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'TIME_ENTRY_APPROVAL_REQUIRED',
      title: 'Time Entries Need Approval',
      message: "Frank Foreman's time entries for week of Feb 2 need supervisor approval",
      data: { employeeId: empForeman.id, weekOf: '2026-02-02' },
      linkUrl: '/approvals',
    },
    [pmUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'FINAL_INVOICE_DUE',
      title: 'Monthly Invoice Ready to Send',
      message:
        'Greenfield Elementary Electrical Upgrade final invoice is ready for monthly billing.',
      data: { projectId: project2.id, stage: 'FINAL' },
      linkUrl: '/accounts-receivable',
      archived: true,
    },
    [adminUserId],
  );

  // Additional active alerts for admin user
  await createAlertWithRecipients(
    {
      type: 'PENCIL_COPY_DUE',
      title: 'Pencil Copy Due Today',
      message: 'Main St Office Renovation is due for pencil copy review today.',
      data: { projectId: project1.id, stage: 'PENCIL_COPY' },
      linkUrl: '/accounts-receivable',
    },
    [adminUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'FINAL_INVOICE_DUE',
      title: 'Monthly Invoice Due',
      message: 'Main St Office Renovation final invoice is due this cycle.',
      data: { projectId: project1.id, stage: 'FINAL' },
      linkUrl: '/accounts-receivable',
    },
    [adminUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'VENDOR_INVOICE_DUE',
      title: 'Invoice Due Soon',
      message: 'Sparky Electric Supply invoice #1002 for $30,000 is due on March 15, 2026',
      data: { amount: 30000 },
      linkUrl: `/projects/${project1.id}`,
    },
    [adminUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'RECURRING_BILLING_REMINDER',
      title: 'Recurring Billing Reminder',
      message: 'Monthly billing reminders are ready for review in Accounts Receivable.',
      data: { projectId: project1.id, isRecurring: true },
      linkUrl: '/accounts-receivable',
    },
    [adminUserId],
  );

  await createAlertWithRecipients(
    {
      type: 'PROJECT_COMPLETED',
      title: 'Project Ready for Billing',
      message:
        'Greenfield Elementary Electrical Upgrade was marked complete and is ready for billing.',
      data: { projectId: project2.id },
      linkUrl: `/projects/${project2.id}`,
    },
    [adminUserId],
  );

  console.log('Created alerts');

  // ─── Company Info ──────────────────────────────────────
  await prisma.adminSetting.upsert({
    where: { key: 'company_info' },
    update: {
      value: {
        name: 'Spectra Electrical Construction LLC',
        address: '2703 Bellows Court\nWilmington, DE 19810',
        phone: '(302) 287-0473',
        website: '',
      },
    },
    create: {
      key: 'company_info',
      value: {
        name: 'Spectra Electrical Construction LLC',
        address: '2703 Bellows Court\nWilmington, DE 19810',
        phone: '(302) 287-0473',
        website: '',
      },
    },
  });

  console.log('Created company info setting');

  console.log('\n  Seed completed successfully!');
  console.log('\nSeeded data summary:');
  console.log('  Home Bases: 3 (Local 100, IBEW 200, Office)');
  console.log('  Pay Classifications: 4 (JW, Apprentice, Foreman, PM)');
  console.log('  Benefits: 2 (Union, Office)');
  console.log('  Employees: 7 (4 field, 2 office, 1 estimating)');
  console.log('  Users: 6');
  console.log('  Customers: 3 (with customerNumber)');
  console.log('  Projects: 3 (2 active, 1 completed, with estimate amounts)');
  console.log('  Time Entries: 13');
  console.log('  Expense Entries: 3 (legacy)');
  console.log('  Material Entries: 2');
  console.log('  Rental Entries: 1');
  console.log('  Subcontractor Entries: 1');
  console.log('  Tools & General Entries: 1');
  console.log('  Daily Logs: 1');
  console.log('  T&M Sheets: 1');
  console.log('  Project T&M Recipients: 1');
  console.log('  Change Orders: 2 (1 approved, 1 denied)');
  console.log('  Committed Costs: 2 (with costType)');
  console.log('  Billing Entries: 3');
  console.log('  Reminders: 3 (2 pending, 1 completed)');
  console.log('  Calendar Events: 4 (3 all-day, 1 timed)');
  console.log('  QB Account Mappings: 12 (3 departments x 4 account types)');
  console.log('  Alerts: 8 (shared model with AlertRecipient)');
  console.log('\nTest accounts:');
  console.log('  admin@cursive.team     - Admin (all permissions, Office dept)');
  console.log('  pm@cursive.team        - Project Manager (Estimating dept)');
  console.log('  supervisor@cursive.team - Supervisor (Field dept, approvals/alerts access)');
  console.log('  foreman@cursive.team   - Foreman (Field dept)');
  console.log('  journeyman@cursive.team - Journeyman (Field dept)');
  console.log('  office@cursive.team    - Office Staff (Office dept, AR/AP/Payroll)');
  console.log(`\n  All passwords: "${DEV_PASSWORD}"`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
