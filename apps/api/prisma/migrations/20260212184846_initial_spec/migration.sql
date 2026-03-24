-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "Shift" AS ENUM ('FIRST', 'SECOND', 'THIRD');

-- CreateEnum
CREATE TYPE "TimeEntryStatus" AS ENUM ('PENDING', 'SENT_TO_SUPERVISOR', 'UNDER_REVIEW_BY_SUPERVISOR', 'APPROVED_BY_SUPERVISOR', 'SENT_TO_PAYROLL', 'UNDER_REVIEW_BY_PAYROLL', 'APPROVED_BY_PAYROLL');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('VENDOR_INVOICE_DUE', 'NEW_CUSTOMER_CREATED', 'NEW_PROJECT_CREATED', 'TIME_ENTRY_APPROVAL_REQUIRED', 'EXPENSE_ENTRY_APPROVAL_REQUIRED');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL,
    "image" TEXT,
    "employeeId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" SERIAL NOT NULL,
    "unique" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "employeeNumber" TEXT NOT NULL,
    "companyEmail" TEXT NOT NULL,
    "supervisorId" INTEGER,
    "isHourly" BOOLEAN NOT NULL,
    "annualSalary" DOUBLE PRECISION,
    "ptoVacationHours" DOUBLE PRECISION,
    "ptoHolidayHours" DOUBLE PRECISION,
    "ptoSickHours" DOUBLE PRECISION,
    "ptoPersonalHours" DOUBLE PRECISION,
    "ptoVacationDays" DOUBLE PRECISION,
    "ptoHolidayDays" DOUBLE PRECISION,
    "ptoSickDays" DOUBLE PRECISION,
    "ptoPersonalDays" DOUBLE PRECISION,
    "defaultHomeBaseId" TEXT,
    "defaultPayClassificationId" TEXT,
    "defaultBenefitsId" TEXT,
    "benefitsAppliedToPto" BOOLEAN,
    "shiftDiff2nd" DOUBLE PRECISION,
    "shiftDiff3rd" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeInvitation" (
    "id" TEXT NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isRedeemed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePermission" (
    "id" TEXT NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "permissionName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "pointOfContactId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerRepresentative" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "canSignTm" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRepresentative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "jobNumber" TEXT NOT NULL,
    "customerId" INTEGER NOT NULL,
    "siteAddress" TEXT,
    "billingAddress" TEXT,
    "startDate" TIMESTAMP(3),
    "completionDeadline" TIMESTAMP(3),
    "dateCompleted" TIMESTAMP(3),
    "billingDueDate" TIMESTAMP(3),
    "invoiceNumbers" TEXT[],
    "overhead" TEXT,
    "markup" TEXT,
    "projectManagerId" INTEGER,
    "estimator" TEXT,
    "dateAwarded" TIMESTAMP(3),
    "jobStatus" TEXT,
    "customerPoNumber" TEXT,
    "generalContractor" TEXT,
    "generalContractorJobNumber" TEXT,
    "generalContractorOfficePhoneNumber" TEXT,
    "generalContractorProjectManager" TEXT,
    "generalContractorProjectManagerCellNumber" TEXT,
    "generalContractorSuperIntendent" TEXT,
    "generalContractorSuperIntendentCellNumber" TEXT,
    "projectBidAmount" DOUBLE PRECISION,
    "bidAverageHourlyRate" DOUBLE PRECISION,
    "bidTotalHours" DOUBLE PRECISION,
    "isRecurringBilling" BOOLEAN NOT NULL DEFAULT false,
    "pencilCopyMonthlyDate" INTEGER,
    "invoiceMonthlyDate" INTEGER,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "weekday" "Weekday" NOT NULL,
    "shift" "Shift" NOT NULL DEFAULT 'FIRST',
    "standardTimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "doubleTimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ptoVacationHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ptoHolidayHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ptoSickHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ptoPersonalHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "TimeEntryStatus" NOT NULL DEFAULT 'PENDING',
    "homeBaseId" TEXT,
    "payClassificationId" TEXT,
    "payrollRunId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "receiptUrl" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "vendor" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "poNumber" TEXT,
    "isSentToAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "isApprovedByAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyLogEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "weekday" "Weekday" NOT NULL,
    "weather" TEXT,
    "temperature" TEXT,
    "projectDelays" TEXT,
    "notes" TEXT,
    "pictureUrls" TEXT[],
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyLogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubcontractorLogEntry" (
    "id" TEXT NOT NULL,
    "dailyLogEntryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hours" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubcontractorLogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmSheet" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "tmNumber" SERIAL NOT NULL,
    "tmSheetUrl" TEXT,
    "description" TEXT,
    "pictureUrls" TEXT[],
    "customerRepresentativeName" TEXT,
    "customerRepresentativeEmail" TEXT,
    "customerRepresentativePhoneNumber" TEXT,
    "emailRecipients" TEXT[],
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmSheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmEmployeeEntry" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "hours" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmEmployeeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmEquipmentEntry" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "equipment" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmEquipmentEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmSubcontractorEntry" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "subcontractor" TEXT NOT NULL,
    "hours" DOUBLE PRECISION,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmSubcontractorEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChangeOrderEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "proposedAmount" DOUBLE PRECISION,
    "approvedAmount" DOUBLE PRECISION,
    "laborHours" DOUBLE PRECISION,
    "laborDollarValue" DOUBLE PRECISION,
    "averageHourlyRate" DOUBLE PRECISION,
    "totalDbMaterial" DOUBLE PRECISION,
    "totalQuotedMaterial" DOUBLE PRECISION,
    "totalSubcontractors" DOUBLE PRECISION,
    "totalRentals" DOUBLE PRECISION,
    "totalGeneralExpenses" DOUBLE PRECISION,
    "dateCompleted" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChangeOrderEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommittedCostEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "vendorName" TEXT NOT NULL,
    "poNumber" TEXT,
    "poAmount" DOUBLE PRECISION,
    "poDate" TIMESTAMP(3),
    "w9Url" TEXT,
    "coiUrl" TEXT,
    "subcontractorAgreementUrl" TEXT,
    "retainagePercentage" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "retainedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommittedCostEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorInvoice" (
    "id" TEXT NOT NULL,
    "committedCostEntryId" TEXT NOT NULL,
    "invoiceNumber" DOUBLE PRECISION NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "invoiceAmount" DOUBLE PRECISION NOT NULL,
    "invoiceUrl" TEXT,
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "paidAmount" DOUBLE PRECISION,
    "paidDate" TIMESTAMP(3),
    "invoiceDueDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "amountBilled" DOUBLE PRECISION NOT NULL,
    "amountReceived" DOUBLE PRECISION,
    "dateBilled" TIMESTAMP(3) NOT NULL,
    "dateReceived" TIMESTAMP(3),
    "quickbooksInvoiceNumber" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeBase" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeBase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayClassification" (
    "id" TEXT NOT NULL,
    "homeBaseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isSalary" BOOLEAN NOT NULL DEFAULT false,
    "hourlyRate" DOUBLE PRECISION NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayClassification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Benefits" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Benefits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenefitLineItem" (
    "id" TEXT NOT NULL,
    "benefitId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isDeduction" BOOLEAN NOT NULL DEFAULT false,
    "isHourly" BOOLEAN NOT NULL DEFAULT true,
    "hourlyRate" DOUBLE PRECISION,
    "percentage" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BenefitLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollRun" (
    "id" TEXT NOT NULL,
    "weekEndingDate" TIMESTAMP(3) NOT NULL,
    "runDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "runByUserId" TEXT NOT NULL,
    "isLocked" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollEntry" (
    "id" TEXT NOT NULL,
    "payrollRunId" TEXT NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "homeBaseTitle" TEXT NOT NULL,
    "payClassificationTitle" TEXT NOT NULL,
    "hourlyRate" DOUBLE PRECISION NOT NULL,
    "totalStHours" DOUBLE PRECISION NOT NULL,
    "totalOtHours" DOUBLE PRECISION NOT NULL,
    "totalDtHours" DOUBLE PRECISION NOT NULL,
    "ptoVacationHours" DOUBLE PRECISION NOT NULL,
    "ptoHolidayHours" DOUBLE PRECISION NOT NULL,
    "ptoSickHours" DOUBLE PRECISION NOT NULL,
    "ptoPersonalHours" DOUBLE PRECISION NOT NULL,
    "totalLaborCost" DOUBLE PRECISION NOT NULL,
    "totalPtoCost" DOUBLE PRECISION NOT NULL,
    "totalBenefitsCost" DOUBLE PRECISION NOT NULL,
    "totalDeductionsCost" DOUBLE PRECISION NOT NULL,
    "payrollTaxAmount" DOUBLE PRECISION NOT NULL,
    "benefitsAppliedToPto" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBenefitSnapshot" (
    "id" TEXT NOT NULL,
    "payrollEntryId" TEXT NOT NULL,
    "benefitLineItemId" TEXT,
    "title" TEXT NOT NULL,
    "isDeduction" BOOLEAN NOT NULL,
    "isHourly" BOOLEAN NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "totalHoursApplied" DOUBLE PRECISION NOT NULL,
    "calculatedAmount" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollBenefitSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_employeeId_key" ON "user"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_unique_key" ON "Employee"("unique");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeNumber_key" ON "Employee"("employeeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_companyEmail_key" ON "Employee"("companyEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_userId_key" ON "Employee"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeInvitation_employeeId_key" ON "EmployeeInvitation"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeInvitation_email_key" ON "EmployeeInvitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeePermission_employeeId_permissionName_key" ON "EmployeePermission"("employeeId", "permissionName");

-- CreateIndex
CREATE UNIQUE INDEX "Project_jobNumber_key" ON "Project"("jobNumber");

-- CreateIndex
CREATE UNIQUE INDEX "TmSheet_tmNumber_key" ON "TmSheet"("tmNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRun_weekEndingDate_key" ON "PayrollRun"("weekEndingDate");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollEntry_payrollRunId_employeeId_key" ON "PayrollEntry"("payrollRunId", "employeeId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_defaultHomeBaseId_fkey" FOREIGN KEY ("defaultHomeBaseId") REFERENCES "HomeBase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_defaultPayClassificationId_fkey" FOREIGN KEY ("defaultPayClassificationId") REFERENCES "PayClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_defaultBenefitsId_fkey" FOREIGN KEY ("defaultBenefitsId") REFERENCES "Benefits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeInvitation" ADD CONSTRAINT "EmployeeInvitation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePermission" ADD CONSTRAINT "EmployeePermission_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_pointOfContactId_fkey" FOREIGN KEY ("pointOfContactId") REFERENCES "CustomerRepresentative"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRepresentative" ADD CONSTRAINT "CustomerRepresentative_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_projectManagerId_fkey" FOREIGN KEY ("projectManagerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_homeBaseId_fkey" FOREIGN KEY ("homeBaseId") REFERENCES "HomeBase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_payClassificationId_fkey" FOREIGN KEY ("payClassificationId") REFERENCES "PayClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_payrollRunId_fkey" FOREIGN KEY ("payrollRunId") REFERENCES "PayrollRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyLogEntry" ADD CONSTRAINT "DailyLogEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyLogEntry" ADD CONSTRAINT "DailyLogEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractorLogEntry" ADD CONSTRAINT "SubcontractorLogEntry_dailyLogEntryId_fkey" FOREIGN KEY ("dailyLogEntryId") REFERENCES "DailyLogEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmSheet" ADD CONSTRAINT "TmSheet_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmEmployeeEntry" ADD CONSTRAINT "TmEmployeeEntry_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmEmployeeEntry" ADD CONSTRAINT "TmEmployeeEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmEquipmentEntry" ADD CONSTRAINT "TmEquipmentEntry_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmSubcontractorEntry" ADD CONSTRAINT "TmSubcontractorEntry_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChangeOrderEntry" ADD CONSTRAINT "ChangeOrderEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommittedCostEntry" ADD CONSTRAINT "CommittedCostEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoice" ADD CONSTRAINT "VendorInvoice_committedCostEntryId_fkey" FOREIGN KEY ("committedCostEntryId") REFERENCES "CommittedCostEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingEntry" ADD CONSTRAINT "BillingEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayClassification" ADD CONSTRAINT "PayClassification_homeBaseId_fkey" FOREIGN KEY ("homeBaseId") REFERENCES "HomeBase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitLineItem" ADD CONSTRAINT "BenefitLineItem_benefitId_fkey" FOREIGN KEY ("benefitId") REFERENCES "Benefits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_runByUserId_fkey" FOREIGN KEY ("runByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_payrollRunId_fkey" FOREIGN KEY ("payrollRunId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBenefitSnapshot" ADD CONSTRAINT "PayrollBenefitSnapshot_payrollEntryId_fkey" FOREIGN KEY ("payrollEntryId") REFERENCES "PayrollEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
