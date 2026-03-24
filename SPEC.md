# Spectra OS

## 1. Overview

The following is a project spec for a custom software system called "Spectra OS" built for Spectra Electrical Construction.

Spectra OS is an all-in-one solution which allows Vince (owner, president) and his team to streamline:

- Tracking time and expenses for a given job
- T&M (time and materials) for certain jobs
- Invoices, change orders, billing for accounts receivable
- Committed costs, purchase orders, invoices for accounts payable
- Labor, payroll, union benefits for employees

The app consists of a web app, a mobile app (React Native/Expo for phone and tablet devices), and a PWA (Progressive Web App — a 1:1 mobile clone installable from a URL). Different users have different permissions and access to different modules of the app.

This spec is broken down into the following sections:

- 1. Overview
- 2. Tech Stack - the tech stack used for the app
- 3. File Structure - not exhaustive but should give a good overview of the app structure
- 4. Data Models - the data models used for the app
- 5. Logic - how business logic is modularized and implemented
- 6. Views - the pages and components that make up the web and mobile apps
- 7. References - references to useful files about this spec and the project
- 8. TODO - TODO list for the project

## 2. Tech Stack

| Component       | Technology                                                                        |
| --------------- | --------------------------------------------------------------------------------- |
| Repo            | Monorepo with turborepo, pnpm, and typescript                                     |
| Frontend        | Next.js (web, pwa), React Native with Expo (mobile)                               |
| Routing         | Next.js App Router (web, pwa), Expo Router (mobile)                               |
| Backend         | Express                                                                           |
| Database        | Prisma ORM + PostgreSQL                                                           |
| Storage         | Railway storage buckets (S3 compatible)                                           |
| Auth            | BetterAuth (authentication) + custom permission system (authorization)            |
| Cron Jobs       | node-cron                                                                         |
| Emails          | Resend                                                                            |
| UI Framework    | shadcn/ui + Tailwind CSS (web, pwa), NativeWind + react-native-reusables (mobile) |
| Type Validation | Zod                                                                               |
| Testing         | Vitest + supertest + testcontainers                                               |
| CI/CD           | GitHub Actions                                                                    |
| Hosting         | Vercel (web, pwa), Railway (backend)                                              |
| Error Tracking  | Sentry                                                                            |
| Logging         | Pino                                                                              |
| Metrics         | PostHog                                                                           |
| Linting         | ESLint                                                                            |
| Formatting      | Prettier                                                                          |
| Document OCR    | Reducto                                                                           |

## 3. File Structure

The following is the file structure of the app. It is not exhaustive but should give a good overview of the app structure.

```
spectra-os/
├── apps/
│   ├── web/
│   │   ├── tailwind.config.ts
│   │   └── src/
│   │       ├── app/
│   │       │   ├── globals.css
│   │       │   ├── layout.tsx
│   │       │   ├── (auth)/
│   │       │   │   ├── layout.tsx
│   │       │   │   ├── login/page.tsx
│   │       │   │   ├── signup/page.tsx
│   │       │   │   └── forgot-password/page.tsx
│   │       │   └── (dashboard)/
│   │       │       ├── layout.tsx
│   │       │       ├── page.tsx
│   │       │       ├── employees/
│   │       │       │   ├── page.tsx
│   │       │       │   ├── create/page.tsx
│   │       │       │   └── [id]/page.tsx
│   │       │       ├── projects/ (merged customers + projects)
│   │       │       │   ├── page.tsx (customer list)
│   │       │       │   ├── customers/
│   │       │       │   │   ├── create/page.tsx
│   │       │       │   │   └── [id]/page.tsx (customer detail with projects)
│   │       │       │   └── [id]/page.tsx (project detail)
│   │       │       ├── time/page.tsx
│   │       │       ├── expenses/page.tsx
│   │       │       ├── daily-logs/page.tsx
│   │       │       ├── tm-sheets/page.tsx
│   │       │       ├── alerts/page.tsx
│   │       │       ├── approvals/page.tsx
│   │       │       ├── ... (accounts-receivable, accounts-payable, payroll, admin)
│   │       ├── components/
│   │       │   └── ui/ # Shared stateless UI components for the web app
│   │       └── lib/
│   │           ├── api.ts # API client for the frontend to use
│   │           ├── auth-client.ts # BetterAuth web client
│   │           └── utils.ts
│   ├── pwa/                          # Progressive Web App — 1:1 mobile clone
│   │   ├── next.config.ts            # PWA-enabled Next.js config (next-pwa)
│   │   ├── public/manifest.json      # PWA manifest (standalone display)
│   │   └── src/
│   │       ├── app/
│   │       │   ├── globals.css
│   │       │   ├── layout.tsx
│   │       │   ├── (auth)/
│   │       │   │   ├── login/page.tsx
│   │       │   │   ├── signup/page.tsx
│   │       │   │   └── forgot-password/page.tsx
│   │       │   └── (app)/
│   │       │       ├── layout.tsx    # Bottom tab navigation (Home, Time, Expenses, Daily Logs, T&M, Approvals, Calendar, Alerts, Settings)
│   │       │       ├── page.tsx      # Home dashboard (`/`)
│   │       │       ├── timesheets/page.tsx # Time entry list (`/timesheets`)
│   │       │       ├── time-sheet/   # New/edit time entry
│   │       │       ├── tm/           # T&M list, new (with signature_pad), detail
│   │       │       ├── expenses/     # Expenses list, new, detail
│   │       │       ├── daily-logs/   # Daily logs list, new, detail
│   │       │       ├── approvals/    # Approvals list, time sheet detail
│   │       │       ├── calendar/     # Calendar view, new/detail event
│   │       │       ├── alerts/       # Alerts list
│   │       │       └── settings/     # Settings + sign out
│   │       ├── components/ui/        # Mobile-first UI components (button, input, card, etc.)
│   │       └── lib/
│   │           ├── api.ts
│   │           ├── auth-client.ts
│   │           └── utils.ts
│   ├── mobile/
│   │   ├── app/
│   │   │   ├── _layout.tsx
│   │   │   ├── (auth)/
│   │   │   │   ├── _layout.tsx
│   │   │   │   ├── login.tsx
│   │   │   │   ├── signup.tsx
│   │   │   │   └── forgot-password.tsx
│   │   │   └── (app)/
│   │   │       ├── _layout.tsx (scrollable bottom nav)
│   │   │       ├── index.tsx (Time)
│   │   │       ├── expenses.tsx (Credit Card Expenses)
│   │   │       ├── daily-logs.tsx
│   │   │       ├── tm.tsx
│   │   │       ├── approvals.tsx
│   │   │       ├── alerts.tsx
│   │   │       ├── create-project.tsx
│   │   │       ├── settings.tsx
│   │   ├── components/
│   │   │   └── ui/
│   │   └── lib/
│   │       ├── auth-client.ts # BetterAuth mobile client (with @better-auth/expo)
│   │       └── utils.ts
│   └── api/
│       ├── prisma/
│       │   ├── migrations/
│       │   ├── schema.prisma
│       │   └── seed.ts
│       ├── vitest.config.ts
│       └── src/
│           ├── app.ts # Main entry point for the backend
│           ├── index.ts
│           ├── routes/
│           │   ├── auth.ts
│           │   ├── employees.ts
│           │   ├── employees.test.ts
│           │   ├── reminders.ts
│           │   ├── ... (customers, projects, accounts_receivable, etc.)
│           ├── middleware/
│           │   ├── auth.ts
│           │   ├── permissions.ts
│           ├── cron/
│           │   └── index.ts (daily reminder, billing, and email digest cron jobs)
│           ├── lib/
│           │   ├── auth.ts # BetterAuth server instance + Prisma adapter
│           │   ├── storage.ts
│           │   ├── email.ts
│           │   ├── logging.ts
│           │   ├── metrics.ts
│           │   ├── monitoring.ts
│           │   ├── utils.ts
│           │   └── utils.test.ts
│           └── test/
│               ├── global-setup.ts
│               ├── global-teardown.ts
│               └── helpers.ts
├── packages/
│   └── shared/
│       └── src/
│           ├── permissions.ts # Permission constants and types
│           ├── employees.ts
│           ├── ... (one file per module with types + zod schemas)
├── .github/
│   └── workflows/
├── docker-compose.yml
├── railway.json
├── .eslintrc.js
├── .prettierrc
├── package.json
├── turbo.json
├── tsconfig.json
├── .gitignore
├── .env.example
├── SPEC.md
├── AGENTS.md
└── README.md
```

## 4. Data Models

The following is a list of all data models in the app.

### BetterAuth Tables

The following tables are managed by BetterAuth and auto-generated into the Prisma schema via `npx @better-auth/cli generate`. They should not be manually modified. They are documented here for reference.

#### user

| Field         | Type     | Description                                  | Required | Relation | Unique |
| ------------- | -------- | -------------------------------------------- | -------- | -------- | ------ |
| id            | string   | Unique identifier for the user               | Yes      |          | Yes    |
| name          | string   | User's display name                          | Yes      |          | No     |
| email         | string   | User's email address                         | Yes      |          | Yes    |
| emailVerified | boolean  | Whether the user's email has been verified   | Yes      |          | No     |
| image         | string   | User's profile image URL                     | No       |          | No     |
| employeeId    | int      | Linked employee id (custom additional field) | No       | Employee | Yes    |
| createdAt     | datetime | Timestamp when the user was created          | Yes      |          | No     |
| updatedAt     | datetime | Timestamp when the user was last updated     | Yes      |          | No     |

#### session

| Field     | Type     | Description                            | Required | Relation | Unique |
| --------- | -------- | -------------------------------------- | -------- | -------- | ------ |
| id        | string   | Unique identifier for the session      | Yes      |          | Yes    |
| userId    | string   | Linked user id                         | Yes      | user     | No     |
| token     | string   | Session token (used as cookie value)   | Yes      |          | Yes    |
| expiresAt | datetime | Timestamp when the session expires     | Yes      |          | No     |
| ipAddress | string   | IP address of the session              | No       |          | No     |
| userAgent | string   | User agent of the session              | No       |          | No     |
| createdAt | datetime | Timestamp when the session was created | Yes      |          | No     |
| updatedAt | datetime | Timestamp when the session was updated | Yes      |          | No     |

#### account

| Field      | Type     | Description                                      | Required | Relation | Unique |
| ---------- | -------- | ------------------------------------------------ | -------- | -------- | ------ |
| id         | string   | Unique identifier for the account                | Yes      |          | Yes    |
| userId     | string   | Linked user id                                   | Yes      | user     | No     |
| accountId  | string   | Provider-specific user id                        | Yes      |          | No     |
| providerId | string   | Auth provider (always "credential" for this app) | Yes      |          | No     |
| password   | string   | Hashed password (salt embedded in hash string)   | No       |          | No     |
| createdAt  | datetime | Timestamp when the account was created           | Yes      |          | No     |
| updatedAt  | datetime | Timestamp when the account was updated           | Yes      |          | No     |

#### verification

| Field      | Type     | Description                                 | Required | Relation | Unique |
| ---------- | -------- | ------------------------------------------- | -------- | -------- | ------ |
| id         | string   | Unique identifier for the verification      | Yes      |          | Yes    |
| identifier | string   | What is being verified                      | Yes      |          | No     |
| value      | string   | Verification token/code                     | Yes      |          | No     |
| expiresAt  | datetime | Timestamp when the verification expires     | Yes      |          | No     |
| createdAt  | datetime | Timestamp when the verification was created | Yes      |          | No     |
| updatedAt  | datetime | Timestamp when the verification was updated | Yes      |          | No     |

### Department

Dynamic department table replacing the old `EmployeeDepartment` enum. Departments are managed via admin CRUD endpoints.

| Field     | Type          | Description                               | Required | Relation | Unique |
| --------- | ------------- | ----------------------------------------- | -------- | -------- | ------ |
| id        | string (uuid) | Unique identifier for the department      | Yes      |          | Yes    |
| name      | string        | Department name (e.g. FIELD, OFFICE)      | Yes      |          | Yes    |
| isActive  | boolean       | Whether the department is active          | Yes      |          | No     |
| createdAt | datetime      | Timestamp when the department was created | Yes      |          | No     |

### Employee

| Field                      | Type                 | Description                                                      | Required | Relation                 | Unique |
| -------------------------- | -------------------- | ---------------------------------------------------------------- | -------- | ------------------------ | ------ |
| id                         | int (autoincrement)  | Unique identifier for the employee                               | Yes      |                          | Yes    |
| unique                     | string               | Globally unique identifier for the employee                      | Yes      |                          | Yes    |
| name                       | string               | Employee's full name                                             | Yes      |                          | No     |
| employeeNumber             | string               | Unique employee number                                           | Yes      |                          | Yes    |
| companyEmail               | string               | Company email address (optional; required for account invite)    | No       |                          | Yes    |
| phoneNumber                | string               | Employee phone number                                            | No       |                          | No     |
| supervisorId               | string               | Supervisor's employee id                                         | No       | Employee (self-relation) | No     |
| isHourly                   | boolean              | Whether the employee is hourly                                   | Yes      |                          | No     |
| departmentId               | string (uuid)        | Linked department id                                             | Yes      | Department               | No     |
| workersCompRate            | number               | Workers comp multiplier (e.g. 0.05 = 5%)                         | Yes      |                          | No     |
| annualSalary               | number               | Annual salary                                                    | No       |                          | No     |
| ptoVacationHours           | number               | Number of vacation hours                                         | No       |                          | No     |
| ptoHolidayHours            | number               | Number of holiday hours                                          | No       |                          | No     |
| ptoSickHours               | number               | Number of sick hours                                             | No       |                          | No     |
| ptoPersonalHours           | number               | Number of personal hours                                         | No       |                          | No     |
| ptoVacationDays            | number               | Number of vacation days                                          | No       |                          | No     |
| ptoHolidayDays             | number               | Number of holiday days                                           | No       |                          | No     |
| ptoSickDays                | number               | Number of sick days                                              | No       |                          | No     |
| ptoPersonalDays            | number               | Number of personal days                                          | No       |                          | No     |
| defaultHomeBaseId          | string               | Default home base for the employee                               | No       | HomeBase                 | No     |
| defaultPayClassificationId | string               | Pay classification                                               | No       | PayClassification        | No     |
| defaultBenefitsId          | string               | Employee's default benefits                                      | No       | Benefits                 | No     |
| benefitsAppliedToPto       | boolean              | Whether benefits are applied to PTO                              | No       |                          | No     |
| shiftDiff2nd               | number               | Shift differential for 2nd shift                                 | No       |                          | No     |
| shiftDiff3rd               | number               | Shift differential for 3rd shift                                 | No       |                          | No     |
| additionalHourlyRate       | number               | Optional additional hourly rate applied on top of base pay       | No       |                          | No     |
| isProjectManager           | boolean              | Whether the employee can be assigned as a project manager        | Yes      |                          | No     |
| isWorkspaceOwner           | boolean              | Whether the employee is the workspace owner (only one at a time) | Yes      |                          | No     |
| isActive                   | boolean              | If the employee is currently active                              | Yes      |                          | No     |
| userId                     | string               | Linked BetterAuth user (if invited)                              | No       | user                     | Yes    |
| permissions                | EmployeePermission[] | List of permissions                                              | No       | EmployeePermission       | No     |
| createdAt                  | datetime             | Timestamp when the employee was created                          | Yes      |                          | No     |

### EmployeeInvitation

| Field      | Type          | Description                               | Required | Relation | Unique |
| ---------- | ------------- | ----------------------------------------- | -------- | -------- | ------ |
| id         | string (uuid) | Unique identifier for the invitation      | Yes      |          | Yes    |
| employeeId | int           | Linked employee id                        | Yes      | Employee | Yes    |
| email      | string        | Email address of the invited employee     | Yes      |          | Yes    |
| isActive   | boolean       | If the invitation is currently active     | Yes      |          | No     |
| isRedeemed | boolean       | If the invitation has been redeemed       | Yes      |          | No     |
| createdAt  | datetime      | Timestamp when the invitation was created | Yes      |          | No     |

### EmployeePermission

| Field          | Type          | Description                                        | Required | Relation | Unique |
| -------------- | ------------- | -------------------------------------------------- | -------- | -------- | ------ |
| id             | string (uuid) | Unique identifier for the permission               | Yes      |          | Yes    |
| employeeId     | int           | Linked employee id                                 | Yes      | Employee | Yes    |
| permissionName | string        | Permission name                                    | Yes      |          | No     |
| createdAt      | datetime      | Timestamp when the employee permission was created | Yes      |          | No     |

### Customer

| Field                  | Type                            | Description                                                                    | Required | Relation                      | Unique |
| ---------------------- | ------------------------------- | ------------------------------------------------------------------------------ | -------- | ----------------------------- | ------ |
| id                     | int (autoincrement)             | Unique identifier for the customer                                             | Yes      |                               | Yes    |
| customerNumber         | string                          | Unique 3-digit customer code                                                   | Yes      |                               | Yes    |
| name                   | string                          | Customer name                                                                  | Yes      |                               | No     |
| address                | string                          | Customer address (displayed multi-line)                                        | Yes      |                               | No     |
| isActive               | boolean                         | Whether the customer is active (default true)                                  | Yes      |                               | No     |
| pointOfContactId       | string                          | Linked point of contact id                                                     | No       | CustomerRepresentative        | No     |
| representatives        | CustomerRepresentative[]        | List of representatives                                                        | No       | CustomerRepresentative        | No     |
| spectraRepresentatives | CustomerSpectraRepresentative[] | Internal Spectra employees as T&M email recipients, auto-populated to projects | No       | CustomerSpectraRepresentative | No     |
| createdAt              | datetime                        | Timestamp when the customer was created                                        | Yes      |                               | No     |

### CustomerRepresentative

| Field             | Type                | Description                                            | Required | Relation | Unique |
| ----------------- | ------------------- | ------------------------------------------------------ | -------- | -------- | ------ |
| id                | int (autoincrement) | Unique identifier for the customer representative      | Yes      |          | Yes    |
| customerId        | string              | Linked customer id                                     | Yes      | Customer | Yes    |
| name              | string              | Customer representative name                           | Yes      |          | No     |
| email             | string              | Customer representative email address                  | Yes      |          | No     |
| phoneNumber       | string              | Customer representative phone number                   | Yes      |          | No     |
| canSignTm         | boolean             | Whether the customer representative can sign T&M       | Yes      |          | No     |
| canReceiveTmEmail | boolean             | Whether the representative receives T&M ticket emails  | Yes      |          | No     |
| createdAt         | datetime            | Timestamp when the customer representative was created | Yes      |          | No     |

### CustomerSpectraRepresentative

Internal Spectra employees assigned to a customer as T&M email recipients. When a T&M sheet is created for a project belonging to this customer, these employees' emails are auto-populated as email recipients.

| Field      | Type          | Description                                                      | Required | Relation | Unique                           |
| ---------- | ------------- | ---------------------------------------------------------------- | -------- | -------- | -------------------------------- |
| id         | string (uuid) | Unique identifier for the spectra representative                 | Yes      |          | Yes                              |
| customerId | int           | Linked customer id                                               | Yes      | Customer | @@unique(customerId, employeeId) |
| employeeId | int           | Linked employee id (the Spectra internal representative)         | Yes      | Employee | @@unique(customerId, employeeId) |
| createdAt  | datetime      | Timestamp when the spectra representative assignment was created | Yes      |          | No                               |

### Project

| Field                                     | Type                | Description                                                                                                            | Required | Relation | Unique |
| ----------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------- | -------- | ------ |
| id                                        | int (autoincrement) | Unique identifier for the project                                                                                      | Yes      |          | Yes    |
| name                                      | string              | Project name                                                                                                           | Yes      |          | No     |
| jobNumber                                 | string              | User-provided project job number. Format: {customer code}-{2-digit year}{3-digit sequential number} (e.g., 113-26001). | Yes      |          | Yes    |
| customerId                                | string              | Linked customer id                                                                                                     | Yes      | Customer | Yes    |
| siteAddress                               | string              | Project site address                                                                                                   | No       |          | No     |
| billingAddress                            | string              | Project billing address                                                                                                | No       |          | No     |
| startDate                                 | datetime            | Project start date                                                                                                     | No       |          | No     |
| completionDeadline                        | datetime            | Project completion deadline                                                                                            | No       |          | No     |
| dateCompleted                             | datetime            | Project date completed                                                                                                 | No       |          | No     |
| billingDueDate                            | datetime            | Project billing due date                                                                                               | No       |          | No     |
| invoiceNumbers                            | string[]            | Project invoice numbers                                                                                                | No       |          | No     |
| overhead                                  | string              | Project overhead                                                                                                       | No       |          | No     |
| markup                                    | string              | Project markup                                                                                                         | No       |          | No     |
| projectManagerId                          | int                 | Linked project manager id                                                                                              | No       | Employee | No     |
| estimator                                 | string              | Project estimator                                                                                                      | No       |          | No     |
| dateAwarded                               | datetime            | Project date awarded                                                                                                   | No       |          | No     |
| jobStatus                                 | JobStatus           | Project job status (ACTIVE, COMPLETED, CANCELLED)                                                                      | No       |          | No     |
| customerPoNumber                          | string              | Customer PO number                                                                                                     | No       |          | No     |
| generalContractor                         | string              | General contractor                                                                                                     | No       |          | No     |
| generalContractorJobNumber                | string              | General contractor job number                                                                                          | No       |          | No     |
| generalContractorOfficePhoneNumber        | string              | General contractor office phone number                                                                                 | No       |          | No     |
| generalContractorProjectManager           | string              | General contractor project manager                                                                                     | No       |          | No     |
| generalContractorProjectManagerCellNumber | string              | General contractor project manager cell number                                                                         | No       |          | No     |
| generalContractorSuperIntendent           | string              | General contractor super intendent                                                                                     | No       |          | No     |
| generalContractorSuperIntendentCellNumber | string              | General contractor super intendent cell number                                                                         | No       |          | No     |
| projectBidAmount                          | number              | Project bid amount                                                                                                     | No       |          | No     |
| bidAverageHourlyRate                      | number              | Bid average hourly rate                                                                                                | No       |          | No     |
| bidTotalHours                             | number              | Bid total hours                                                                                                        | No       |          | No     |
| isRecurringBilling                        | boolean             | Whether the project is recurring billing                                                                               | Yes      |          | No     |
| pencilCopyMonthlyDate                     | int                 | Pencil copy monthly date (1-31, dates beyond month length use last day of month)                                       | No       |          | No     |
| invoiceMonthlyDate                        | int                 | Invoice monthly date (1-31, dates beyond month length use last day of month)                                           | No       |          | No     |
| estimateNumber                            | string              | Estimate identifier                                                                                                    | No       |          | No     |
| estimateMaterialAmount                    | number              | Estimated material budget                                                                                              | No       |          | No     |
| estimateSubcontractorAmount               | number              | Estimated subcontractor budget                                                                                         | No       |          | No     |
| estimateRentalAmount                      | number              | Estimated rental budget                                                                                                | No       |          | No     |
| estimateToolsGeneralAmount                | number              | Estimated tools & general expenses budget                                                                              | No       |          | No     |
| isCompleted                               | boolean             | Whether the project is completed                                                                                       | Yes      |          | No     |
| dateClosed                                | datetime            | Date when project was sent to billing                                                                                  | No       |          | No     |
| createdAt                                 | datetime            | Timestamp when the project was created                                                                                 | Yes      |          | No     |

### BillingEntry

| Field                   | Type          | Description                                  | Required | Relation | Unique |
| ----------------------- | ------------- | -------------------------------------------- | -------- | -------- | ------ |
| id                      | string (uuid) | Unique identifier for the billing log        | Yes      |          | Yes    |
| projectId               | int           | Linked project id                            | Yes      | Project  | Yes    |
| stage                   | BillingStage  | Billing stage (PENCIL_COPY or FINAL_INVOICE) | Yes      |          | No     |
| amountBilled            | number        | Billing amount                               | Yes      |          | No     |
| amountReceived          | number        | Amount received                              | No       |          | No     |
| dateBilled              | datetime      | Date billed                                  | Yes      |          | No     |
| dateReceived            | datetime      | Date received                                | No       |          | No     |
| quickbooksInvoiceNumber | string        | QuickBooks invoice number                    | No       |          | No     |
| notes                   | string        | Billing notes                                | No       |          | No     |
| createdAt               | datetime      | Timestamp when the billing log was created   | Yes      |          | No     |

### CommittedCostEntry

| Field                     | Type          | Description                                         | Required | Relation | Unique |
| ------------------------- | ------------- | --------------------------------------------------- | -------- | -------- | ------ |
| id                        | string (uuid) | Unique identifier for the committed cost log        | Yes      |          | Yes    |
| projectId                 | int           | Linked project id                                   | Yes      | Project  | Yes    |
| vendorName                | string        | Vendor name                                         | Yes      |          | No     |
| description               | string        | Description of the committed scope / PO             | No       |          | No     |
| poNumber                  | string        | Purchase order number                               | No       |          | No     |
| poAmount                  | number        | Purchase order amount                               | No       |          | No     |
| amountInvoiced            | number        | Total amount invoiced against the committed cost    | No       |          | No     |
| poDate                    | datetime      | Purchase order date                                 | No       |          | No     |
| w9Url                     | string        | URL of the W9 document                              | No       |          | No     |
| coiUrl                    | string        | URL of the COI document                             | No       |          | No     |
| subcontractorAgreementUrl | string        | URL of the subcontractor agreement document         | No       |          | No     |
| retainagePercentage       | number        | Retainage percentage                                | Yes      |          | No     |
| retainedAmount            | number        | Retained amount                                     | Yes      |          | No     |
| costType                  | string        | Cost type: "MATERIAL" or "SUBCONTRACTOR"            | No       |          | No     |
| createdAt                 | datetime      | Timestamp when the committed cost entry was created | Yes      |          | No     |

### VendorInvoice

| Field                | Type          | Description                                   | Required | Relation           | Unique |
| -------------------- | ------------- | --------------------------------------------- | -------- | ------------------ | ------ |
| id                   | string (uuid) | Unique identifier for the vendor invoice      | Yes      |                    | Yes    |
| committedCostEntryId | string        | Linked committed cost entry id                | Yes      | CommittedCostEntry | Yes    |
| invoiceNumber        | number        | Invoice number                                | Yes      |                    | No     |
| invoiceDate          | datetime      | Invoice date                                  | Yes      |                    | No     |
| invoiceAmount        | number        | Invoice amount                                | Yes      |                    | No     |
| invoiceUrl           | string        | URL of the invoice document                   | No       |                    | No     |
| isPaid               | boolean       | Whether the vendor invoice is paid            | Yes      |                    | No     |
| paidAmount           | number        | Amount paid                                   | No       |                    | No     |
| paidDate             | datetime      | Date paid                                     | No       |                    | No     |
| invoiceDueDate       | datetime      | Invoice due date                              | No       |                    | No     |
| createdAt            | datetime      | Timestamp when the vendor invoice was created | Yes      |                    | No     |

### ChangeOrderEntry

| Field               | Type          | Description                                       | Required | Relation | Unique |
| ------------------- | ------------- | ------------------------------------------------- | -------- | -------- | ------ |
| id                  | string (uuid) | Unique identifier for the change order log        | Yes      |          | Yes    |
| projectId           | int           | Linked project id                                 | Yes      | Project  | Yes    |
| amount              | number        | Change order amount                               | No       |          | No     |
| isApproved          | boolean       | Whether the change order is approved              | Yes      |          | No     |
| description         | string        | Change order description                          | No       |          | No     |
| laborHours          | number        | Labor hours                                       | No       |          | No     |
| laborDollarValue    | number        | Labor dollar value                                | No       |          | No     |
| averageHourlyRate   | number        | Average hourly rate                               | No       |          | No     |
| materialAmount      | number        | Material cost amount                              | No       |          | No     |
| subcontractorAmount | number        | Subcontractor cost amount                         | No       |          | No     |
| rentalAmount        | number        | Rental cost amount                                | No       |          | No     |
| toolsGeneralAmount  | number        | Tools & general expenses amount                   | No       |          | No     |
| dateCompleted       | datetime      | Date completed                                    | No       |          | No     |
| createdAt           | datetime      | Timestamp when the change order entry was created | Yes      |          | No     |

### HomeBase

| Field     | Type          | Description                              | Required | Relation | Unique |
| --------- | ------------- | ---------------------------------------- | -------- | -------- | ------ |
| id        | string (uuid) | Unique identifier for the home base      | Yes      |          | Yes    |
| title     | string        | Home base name                           | Yes      |          | No     |
| isActive  | boolean       | Whether the home base is active          | Yes      |          | No     |
| createdAt | datetime      | Timestamp when the home base was created | Yes      |          | No     |

### PayClassification

| Field      | Type          | Description                                       | Required | Relation | Unique |
| ---------- | ------------- | ------------------------------------------------- | -------- | -------- | ------ |
| id         | string (uuid) | Unique identifier for the pay classification      | Yes      |          | Yes    |
| homeBaseId | string        | Linked home base id                               | Yes      | HomeBase | No     |
| title      | string        | Pay classification title                          | Yes      |          | No     |
| isSalary   | boolean       | Whether the pay classification is a salary        | Yes      |          | No     |
| hourlyRate | number        | Hourly rate for the pay classification            | Yes      |          | No     |
| isActive   | boolean       | Whether the pay classification is active          | Yes      |          | No     |
| createdAt  | datetime      | Timestamp when the pay classification was created | Yes      |          | No     |

### Benefits

| Field     | Type          | Description                             | Required | Relation | Unique |
| --------- | ------------- | --------------------------------------- | -------- | -------- | ------ |
| id        | string (uuid) | Unique identifier for the benefits      | Yes      |          | Yes    |
| title     | string        | Benefits title                          | Yes      |          | No     |
| isActive  | boolean       | Whether the benefits are active         | Yes      |          | No     |
| createdAt | datetime      | Timestamp when the benefits was created | Yes      |          | No     |

### BenefitLineItem

| Field       | Type          | Description                                      | Required | Relation | Unique |
| ----------- | ------------- | ------------------------------------------------ | -------- | -------- | ------ |
| id          | string (uuid) | Unique identifier for the benefit line item      | Yes      |          | Yes    |
| benefitId   | string        | Linked benefit id                                | Yes      | Benefits | No     |
| title       | string        | Benefit line item title                          | Yes      |          | No     |
| isDeduction | boolean       | Whether the benefit line item is a deduction     | Yes      |          | No     |
| isHourly    | boolean       | Whether the benefit line item is hourly          | Yes      |          | No     |
| hourlyRate  | number        | Hourly rate for the benefit line item            | No       |          | No     |
| percentage  | number        | Percentage for the benefit line item             | No       |          | No     |
| createdAt   | datetime      | Timestamp when the benefit line item was created | Yes      |          | No     |

**Benefit calculation:** Hourly benefits use `rate × totalHours`. Percentage-based benefits compute against actual gross earnings with OT/DT multipliers: `(percentage / 100) × ((stHours × hourlyRate) + (otHours × hourlyRate × 1.5) + (dtHours × hourlyRate × 2))`. If the employee has `benefitsAppliedToPto = true`, PTO hours are included in the calculation at the straight-time rate.

### JobStatus

Enum for the project job status:

{
"ACTIVE": "Active",
"COMPLETED": "Completed",
"CANCELLED": "Cancelled"
}

### BillingStage

Enum for the billing entry stage:

{
"PENCIL_COPY": "Pencil Copy",
"FINAL_INVOICE": "Final Invoice"
}

### Weekday

Enum for the day of the week:

{
"MONDAY": "Monday",
"TUESDAY": "Tuesday",
"WEDNESDAY": "Wednesday",
"THURSDAY": "Thursday",
"FRIDAY": "Friday",
"SATURDAY": "Saturday",
"SUNDAY": "Sunday"
}

### Shift

Enum for the shift number:
{
"FIRST": "1st Shift",
"SECOND": "2nd Shift",
"THIRD": "3rd Shift"
}

### TimeEntryStatus

Enum for the status of the time entry:
{
"PENDING": "Pending",
"SENT_TO_SUPERVISOR": "Sent to Supervisor",
"UNDER_REVIEW_BY_SUPERVISOR": "Under review by Supervisor",
"APPROVED_BY_SUPERVISOR": "Approved by Supervisor",
"SENT_TO_PAYROLL": "Sent to Payroll",
"UNDER_REVIEW_BY_PAYROLL": "Under review by Payroll",
"APPROVED_BY_PAYROLL": "Approved by Payroll"
}

### TimeEntry

| Field                | Type            | Description                                                                   | Required | Relation          | Unique |
| -------------------- | --------------- | ----------------------------------------------------------------------------- | -------- | ----------------- | ------ |
| id                   | string (uuid)   | Unique identifier for the time log                                            | Yes      |                   | Yes    |
| projectId            | int             | Linked project id (nullable for PTO entries without a project)                | No       | Project           | No     |
| employeeId           | int             | Linked employee id                                                            | Yes      | Employee          | No     |
| date                 | datetime        | Date of the time log                                                          | Yes      |                   | No     |
| weekday              | Weekday         | Day of the week                                                               | Yes      |                   | No     |
| shift                | Shift           | Shift of the time log                                                         | Yes      |                   | No     |
| standardTimeHours    | number          | Hours worked                                                                  | Yes      |                   | No     |
| overtimeHours        | number          | Overtime hours worked                                                         | Yes      |                   | No     |
| doubleTimeHours      | number          | Double time hours worked                                                      | Yes      |                   | No     |
| ptoVacationHours     | number          | PTO vacation hours worked                                                     | Yes      |                   | No     |
| ptoHolidayHours      | number          | PTO holiday hours worked                                                      | Yes      |                   | No     |
| ptoSickHours         | number          | PTO sick hours worked                                                         | Yes      |                   | No     |
| ptoPersonalHours     | number          | PTO personal hours worked                                                     | Yes      |                   | No     |
| status               | TimeEntryStatus | Status of the time entry                                                      | Yes      |                   | No     |
| homeBaseId           | string          | Home base applied to this entry (admin-only, defaults from employee)          | No       | HomeBase          | No     |
| payClassificationId  | string          | Pay classification applied to this entry (admin-only, defaults from employee) | No       | PayClassification | No     |
| benefitsId           | string          | Benefits package applied to this entry (admin-only, defaults from employee)   | No       | Benefits          | No     |
| additionalHourlyRate | number          | Snapshotted additional hourly rate from employee at entry creation            | No       |                   | No     |
| payrollRunId         | string          | Linked payroll run that processed this entry                                  | No       | PayrollRun        | No     |
| createdAt            | datetime        | Timestamp when the time log was created                                       | Yes      |                   | No     |

#### Time Entry Field Visibility

Time entry fields are categorized by visibility level:

- **Standard fields** (visible to all users): employee, project, date, weekday, shift, standardTimeHours, overtimeHours, doubleTimeHours, PTO hours
- **Admin-only fields** (visible to supervisors and users with `payroll` permission only): homeBaseId, payClassificationId, benefitsId, additionalHourlyRate, payrollRunId

API responses for GET /api/time omit admin-only fields unless the requesting user is the entry creator's supervisor or has the `payroll` permission.

Admin-only fields are displayed as editable dropdowns in the following views:

- **Web time entry page** (`/time`): users with management/payroll permissions can view and edit homeBase, payClassification, and benefits per row. Foremen and other field users do not see these columns.
- **Time sheet approval detail page** (`/approvals/time-sheet/[id]`): Supervisors and payroll users can view and edit homeBase and payClassification per row. Pay classifications are filtered by the selected home base. The additionalHourlyRate column is read-only (editable on employee profile only).
- **Payroll pending review** (`/payroll`): Shows homeBase and payClassification columns in the pending entries table (read-only display).
- These columns are visually distinguished with an amber background to indicate they are admin-only.

**Additional Hourly Rate visibility**: Payroll users see the column for all employees. Supervisors/PMs see the column for all employees except other supervisors/PMs (they can only see their own rate). Foremen cannot see the column at all.

**Payroll field persistence**: When time entries are created, homeBaseId, payClassificationId, benefitsId, and additionalHourlyRate are snapshotted from the employee's defaults. These values are preserved through the full approval cycle — when timesheets are rejected and resubmitted, the backend carries over payroll fields from deleted entries to their replacements (matched by employee + date + project). Only supervisors and payroll users can explicitly modify these fields.

#### Weekend Hour Type Expectations

Saturday and Sunday follow different hour type norms than weekdays:

| Day      | Expected Hour Types                               |
| -------- | ------------------------------------------------- |
| Mon–Fri  | standardTimeHours, overtimeHours, doubleTimeHours |
| Saturday | overtimeHours, doubleTimeHours (no standard time) |
| Sunday   | doubleTimeHours only                              |

These are not hard validation errors — the system accepts the entries but flags them during the time sheet confirmation step (see Time Sheet Submission Confirmation in Logic section).

### MaterialEntry

| Field                       | Type          | Description                                                          | Required | Relation           | Unique |
| --------------------------- | ------------- | -------------------------------------------------------------------- | -------- | ------------------ | ------ |
| id                          | string (uuid) | Unique identifier for the material entry                             | Yes      |                    | Yes    |
| projectId                   | int           | Linked project id (optional — expenses may not be tied to a project) | No       | Project            | No     |
| employeeId                  | int           | Linked employee id (optional)                                        | No       | Employee           | No     |
| receiptUrl                  | string        | URL of the receipt document                                          | No       |                    | No     |
| date                        | datetime      | Date of the material expense                                         | Yes      |                    | No     |
| vendor                      | string        | Vendor name                                                          | Yes      |                    | No     |
| amount                      | number        | Expense amount                                                       | Yes      |                    | No     |
| poNumber                    | string        | Purchase order number                                                | No       |                    | No     |
| description                 | string        | Description of the material expense                                  | No       |                    | No     |
| committedCostEntryId        | string        | Linked committed cost entry id                                       | No       | CommittedCostEntry | No     |
| isSentToAccountsPayable     | boolean       | Whether the entry has been sent to accounts payable                  | Yes      |                    | No     |
| isApprovedByAccountsPayable | boolean       | Whether the entry has been approved by accounts payable              | Yes      |                    | No     |
| isDraft                     | boolean       | Whether the entry is a draft (not yet finalized)                     | Yes      |                    | No     |
| createdByUserId             | string        | User who created the entry                                           | Yes      | user               | No     |
| createdAt                   | datetime      | Timestamp when the material entry was created                        | Yes      |                    | No     |

### RentalEntry

| Field                       | Type          | Description                                             | Required | Relation           | Unique |
| --------------------------- | ------------- | ------------------------------------------------------- | -------- | ------------------ | ------ |
| id                          | string (uuid) | Unique identifier for the rental entry                  | Yes      |                    | Yes    |
| projectId                   | int           | Linked project id                                       | Yes      | Project            | No     |
| employeeId                  | int           | Linked employee id (optional)                           | No       | Employee           | No     |
| receiptUrl                  | string        | URL of the receipt document                             | No       |                    | No     |
| date                        | datetime      | Date of the rental expense                              | Yes      |                    | No     |
| vendor                      | string        | Vendor name                                             | Yes      |                    | No     |
| amount                      | number        | Expense amount                                          | Yes      |                    | No     |
| poNumber                    | string        | Purchase order number                                   | No       |                    | No     |
| description                 | string        | Description of the rental expense                       | No       |                    | No     |
| committedCostEntryId        | string        | Linked committed cost entry id                          | No       | CommittedCostEntry | No     |
| isSentToAccountsPayable     | boolean       | Whether the entry has been sent to accounts payable     | Yes      |                    | No     |
| isApprovedByAccountsPayable | boolean       | Whether the entry has been approved by accounts payable | Yes      |                    | No     |
| createdByUserId             | string        | User who created the entry                              | Yes      | user               | No     |
| createdAt                   | datetime      | Timestamp when the rental entry was created             | Yes      |                    | No     |

### ToolsGeneralExpenseEntry

| Field                       | Type          | Description                                             | Required | Relation | Unique |
| --------------------------- | ------------- | ------------------------------------------------------- | -------- | -------- | ------ |
| id                          | string (uuid) | Unique identifier for the tools & general expense entry | Yes      |          | Yes    |
| projectId                   | int           | Linked project id                                       | Yes      | Project  | No     |
| employeeId                  | int           | Linked employee id (optional)                           | No       | Employee | No     |
| receiptUrl                  | string        | URL of the receipt document                             | No       |          | No     |
| date                        | datetime      | Date of the expense                                     | Yes      |          | No     |
| vendor                      | string        | Vendor name                                             | Yes      |          | No     |
| amount                      | number        | Expense amount                                          | Yes      |          | No     |
| poNumber                    | string        | Purchase order number                                   | No       |          | No     |
| description                 | string        | Description of the expense                              | No       |          | No     |
| isSentToAccountsPayable     | boolean       | Whether the entry has been sent to accounts payable     | Yes      |          | No     |
| isApprovedByAccountsPayable | boolean       | Whether the entry has been approved by accounts payable | Yes      |          | No     |
| createdByUserId             | string        | User who created the entry                              | Yes      | user     | No     |
| createdAt                   | datetime      | Timestamp when the entry was created                    | Yes      |          | No     |

### SubcontractorEntry

| Field                       | Type          | Description                                             | Required | Relation           | Unique |
| --------------------------- | ------------- | ------------------------------------------------------- | -------- | ------------------ | ------ |
| id                          | string (uuid) | Unique identifier for the subcontractor entry           | Yes      |                    | Yes    |
| projectId                   | int           | Linked project id                                       | Yes      | Project            | No     |
| employeeId                  | int           | Linked employee id (optional)                           | No       | Employee           | No     |
| subcontractorName           | string        | Subcontractor name                                      | Yes      |                    | No     |
| amount                      | number        | Expense amount                                          | Yes      |                    | No     |
| poNumber                    | string        | Purchase order number                                   | No       |                    | No     |
| description                 | string        | Description of the subcontractor expense                | No       |                    | No     |
| receiptUrl                  | string        | URL of the receipt document                             | No       |                    | No     |
| committedCostEntryId        | string        | Linked committed cost entry id                          | No       | CommittedCostEntry | No     |
| isSentToAccountsPayable     | boolean       | Whether the entry has been sent to accounts payable     | Yes      |                    | No     |
| isApprovedByAccountsPayable | boolean       | Whether the entry has been approved by accounts payable | Yes      |                    | No     |
| createdByUserId             | string        | User who created the entry                              | Yes      | user               | No     |
| createdAt                   | datetime      | Timestamp when the subcontractor entry was created      | Yes      |                    | No     |

### ProjectTmRecipient

Per-project T&M email recipients.

| Field     | Type          | Description                              | Required | Relation | Unique |
| --------- | ------------- | ---------------------------------------- | -------- | -------- | ------ |
| id        | string (uuid) | Unique identifier for the T&M recipient  | Yes      |          | Yes    |
| projectId | int           | Linked project id                        | Yes      | Project  | No     |
| email     | string        | Recipient email address                  | Yes      |          | No     |
| name      | string        | Recipient name                           | No       |          | No     |
| createdAt | datetime      | Timestamp when the recipient was created | Yes      |          | No     |

### DailyLogEntry

| Field           | Type                    | Description                                    | Required | Relation              | Unique |
| --------------- | ----------------------- | ---------------------------------------------- | -------- | --------------------- | ------ |
| id              | string (uuid)           | Unique identifier for the daily log entry      | Yes      |                       | Yes    |
| projectId       | int                     | Linked project id                              | Yes      | Project               | No     |
| employeeId      | int                     | Linked employee id                             | Yes      | Employee              | No     |
| date            | datetime                | Date of the daily log entry                    | Yes      |                       | No     |
| weekday         | Weekday                 | Day of the week                                | Yes      |                       | No     |
| weather         | string                  | Weather of the day                             | No       |                       | No     |
| temperature     | string                  | Temperature of the day                         | No       |                       | No     |
| projectDelays   | string                  | Project delays                                 | No       |                       | No     |
| subcontractors  | SubcontractorLogEntry[] | List of subcontractor log entries              | No       | SubcontractorLogEntry | No     |
| notes           | string                  | Daily log notes                                | No       |                       | No     |
| pictureUrls     | string[]                | List of picture URLs                           | No       |                       | No     |
| crewDescription | string                  | Description of crew/manpower on site           | No       |                       | No     |
| crewSize        | int                     | Number of crew members on site                 | No       |                       | No     |
| createdAt       | datetime                | Timestamp when the daily log entry was created | Yes      |                       | No     |

### SubcontractorLogEntry

| Field           | Type          | Description                                            | Required | Relation      | Unique |
| --------------- | ------------- | ------------------------------------------------------ | -------- | ------------- | ------ |
| id              | string (uuid) | Unique identifier for the subcontractor log entry      | Yes      |               | Yes    |
| dailyLogEntryId | string        | Linked daily log entry id                              | Yes      | DailyLogEntry | No     |
| name            | string        | Subcontractor name                                     | Yes      |               | No     |
| crewSize        | int           | Crew size (number of subcontractor workers on site)    | No       |               | No     |
| hours           | number        | Subcontractor hours (legacy compatibility)             | No       |               | No     |
| createdAt       | datetime      | Timestamp when the subcontractor log entry was created | Yes      |               | No     |

### TmSheet

| Field                             | Type                | Description                                                          | Required | Relation | Unique |
| --------------------------------- | ------------------- | -------------------------------------------------------------------- | -------- | -------- | ------ |
| id                                | string (uuid)       | Unique identifier for the T&M sheet                                  | Yes      |          | Yes    |
| projectId                         | int                 | Linked project id                                                    | Yes      | Project  | No     |
| tmNumber                          | int (autoincrement) | Number for the T&M sheet                                             | Yes      |          | Yes    |
| tmSheetUrl                        | string              | URL of the T&M sheet document                                        | No       |          | No     |
| description                       | string              | Description of the T&M sheet                                         | No       |          | No     |
| pictureUrls                       | string[]            | List of picture URLs (legacy, for backward compat)                   | No       |          | No     |
| laborPhotos                       | string[]            | Photos attached to the labor section                                 | No       |          | No     |
| materialPhotos                    | string[]            | Invoices attached to the materials section                           | No       |          | No     |
| equipmentPhotos                   | string[]            | Invoices attached to the equipment section                           | No       |          | No     |
| subcontractorPhotos               | string[]            | Invoices attached to the subcontractor section                       | No       |          | No     |
| otherPhotos                       | string[]            | Invoices attached to the other section                               | No       |          | No     |
| customerRepresentativeName        | string              | Name of the customer representative who signed the T&M sheet         | No       |          | No     |
| customerRepresentativeEmail       | string              | Email of the customer representative who signed the T&M sheet        | No       |          | No     |
| customerRepresentativePhoneNumber | string              | Phone number of the customer representative who signed the T&M sheet | No       |          | No     |
| signatureUrl                      | string              | URL of the customer representative's signature image                 | No       |          | No     |
| signerName                        | string              | Name displayed above the signature line                              | No       |          | No     |
| isDraft                           | boolean             | Whether the T&M sheet is a draft (skips PDF/email on creation)       | Yes      |          | No     |
| emailRecipients                   | string[]            | List of email recipients for the T&M sheet                           | No       |          | No     |
| createdAt                         | datetime            | Timestamp when the T&M sheet was created                             | Yes      |          | No     |

### TmEmployeeEntry

| Field             | Type          | Description                                       | Required | Relation | Unique |
| ----------------- | ------------- | ------------------------------------------------- | -------- | -------- | ------ |
| id                | string (uuid) | Unique identifier for the T&M employee entry      | Yes      |          | Yes    |
| tmSheetId         | string        | Linked T&M sheet id                               | Yes      | TmSheet  | No     |
| employeeId        | int           | Linked employee id                                | Yes      | Employee | No     |
| date              | datetime      | Date of the T&M sheet                             | Yes      |          | No     |
| straightTimeHours | number        | Straight time hours worked                        | Yes      |          | No     |
| overtimeHours     | number        | Overtime hours worked                             | Yes      |          | No     |
| doubleTimeHours   | number        | Double time hours worked                          | Yes      |          | No     |
| createdAt         | datetime      | Timestamp when the T&M employee entry was created | Yes      |          | No     |

### TmEquipmentEntry

| Field     | Type          | Description                                        | Required | Relation | Unique |
| --------- | ------------- | -------------------------------------------------- | -------- | -------- | ------ |
| id        | string (uuid) | Unique identifier for the T&M equipment entry      | Yes      |          | Yes    |
| tmSheetId | string        | Linked T&M sheet id                                | Yes      | TmSheet  | No     |
| equipment | string        | Equipment name                                     | Yes      |          | No     |
| date      | datetime      | Date of the T&M sheet                              | Yes      |          | No     |
| quantity  | int           | Number of pieces of equipment                      | Yes      |          | No     |
| createdAt | datetime      | Timestamp when the T&M equipment entry was created | Yes      |          | No     |

### TmMaterialEntry

| Field         | Type          | Description                                       | Required | Relation | Unique |
| ------------- | ------------- | ------------------------------------------------- | -------- | -------- | ------ |
| id            | string (uuid) | Unique identifier for the T&M material entry      | Yes      |          | Yes    |
| tmSheetId     | string        | Linked T&M sheet id                               | Yes      | TmSheet  | No     |
| material      | string        | Material name                                     | Yes      |          | No     |
| date          | datetime      | Date of the material use                          | Yes      |          | No     |
| unitOfMeasure | string        | Unit of measure (e.g., ft, pcs, lbs)              | No       |          | No     |
| quantity      | int           | Quantity of material                              | Yes      |          | No     |
| createdAt     | datetime      | Timestamp when the T&M material entry was created | Yes      |          | No     |

### TmSubcontractorEntry

| Field         | Type          | Description                                            | Required | Relation | Unique |
| ------------- | ------------- | ------------------------------------------------------ | -------- | -------- | ------ |
| id            | string (uuid) | Unique identifier for the T&M subcontractor entry      | Yes      |          | Yes    |
| tmSheetId     | string        | Linked T&M sheet id                                    | Yes      | TmSheet  | No     |
| subcontractor | string        | Subcontractor name                                     | Yes      |          | No     |
| hours         | number        | Hours worked                                           | No       |          | No     |
| date          | datetime      | Date of the T&M sheet                                  | Yes      |          | No     |
| createdAt     | datetime      | Timestamp when the T&M subcontractor entry was created | Yes      |          | No     |

### Equipment

Admin-managed equipment catalog for T&M sheets. Equipment names can be selected from this list or entered freeform for rentals.

| Field       | Type          | Description                              | Required | Relation | Unique |
| ----------- | ------------- | ---------------------------------------- | -------- | -------- | ------ |
| id          | string (uuid) | Unique identifier for the equipment      | Yes      |          | Yes    |
| name        | string        | Equipment name                           | Yes      |          | No     |
| type        | string        | Equipment type/category                  | No       |          | No     |
| description | string        | Equipment description                    | No       |          | No     |
| isActive    | boolean       | Whether the equipment is active          | Yes      |          | No     |
| createdAt   | datetime      | Timestamp when the equipment was created | Yes      |          | No     |

### AdminSetting

| Field     | Type     | Description                                     | Required | Relation | Unique |
| --------- | -------- | ----------------------------------------------- | -------- | -------- | ------ |
| key       | string   | Setting key (e.g., tm_default_email_recipients) | Yes      |          | Yes    |
| value     | json     | Setting value                                   | Yes      |          | No     |
| updatedAt | datetime | Timestamp of last update                        | Yes      |          | No     |

### PayrollRun

Represents a single payroll execution for a specific week. All time entries for that week are linked back to this record via payrollRunId once processed.

| Field          | Type          | Description                              | Required | Relation | Unique |
| -------------- | ------------- | ---------------------------------------- | -------- | -------- | ------ |
| id             | string (uuid) | Unique identifier for the payroll run    | Yes      |          | Yes    |
| weekEndingDate | datetime      | The Sunday ending the pay week (Mon–Sun) | Yes      |          | Yes    |
| runDate        | datetime      | Timestamp when payroll was executed      | Yes      |          | No     |
| runByUserId    | string        | User who executed the payroll run        | Yes      | user     | No     |
| isLocked       | boolean       | Whether the payroll run is finalized     | Yes      |          | No     |
| payrollTaxRate | number        | Payroll tax rate (e.g. 0.0765 = 7.65%)   | Yes      |          | No     |
| createdAt      | datetime      | Timestamp when the record was created    | Yes      |          | No     |

### PayrollEntry

One record per employee per PayrollRun. Freezes the employee's rate, hours, and all calculated costs so that future rate or benefit changes do not alter historical payroll records. PTO hours are tracked separately so they can be paid at the regular rate and optionally have benefits applied.

| Field                  | Type          | Description                                                                                                                | Required | Relation   | Unique |
| ---------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- | ---------- | ------ |
| id                     | string (uuid) | Unique identifier for the payroll entry                                                                                    | Yes      |            | Yes    |
| payrollRunId           | string        | Linked payroll run                                                                                                         | Yes      | PayrollRun | No     |
| employeeId             | int           | Linked employee                                                                                                            | Yes      | Employee   | No     |
| homeBaseTitle          | string        | Frozen home base title at time of run                                                                                      | Yes      |            | No     |
| payClassificationTitle | string        | Frozen pay classification title at time of run                                                                             | Yes      |            | No     |
| hourlyRate             | number        | Frozen hourly rate at time of run                                                                                          | Yes      |            | No     |
| totalStHours           | number        | Total straight time hours for the week                                                                                     | Yes      |            | No     |
| totalOtHours           | number        | Total overtime hours for the week                                                                                          | Yes      |            | No     |
| totalDtHours           | number        | Total double time hours for the week                                                                                       | Yes      |            | No     |
| ptoVacationHours       | number        | Total PTO vacation hours for the week                                                                                      | Yes      |            | No     |
| ptoHolidayHours        | number        | Total PTO holiday hours for the week                                                                                       | Yes      |            | No     |
| ptoSickHours           | number        | Total PTO sick hours for the week                                                                                          | Yes      |            | No     |
| ptoPersonalHours       | number        | Total PTO personal hours for the week                                                                                      | Yes      |            | No     |
| totalLaborCost         | number        | Calculated labor cost: (ST × rate) + (OT × rate × 1.5) + (DT × rate × 2)                                                   | Yes      |            | No     |
| totalPtoCost           | number        | Calculated PTO cost: total PTO hours × hourly rate                                                                         | Yes      |            | No     |
| totalBenefitsCost      | number        | Calculated total employer-paid benefits cost                                                                               | Yes      |            | No     |
| totalDeductionsCost    | number        | Calculated total employee deductions                                                                                       | Yes      |            | No     |
| additionalPay          | number        | Calculated additional pay: additionalHourlyRate × total hours (flat rate, all hours incl PTO)                              | Yes      |            | No     |
| payrollTaxAmount       | number        | Calculated payroll tax amount (includes additional pay)                                                                    | Yes      |            | No     |
| benefitsAppliedToPto   | boolean       | Frozen flag: whether benefits were applied to PTO hours for this employee                                                  | Yes      |            | No     |
| qbAccountNumber        | string        | Overridable QB account number for gross pay (snapshotted from department mapping at run time, can be overridden per-entry) | No       |            | No     |
| createdAt              | datetime      | Timestamp when the record was created                                                                                      | Yes      |            | No     |

Unique constraint on (payrollRunId, employeeId).

### PayrollBenefitSnapshot

One record per benefit line item per PayrollEntry. Freezes each benefit/deduction calculation so the exact breakdown is preserved.

| Field             | Type          | Description                                             | Required | Relation     | Unique |
| ----------------- | ------------- | ------------------------------------------------------- | -------- | ------------ | ------ |
| id                | string (uuid) | Unique identifier for the snapshot                      | Yes      |              | Yes    |
| payrollEntryId    | string        | Linked payroll entry                                    | Yes      | PayrollEntry | No     |
| benefitLineItemId | string        | Original benefit line item id (for reference)           | No       |              | No     |
| title             | string        | Frozen benefit line item title                          | Yes      |              | No     |
| isDeduction       | boolean       | Whether this is an employee deduction                   | Yes      |              | No     |
| isHourly          | boolean       | Whether this was calculated as a per-hour dollar amount | Yes      |              | No     |
| rate              | number        | Frozen rate (dollar per hour or percentage)             | Yes      |              | No     |
| totalHoursApplied | number        | Total hours the rate was applied to                     | Yes      |              | No     |
| calculatedAmount  | number        | Final calculated dollar amount                          | Yes      |              | No     |
| createdAt         | datetime      | Timestamp when the record was created                   | Yes      |              | No     |

### QbAccountMapping

Maps departments to QuickBooks account numbers for journal entry CSV export. Each department has 4 account types (Gross Pay, Benefits, Payroll Tax, Workers Comp).

| Field         | Type          | Description                                       | Required | Relation   | Unique                   |
| ------------- | ------------- | ------------------------------------------------- | -------- | ---------- | ------------------------ |
| id            | string (uuid) | Unique identifier                                 | Yes      |            | Yes                      |
| departmentId  | string (uuid) | Linked department id                              | Yes      | Department | Unique with accountType  |
| accountType   | QbAccountType | GROSS_PAY, BENEFITS, PAYROLL_TAX, or WORKERS_COMP | Yes      |            | Unique with departmentId |
| accountNumber | string        | QuickBooks account number                         | Yes      |            | No                       |
| createdAt     | datetime      | Timestamp when the record was created             | Yes      |            | No                       |
| updatedAt     | datetime      | Timestamp when the record was updated             | Yes      |            | No                       |

### AlertType

Enum for the type of alert:

{
"VENDOR_INVOICE_DUE": "Vendor Invoice Due",
"NEW_CUSTOMER_CREATED": "New Customer Created",
"NEW_PROJECT_CREATED": "New Project Created",
"TIME_ENTRY_APPROVAL_REQUIRED": "Time Entry Approval Required",
"EXPENSE_ENTRY_APPROVAL_REQUIRED": "Expense Entry Approval Required",
"REMINDER_DUE": "Reminder Due",
"PENCIL_COPY_DUE": "Pencil Copy Due",
"FINAL_INVOICE_DUE": "Final Invoice Due",
"RECURRING_BILLING_REMINDER": "Recurring Billing Reminder",
"PROJECT_COMPLETED": "Project Completed"
}

### AlertStatus

Enum for the status of an alert:

{
"ACTIVE": "Active",
"ARCHIVED": "Archived",
"TRASHED": "Trashed"
}

### Alert

Alerts use a shared model with an AlertRecipient join table instead of a direct userId. Alerts have a status field (ACTIVE, ARCHIVED, TRASHED) instead of isRead.

| Field            | Type          | Description                                      | Required | Relation | Unique |
| ---------------- | ------------- | ------------------------------------------------ | -------- | -------- | ------ |
| id               | string (uuid) | Unique identifier for the alert                  | Yes      |          | Yes    |
| type             | AlertType     | Type of alert                                    | Yes      |          | No     |
| title            | string        | Alert title                                      | Yes      |          | No     |
| message          | string        | Alert message                                    | Yes      |          | No     |
| data             | object        | Alert data                                       | No       |          | No     |
| linkUrl          | string        | URL to navigate to when alert is clicked         | No       |          | No     |
| linkedApprovalId | string        | Linked approval id (for approval-related alerts) | No       |          | No     |
| status           | AlertStatus   | Alert status (ACTIVE, ARCHIVED, TRASHED)         | Yes      |          | No     |
| archivedByUserId | string        | User who archived the alert                      | No       | user     | No     |
| archivedAt       | datetime      | Timestamp when the alert was archived            | No       |          | No     |
| createdAt        | datetime      | Timestamp when the alert was created             | Yes      |          | No     |

### AlertRecipient

Join table linking alerts to their recipient users.

| Field   | Type          | Description                               | Required | Relation | Unique |
| ------- | ------------- | ----------------------------------------- | -------- | -------- | ------ |
| id      | string (uuid) | Unique identifier for the alert recipient | Yes      |          | Yes    |
| alertId | string        | Linked alert id                           | Yes      | Alert    | No     |
| userId  | string        | Linked BetterAuth user id                 | Yes      | user     | No     |

### Reminder

| Field        | Type          | Description                             | Required | Relation | Unique |
| ------------ | ------------- | --------------------------------------- | -------- | -------- | ------ |
| id           | string (uuid) | Unique identifier for the reminder      | Yes      |          | Yes    |
| projectId    | int           | Linked project id                       | Yes      | Project  | No     |
| title        | string        | Reminder title                          | Yes      |          | No     |
| message      | string        | Reminder message                        | No       |          | No     |
| reminderDate | datetime      | Date when the reminder is due           | Yes      |          | No     |
| isCompleted  | boolean       | Whether the reminder has been completed | Yes      |          | No     |
| createdById  | string        | User who created the reminder           | Yes      | user     | No     |
| createdAt    | datetime      | Timestamp when the reminder was created | Yes      |          | No     |
| updatedAt    | datetime      | Timestamp when the reminder was updated | Yes      |          | No     |

### CalendarEvent

| Field       | Type                       | Description                                             | Required | Relation | Unique |
| ----------- | -------------------------- | ------------------------------------------------------- | -------- | -------- | ------ |
| id          | string (uuid)              | Unique identifier for the calendar event                | Yes      |          | Yes    |
| title       | string                     | Event title                                             | Yes      |          | No     |
| startDate   | datetime                   | Event start date/time                                   | Yes      |          | No     |
| endDate     | datetime                   | Event end date/time                                     | Yes      |          | No     |
| allDay      | boolean                    | Whether the event is an all-day event                   | Yes      |          | No     |
| category    | CalendarEventCategory enum | Event category (PTO, MEETING, HOLIDAY, TRAINING, OTHER) | Yes      |          | No     |
| employeeId  | int                        | Linked employee (optional)                              | No       | Employee | No     |
| notes       | string                     | Additional notes                                        | No       |          | No     |
| createdById | string                     | User who created the event                              | Yes      | user     | No     |
| createdAt   | datetime                   | Timestamp when the event was created                    | Yes      |          | No     |
| updatedAt   | datetime                   | Timestamp when the event was updated                    | Yes      |          | No     |

### TimeOffRequest

| Field                 | Type                      | Description                                          | Required | Relation      | Unique |
| --------------------- | ------------------------- | ---------------------------------------------------- | -------- | ------------- | ------ |
| id                    | string (uuid)             | Unique identifier                                    | Yes      |               | Yes    |
| type                  | TimeOffType enum          | Type of time off (VACATION, SICK, PERSONAL, HOLIDAY) | Yes      |               | No     |
| startDate             | datetime                  | Start date of the request                            | Yes      |               | No     |
| endDate               | datetime                  | End date of the request                              | Yes      |               | No     |
| status                | TimeOffRequestStatus enum | Request status (PENDING, APPROVED, DENIED)           | Yes      |               | No     |
| notes                 | string                    | Optional notes                                       | No       |               | No     |
| employeeId            | int                       | Employee the time off is for                         | Yes      | Employee      | No     |
| requestedByEmployeeId | int                       | Employee who submitted the request                   | Yes      | Employee      | No     |
| supervisorEmployeeId  | int                       | Supervisor who should approve                        | Yes      | Employee      | No     |
| reviewedByUserId      | string                    | User who approved/denied                             | No       | user          | No     |
| reviewedAt            | datetime                  | When the request was reviewed                        | No       |               | No     |
| calendarEventId       | string                    | Linked calendar event (created on approval)          | No       | CalendarEvent | Yes    |
| createdByUserId       | string                    | User who created the request                         | Yes      | user          | No     |
| createdAt             | datetime                  | Timestamp when created                               | Yes      |               | No     |
| updatedAt             | datetime                  | Timestamp when updated                               | Yes      |               | No     |

### BugReport

| Field             | Type          | Description                                      | Required | Relation | Unique |
| ----------------- | ------------- | ------------------------------------------------ | -------- | -------- | ------ |
| id                | string (uuid) | Unique identifier                                | Yes      |          | Yes    |
| description       | string        | User-provided bug description                    | Yes      |          | No     |
| currentPage       | string        | Page path where the bug was reported             | Yes      |          | No     |
| environment       | string        | App environment (development/staging/production) | Yes      |          | No     |
| appSource         | string        | Which app sent the report (web/pwa)              | Yes      |          | No     |
| screenshotUrls    | string[]      | Uploaded screenshot storage keys                 | No       |          | No     |
| navigationHistory | json          | Last 10 pages visited (path + timestamp)         | No       |          | No     |
| apiCallHistory    | json          | Last 20 API calls (method, url, status, timing)  | No       |          | No     |
| consoleErrors     | json          | Last 10 console errors (message + stack)         | No       |          | No     |
| userAgent         | string        | Browser user agent string                        | Yes      |          | No     |
| windowWidth       | int           | Browser window width at time of report           | Yes      |          | No     |
| windowHeight      | int           | Browser window height at time of report          | Yes      |          | No     |
| reporterUserId    | string        | User who submitted the report                    | Yes      | user     | No     |
| reporterName      | string        | Reporter's name at time of submission            | Yes      |          | No     |
| reporterEmail     | string        | Reporter's email at time of submission           | Yes      |          | No     |
| createdAt         | datetime      | Timestamp when created                           | Yes      |          | No     |

## 5. Logic

This section describes the logic of the app, including how workflows are defined and api routes that implement them.

### General User Account Management

Authentication is handled entirely by BetterAuth. We only support email + password authentication (no OAuth/social login). Email verification is not required since signup requires an invite code sent via email, which implicitly verifies the email.

The frontend uses the BetterAuth client library for all auth actions — no custom auth endpoints need to be implemented. The client library handles session cookies (web) and secure token storage (mobile) automatically.

#### Signup

- **Client:** `authClient.signUp.email({ name, email, password, inviteCode })`
- Users can only create an account given a link sent to their email with a code corresponding to an existing `EmployeeInvitation`.
- On the server, a `hooks.before` middleware on `/sign-up/email` reads `ctx.body.inviteCode`, validates it against the `EmployeeInvitation` table, and throws an error if invalid. A `hooks.after` middleware links the new BetterAuth user to the corresponding employee record by setting `employee.userId` and `user.employeeId`, and marks the invitation as redeemed.

#### Login

- **Client:** `authClient.signIn.email({ email, password })`
- Sessions use a 14-day sliding window (configured via `session.expiresIn`) — the session auto-extends when the user is active after 1 day of inactivity.

#### Logout

- **Client:** `authClient.signOut()`

#### Password Reset

- **Client:** `authClient.requestPasswordReset({ email, redirectTo })` to send the reset email, then `authClient.resetPassword({ newPassword, token })` to set the new password.
- We provide a custom `sendResetPassword` callback that sends the reset email via Resend.

#### Session Access

- **Client:** `authClient.useSession()` hook in React components for reactive session state.
- **Server:** `auth.api.getSession({ headers })` in Express routes to authenticate requests.
- **Session timeout UX (Web + PWA):** when an API request returns `401 Unauthorized`, the app opens an in-place re-authentication modal (email + password) instead of immediately navigating away. This preserves in-progress form state on the current screen and allows the user to resume after signing in again.

### Permission System

The permission system uses 49 granular boolean flags stored as individual rows in the `EmployeePermission` table. There are no enforced roles -- roles are UI presets only. All permission constants, groups, role presets, dependency logic, and helpers are defined in `packages/shared/src/permissions.ts`.

#### Permissions by Group (49 total)

**Timesheets & Time Tracking (6)**

- `timesheets:view_basic` -- View timesheets
- `timesheets:view_detailed` -- View timesheet admin columns
- `timesheets:enter_edit` -- Enter/edit time entries
- `timesheets:approve` -- Approve timesheets (supervisor level)
- `timesheets:view_summaries` -- View per-employee timesheet breakdowns
- `timesheets:edit_admin_columns` -- Edit admin-only timesheet columns

**Payroll (5)**

- `payroll:view` -- View payroll
- `payroll:process` -- Process/run payroll
- `payroll:edit` -- Edit payroll entries
- `payroll:export_qb` -- Export QuickBooks CSV
- `payroll:kickback` -- Kick back timesheets to PM

**Projects & Jobs (4)**

- `projects:view` -- View projects
- `projects:create_edit` -- Create/edit projects
- `projects:close_reopen` -- Close/reopen projects
- `projects:view_financials` -- View project financials

**Customers (3)**

- `customers:view` -- View customers
- `customers:create_edit` -- Create/edit customers
- `customers:manage_reps` -- Manage customer representatives

**Employees (7)**

- `employees:view_tab` -- View employees tab
- `employees:view_limited` -- View limited employee info
- `employees:view_edit_full` -- View/edit full employee profiles
- `employees:create_field` -- Create field employees
- `employees:create_office` -- Create office employees
- `employees:deactivate_reactivate` -- Deactivate/reactivate employees
- `employees:manage_permissions` -- Manage user permissions

**Accounts Receivable (3)**

- `ar:view` -- View AR dashboard
- `ar:manage_billing` -- Manage billing entries
- `ar:close_jobs` -- Close out jobs from AR

**Accounts Payable (3)**

- `ap:view` -- View AP dashboard
- `ap:manage_costs` -- Manage committed costs
- `ap:approve_expenses` -- Approve expenses (AP)

**T&M Sheets (2)**

- `tm:create_edit` -- Create/edit T&M sheets
- `tm:finalize_signatures` -- Finalize and collect signatures

**Daily Logs (2)**

- `daily_logs:create_edit` -- Create/edit daily logs
- `daily_logs:view` -- View daily logs

**Credit Card Expenses (2)**

- `expenses:create_submit` -- Create/submit expenses
- `expenses:approve` -- Approve expenses (credit card)

**Calendar (3)**

- `calendar:view` -- View calendar
- `calendar:create_edit` -- Create/edit calendar events
- `calendar:manage_access` -- Manage calendar access for others

**Alerts & Approvals (3)**

- `alerts:view` -- View alerts
- `approvals:view` -- View approvals
- `approvals:approve` -- Approve items

**Admin (6)**

- `admin:manage_home_bases` -- Manage home bases
- `admin:manage_pay_classifications` -- Manage pay classifications
- `admin:manage_benefits` -- Manage benefits packages
- `admin:manage_departments` -- Manage departments
- `admin:manage_qb_mappings` -- Manage QB account mappings
- `admin:manage_users` -- Manage users & permissions

#### Role Presets

Role presets are UI shortcuts that bulk-assign a predefined set of permissions. They are not enforced -- an employee's actual permissions are always the individual flags in `EmployeePermission`. Presets are defined in `ROLE_PRESETS` in `packages/shared/src/permissions.ts`.

| Preset          | Permissions                                                                                                                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Foreman         | `timesheets:enter_edit`, `timesheets:view_basic`, `tm:create_edit`, `expenses:create_submit`, `daily_logs:create_edit`, `daily_logs:view`, `projects:view`, `calendar:view`                                                                                                                                                                            |
| Project Manager | All Foreman permissions + `timesheets:view_detailed`, `timesheets:approve`, `timesheets:view_summaries`, `timesheets:edit_admin_columns`, `employees:view_edit_full`, `employees:view_tab`, `employees:view_limited`, `projects:create_edit`, `projects:view_financials`, `approvals:view`, `approvals:approve`, `alerts:view`, `calendar:create_edit` |
| Payroll         | All Project Manager permissions + `payroll:view`, `payroll:process`, `payroll:edit`, `payroll:export_qb`, `payroll:kickback`                                                                                                                                                                                                                           |
| AR              | `ar:view`, `ar:manage_billing`, `ar:close_jobs`, `projects:view`, `customers:view`, `alerts:view`                                                                                                                                                                                                                                                      |
| AP              | `ap:view`, `ap:manage_costs`, `ap:approve_expenses`, `projects:view`, `customers:view`, `alerts:view`                                                                                                                                                                                                                                                  |
| Admin           | All 49 permissions                                                                                                                                                                                                                                                                                                                                     |

#### Workspace Owner

The workspace owner is a separate identity primitive stored as `isWorkspaceOwner` (boolean) on the `Employee` model -- it is not a permission. Only one employee can be the workspace owner at a time. Key behaviors:

- **Backend bypass:** The workspace owner always passes `requirePermissions()` and `requireAnyPermission()` checks regardless of stored permissions.
- **UI visibility:** The owner's stored `EmployeePermission` rows control which sidebar items and features are visible in the frontend. This allows the owner to customize their own UI while retaining full backend access.
- **Editable permissions:** The owner's permission flags can be edited like any other employee's.
- **Transferable:** Ownership can be transferred to another employee (sets the old owner's `isWorkspaceOwner` to `false` and the new owner's to `true`).
- **Self-lockout protection:** The backend prevents the owner from removing their own `employees:manage_permissions` or `admin:manage_users` permissions.

#### Permission Dependencies

When a permission is enabled, all its dependencies are auto-enabled. When a dependency is disabled, all permissions that depend on it are also disabled. Dependencies are defined in `PERMISSION_DEPENDENCIES` and resolved transitively by `getAllDependencies()` and `getDependents()`.

- `timesheets:approve` requires `timesheets:view_detailed`
- `timesheets:view_summaries` requires `timesheets:view_detailed`
- `timesheets:edit_admin_columns` requires `timesheets:view_detailed`
- `payroll:process` requires `payroll:view`, `timesheets:view_detailed`, `timesheets:view_summaries`
- `payroll:edit` requires `payroll:view`
- `payroll:export_qb` requires `payroll:view`
- `payroll:kickback` requires `payroll:view`
- `projects:create_edit` requires `projects:view`
- `projects:close_reopen` requires `projects:view`
- `projects:view_financials` requires `projects:view`
- `customers:create_edit` requires `customers:view`
- `customers:manage_reps` requires `customers:view`
- `employees:view_edit_full` requires `employees:view_tab`, `employees:view_limited`
- `employees:create_field` requires `employees:view_tab`, `employees:view_limited`
- `employees:create_office` requires `employees:view_tab`, `employees:view_limited`, `employees:view_edit_full`
- `employees:deactivate_reactivate` requires `employees:view_tab`
- `employees:manage_permissions` requires `employees:view_tab`
- `ar:manage_billing` requires `ar:view`
- `ar:close_jobs` requires `ar:view`
- `ap:manage_costs` requires `ap:view`
- `ap:approve_expenses` requires `ap:view`
- `tm:finalize_signatures` requires `tm:create_edit`
- `calendar:create_edit` requires `calendar:view`
- `calendar:manage_access` requires `calendar:view`
- `approvals:approve` requires `approvals:view`
- `admin:manage_pay_classifications` requires `admin:manage_home_bases`

#### How Permissions Are Checked

**Backend** (`apps/api/src/middleware/permissions.ts`):

- `requirePermissions(permissions)` -- middleware that checks if the user has all listed permissions. Workspace owners bypass the check entirely.
- `requireAnyPermission(permissions)` -- middleware that checks if the user has at least one of the listed permissions. Workspace owners bypass.
- `getEmployeePermissions(employeeId)` -- returns the set of permission strings for an employee.
- `isWorkspaceOwner(employeeId)` -- returns whether the employee is the workspace owner.

**Frontend** (`apps/web/src/lib/permissions-context.tsx`, `apps/pwa/src/lib/permissions-context.tsx`):

- `PermissionsProvider` fetches the current user's permissions once on login via `GET /api/employees/me/permissions`.
- `usePermissions()` hook provides `hasPermission()`, `hasAnyPermission()`, `hasAllPermissions()`, along with `isWorkspaceOwner`, `isSupervisor`, `employeeName`, and `employeeId`.
- For workspace owners, the backend returns all 49 permissions so the frontend shows full UI access. Stored permissions still control the actual `EmployeePermission` rows for editability.

#### Migration from Old Permission System

The original system had 16 coarse permissions (e.g., `employees:view_field`, `projects:manager`, `admin`). These were migrated to the new 49-permission system via a SQL migration using the mapping in `PERMISSION_MIGRATION_MAP` (defined in `packages/shared/src/permissions.ts`). Each old permission maps to one or more new permissions. The migration is idempotent and was applied as a Prisma migration.

### Receipt & Invoice Data Extraction

The system uses Reducto to automatically extract data from uploaded receipt images and invoice documents. This supports both the mobile expense flow (camera capture) and desktop flows (drag-and-drop upload).

#### Extract receipt data

- `POST /api/ocr/extract-receipt`
- Accepts an uploaded image (JPG, PNG) or PDF file.
- Uses Reducto to extract: date, vendor name, amount, PO number.
- Returns the extracted fields as JSON for the user to review and edit before submitting the expense entry.
- Used by both mobile (camera/file upload) and desktop (drag-and-drop) expense creation flows.

#### Extract invoice data

- `POST /api/ocr/extract-invoice`
- Accepts an uploaded PDF or image file.
- Uses Reducto to extract: invoice number, invoice date, invoice amount.
- Returns the extracted fields as JSON for review/editing before creating a VendorInvoice record.
- Used by the committed cost vendor invoice creation flow.

### Employees

#### View all employees' basic information

- Permission: `employees:view_field`, `employees:view_all`, `employees:create_field`, or `employees:create_all`
- `GET /api/employees/basic-info`
- Returns a list of employees with their basic information.
  - Employee name
  - Employee number
  - Employee company email address
- Users with `employees:view_field` or `employees:create_field` see only field employees (`employeeDepartment = 'FIELD'`). Users with `employees:view_all` or `employees:create_all` see all employees.

#### View all employees' detailed information

- Permission: `employees:view_field`, `employees:view_all`, `employees:create_field`, or `employees:create_all`
- `GET /api/employees/detailed-info`
- Returns all employee fields.
- Users with `employees:view_field` or `employees:create_field` see only field employees. Users with `employees:view_all` or `employees:create_all` see all employees.

#### Get employee form options (create/edit)

- Permission: `employees:create_field`, `employees:create_all`, `payroll`, or `admin`
- `GET /api/employees/form-options`
- Returns reference data needed to render employee create/edit forms:
  - home bases
  - pay classifications
  - benefits
  - departments
- Users with `employees:create_field` only receive the `FIELD` department in the departments list. Users with `employees:create_all`, `payroll`, or `admin` receive all departments.

#### Create an employee

- Permission: `employees:create_field` or `employees:create_all`
- `POST /api/employees`
- Users with `employees:create_field` can only create field employees (`employeeDepartment = 'FIELD'`). Users with `employees:create_all` can create any employee.
- Employee email (`companyEmail`) is optional. Employees without an email cannot be invited to create an account.

#### Invited an unassigned employee to create an account using email + password

- Permission: `employees:create_field` or `employees:create_all`
- `POST /api/employees/invite`
- Creates an `EmployeeInvitation` record with the given email address, sends an email to the employee with a link to create an account which includes the `EmployeeInvitation.id` as a query parameter.

#### Edit an employee

- Permission: `employees:create_field` or `employees:create_all`
- `PUT /api/employees/:id`
- Users with `employees:create_field` can only edit field employees. Users with `employees:create_all` can edit any employee.

#### Edit employee administrative settings

- Permission: `employees:create_field`, `employees:create_all`, `payroll`, or `admin`
- `PATCH /api/employees/:id/administrative-settings`
- Updates department, default home base, default pay classification, and default benefits package assignment.
- Users with `employees:create_field` can only edit field employees and can only assign the `FIELD` department.

#### Delete an employee

- Permission: `employees:create_field` or `employees:create_all`
- `DELETE /api/employees/:id`
- Users with `employees:create_field` can only delete field employees. Users with `employees:create_all` can delete any employee.

#### View an employee's PTO balance

- Permission: `employees:view_field`, `employees:view_all`, `employees:create_field`, or `employees:create_all` — OR the authenticated user's own employee ID matches `:id` (self-service access, no permission required)
- `GET /api/employees/:id/pto-balance`
- Calculates remaining PTO hours for the current calendar year by subtracting approved time entry PTO hours from the employee's allotted PTO hours.
- For each PTO category (vacation, holiday, sick, personal): `remaining = employee.pto{Category}Hours - SUM(timeEntry.pto{Category}Hours)` where time entries are filtered to the current calendar year and have status = APPROVED_BY_PAYROLL.
- For salary employees (`isHourly = false`), also returns PTO days fields calculated by converting hours to days (8 hours per day): `vacationDaysRemaining`, `vacationDaysTotal`, `holidayDaysRemaining`, `holidayDaysTotal`, `sickDaysRemaining`, `sickDaysTotal`, `personalDaysRemaining`, `personalDaysTotal`. Days fields are `null` for hourly employees.
- PTO balances effectively reset each January 1st since the query filters to the current year.
- Returns remaining hours per category and whether each category is exhausted.

#### Set an employee's supervisor (PM Supervisor Relationships)

- Permission: `projects:manager`
- `PATCH /api/employees/:id/supervisor`
- Request body: `{ supervisorId: number | null }`
- PMs can set or clear the supervisor for any field employee. This is used to establish the approval chain for time entries.

### Customers

#### View all customers

- Permission: `projects:view` or `customers:create` (create implies view)
- `GET /api/customers`
- By default returns only active customers. Pass `includeArchived=true` to include archived (inactive) customers.

#### View a customer's detailed information

- Permission: `projects:view` or `customers:create`
- `GET /api/customers/:id`
- Returns all customer fields, including a list of projects with the following fields:
  - Project id
  - Project name
  - Project job number
  - Project start date
  - Project completion deadline

#### Create a customer

- Permission: `customers:create`
- `POST /api/customers`

#### Edit a customer

- Permission: `customers:create`
- `PUT /api/customers/:id`

#### Delete a customer

- Permission: `customers:create`
- `DELETE /api/customers/:id`

### Projects

#### View all projects

- Permission: None
- `GET /api/projects`
- Returns a list of projects with the following fields:
  - Project id
  - Project name
  - Project job number
  - Project start date
  - Project completion deadline

#### View a project's information

- Permission: `projects:view` or `projects:manager`
- `GET /api/projects/:id`
- Returns all project fields, including labor, expenses, change orders, t&m, billing, and committed costs, and the following financial summary:
  - Project bid amount (from project details) (dollar amount)
  - Project total spent (dollar amount)
  - Labor (total vs spent) (dollar amount)
  - Daily materials & tools (total vs spent) (dollar amount)
  - Rentals (total vs spent) (dollar amount)
  - General expenses & equipment (total vs spent) (dollar amount)
  - Change order amount approved (dollar amount)
  - Change order amount billed (dollar amount)
  - Change order amount received (dollar amount)
  - T&M amount billed (dollar amount)
  - T&M amount received (dollar amount)
  - Amount billed (dollar amount)
  - Amount received (dollar amount)
    and the following labor burden breakdown (requires `projects:view_financials` permission):
  - Labor base cost (sum of hourly rate × hours for all time entries)
  - Labor employer benefits (employer-paid benefit costs computed from employee benefits)
  - Labor payroll tax (estimated payroll tax burden)
  - Labor workers comp (workers compensation cost based on employee workers comp rate)
  - Labor fully burdened cost (sum of base + benefits + payroll tax + workers comp)
    and the following labor summary:
  - Bid average hourly rate (dollar amount)
  - Bid total hours (number)
  - Project average hourly rate (dollar amount)
  - Project total hours (number)
  - Current average hourly rate
  - Total hours worked
  - Hours remaining

#### Create a project

- Permission: `projects:create`
- `POST /api/projects`
- The `jobNumber` is user-provided. Format: {customer code}-{2-digit year}{3-digit sequential number} (e.g., 113-26001).
- The project list (`GET /api/projects`) returns results sorted by jobNumber by default.

#### Edit a project

- Permission: `projects:manager`
- `PUT /api/projects/:id`

#### Delete a project

- Permission: `projects:manager`
- `DELETE /api/projects/:id`

#### Send a project to billing

- Permission: `projects:close`
- `POST /api/projects/:id/send-to-billing`
- Creates billing entries from approved time entries, expenses, change orders, and T&M sheets for the project.
- This is the first stage of the two-stage closeout process. The PM decides when to send a project to accounts receivable for billing.

#### Complete a project (two-stage closeout)

- Permission: `projects:manager` or `accounts_receivable`
- `PATCH /api/projects/:id/status`
- Updates the project's `jobStatus` field. Valid transitions:
  - ACTIVE → COMPLETED (only when all billing is received)
  - ACTIVE → CANCELLED
  - COMPLETED → ACTIVE (re-open)
- The PM decides when to send a project to AR. Only when AR closes the project (all invoices paid) is it considered completed.
- This replaces the old `POST /api/projects/:id/complete` endpoint.

#### Export project as PDF

- Permission: `projects:view` or `projects:manager`
- `GET /api/projects/:id/export-pdf`
- Generates a comprehensive PDF of the entire project for offline backup. Includes: project details, labor summary, expenses (with receipts), T&M sheets, daily logs, and financial summary.
- Financial sections are gated behind the `projects:view_financials` permission — users without this permission receive a PDF with financial sections omitted.

### Time

#### View all time entries

- Permission: None
- `GET /api/time`
- Returns a list of time entries created by the current user, or time entries created by users this user is a supervisor of, or all time entries if the user has the `payroll` permission.

#### Create a time entry

- Permission: None
- `POST /api/time`
- Creates a new time entry that can involve any employee in the company.
- **Grace period for closed projects:** If the project has a `dateClosed`, time entries are still allowed through the end of the week (Sunday) in which the project was closed. Returns 400 if the entry date falls after that grace period. This applies only to time entries — material, rental, and expense entries are blocked immediately when a project is closed.

#### Edit a time entry

- Permission: None
- `PUT /api/time/:id`
- Edits the time entry. Can only be edited by the user who created the time entry or the user who is a supervisor of the user who created the time entry or if the user has the `payroll` permission.

#### Delete a time entry

- Permission: None
- `DELETE /api/time/:id`
- Deletes the time entry. Can only be deleted by the user who created the time entry or the user who is a supervisor of the user who created the time entry or if the user has the `payroll` permission.

#### PTO balance check on time entry creation/edit

- When creating or editing a time entry with PTO hours, the API checks the employee's remaining PTO balance for each category (via the same calculation as `GET /api/employees/:id/pto-balance`).
- If the requested PTO hours exceed the remaining balance, the entry is auto-corrected to the remaining balance.
- The response includes flags indicating which PTO categories were auto-corrected and the original vs corrected values.
- PTO options (Vacation, Holiday, Sick, Personal) should only appear in job number dropdowns for employees who have PTO configured AND have remaining balance in that category.

#### Preview time entry submission (confirmation step)

- Permission: None
- `POST /api/time/preview-submission`
- Accepts a list of time entry IDs to preview before submitting for approval.
- Returns the entries with highlight flags:
  - `isNonFirstShift` — shift is not FIRST
  - `hasOvertimeOrDoubleTime` — overtimeHours > 0 or doubleTimeHours > 0
  - `straightTimeOver40` — employee's total standardTimeHours for the week exceeds 40
  - `ptoAutoCorrected` — any PTO field was auto-corrected from the original value
  - `weekendStandardTime` — standardTimeHours > 0 on Saturday, or standardTimeHours/overtimeHours > 0 on Sunday
- The frontend renders a confirmation page: "Please confirm your entries. Highlighted entries are outside normal values." with options to go back or submit.

#### Mark a time entry as ready for supervisor approval

- Permission: None
- `POST /api/time/:id/ready-for-approval`
- Marks a time entry as ready for supervisor approval. Can only be marked as ready for supervisor approval by the user who created the time entry.

#### Mark a time entry as approved

- Permission: None
- `POST /api/time/:id/approve`
- Marks a time entry as approved. Can only be marked as approved by the supervisor of the user who created the time entry or if the user has the `payroll` permission. If the user has the `payroll` permission, it will be marked as approved automatically, otherwise will be sent to payroll for approval.

#### Re-open a time entry

- Permission: None
- `POST /api/time/:id/reopen`
- Reverts the time entry to the previous status, subject to the locking rules below.

#### Time Entry Locking Rules

Time entry editability is determined by its current status and who is attempting the action:

| Current Status             | Who can edit                                    | Who can re-open (revert to previous status)                                              |
| -------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| PENDING                    | Creator                                         | N/A                                                                                      |
| SENT_TO_SUPERVISOR         | Creator (if not yet under review)               | Creator (reverts to PENDING)                                                             |
| UNDER_REVIEW_BY_SUPERVISOR | Supervisor, Payroll                             | N/A (locked for creator)                                                                 |
| APPROVED_BY_SUPERVISOR     | Supervisor (if not yet under review by payroll) | Supervisor (reverts to UNDER_REVIEW_BY_SUPERVISOR)                                       |
| SENT_TO_PAYROLL            | Payroll                                         | Supervisor (reverts to APPROVED_BY_SUPERVISOR, only if payroll hasn't started reviewing) |
| UNDER_REVIEW_BY_PAYROLL    | Payroll                                         | N/A (locked for supervisor)                                                              |
| APPROVED_BY_PAYROLL        | Payroll (unlock)                                | Payroll (reverts to UNDER_REVIEW_BY_PAYROLL)                                             |

The key principle: once the next-level reviewer has started reviewing, the previous level can no longer re-open or edit the entry.

#### Employee summary (per-employee aggregate view)

- Permission: `approvals:manage`, `payroll:manage`, or `admin:manage`
- `GET /api/time-sheets/employee-summary?weekStart=YYYY-MM-DD`
- Returns per-employee aggregates for the given week: total ST/OT/DT hours, total PTO, total hours, and shift breakdown. Used by PMs and payroll users in the "Employee Summary" sub-tab on the Approvals page.
- The timesheet approval page includes a toggle to view employee hours across ALL timesheets for the same week, not just the current one.

#### Export timesheet as PDF

- Permission: None (any authenticated user who can view the timesheet)
- `GET /api/time-sheets/:id/pdf`
- Generates a PDF of the timesheet grid (employees, days, hours, totals) suitable for printing.

### Payroll

#### Run payroll for a week

- Permission: `payroll`
- `POST /api/payroll/run`
- Accepts: `weekEndingDate` (date, must be a Sunday). If not provided, auto-selects the next sequential week after the most recent payroll run; for the first run (no prior payroll runs), it auto-selects the week ending of the oldest time entry currently in the payroll pipeline.
- Performs the following in a single transaction:
  1. Validates all time entries for the week are in APPROVED_BY_PAYROLL status.
  2. Creates a `PayrollRun` record.
  3. For each employee with time entries that week, creates a `PayrollEntry`:
     a. Resolves the employee's home base and pay classification. If overridden on individual time entries, uses the override; otherwise uses the employee's defaults.
     b. Snapshots the home base title, pay classification title, and hourly rate.
     c. Aggregates total ST, OT, DT hours and PTO hours (vacation, holiday, sick, personal) across all their time entries for the week.
     d. Calculates labor cost: `(ST × rate) + (OT × rate × 1.5) + (DT × rate × 2)`.
     e. Calculates PTO cost: `total PTO hours × rate` (PTO is always paid at straight time rate).
     f. For each benefit line item on the employee's Benefits:
     - Determines total hours to apply: ST + OT + DT hours, plus PTO hours if `employee.benefitsAppliedToPto` is true. Benefits are applied hour-for-hour regardless of ST/OT/DT type.
     - If hourly: `dollar rate × total hours applied`.
     - If percentage: `percentage × employee hourly rate × total hours applied`.
     - Creates a `PayrollBenefitSnapshot` for each line item.
       g. Sums employer-paid benefits into `totalBenefitsCost` and employee deductions into `totalDeductionsCost`.
       h. Snapshots `benefitsAppliedToPto` from the employee record.
       i. Snapshots the QB account number for gross pay from `QbAccountMapping` (department + GROSS_PAY) into `qbAccountNumber`. This can be overridden per-entry after the run.
       j. Calculates additional pay for employees with `additionalHourlyRate`: flat rate × (ST + OT + DT + all PTO hours). No OT/DT multipliers, no shift differentials, benefits do NOT apply to additional pay.
       k. Calculates payroll tax: `(totalLaborCost + additionalPay) × payrollTaxRate`.
  4. Links all processed time entries to the PayrollRun via `payrollRunId`.
- Returns the created PayrollRun with summary totals.
- If any time entries for the week are not yet in APPROVED_BY_PAYROLL status, returns an error listing the unapproved entries.

#### Unlock a payroll run

- Permission: `payroll`
- `POST /api/payroll/:id/unlock`
- Clears `payrollRunId` on all linked time entries, reverting them to APPROVED_BY_PAYROLL status.
- Deletes the PayrollRun, its PayrollEntries, and their PayrollBenefitSnapshots.
- This allows corrections to be made and payroll to be re-run.

#### Update payroll tax rate

- Permission: `payroll`
- `PATCH /api/payroll/:id/payroll-tax-rate`
- Updates the payroll tax rate on a run and recalculates `payrollTaxAmount` for all entries in a transaction.
- Request body: `{ payrollTaxRate: number }` (decimal, e.g. 0.0765 for 7.65%).

#### Override a payroll entry

- Permission: `payroll`
- `PATCH /api/payroll/:runId/entries/:entryId`
- Allows payroll admins to override frozen hours and rates on a payroll entry. Accepts partial updates to: `hourlyRate`, `totalStHours`, `totalOtHours`, `totalDtHours`, `ptoVacationHours`, `ptoHolidayHours`, `ptoSickHours`, `ptoPersonalHours`, `qbAccountNumber`.
- After updating the overridden fields, recalculates `totalLaborCost`, `totalPtoCost`, and `payrollTaxAmount` based on the new values.

#### View own payroll history (Employee Self-Service)

- Permission: None (any authenticated user can view their own payroll history)
- `GET /api/payroll/my-history`
- Returns all PayrollEntry records for the authenticated user's employee, ordered by week ending date descending.
- Each entry includes week ending date, hours breakdown, labor cost, PTO cost, benefits, deductions, and payroll tax.
- Also returns the employee's current PTO balance.

#### Export payroll CSV for QuickBooks

- Permission: `payroll`
- `GET /api/payroll/:id/export-csv`
- Returns a CSV file formatted for QuickBooks journal entry import.
- CSV columns: Account, Debit, Credit, Memo, Name, Billable
- For each employee, generates rows proportionally allocated across projects based on hours worked:
  1. **Gross Pay** — Debit = labor cost × project proportion
  2. **Benefits** — Debit = benefits cost × project proportion
  3. **Payroll Tax** — Debit = tax amount × project proportion
  4. **Workers Comp** — Debit = labor cost × project proportion × workersCompRate (skipped if rate is 0)
- PTO rows use the PTO type name (Vacation, Holiday, Sick, Personal) instead of customer:job in the Name field. PTO rows include Gross Pay, Payroll Tax, and Workers Comp; Benefits are only included if `benefitsAppliedToPto` is true.
- For gross pay rows, uses the entry-level `qbAccountNumber` override if set; otherwise falls back to QbAccountMapping by employee department + account type. Benefits, payroll tax, and workers comp account numbers are always looked up from QbAccountMapping.
- All amounts go in the Debit column. Rows with $0 debit are skipped.

#### Export bulk payroll CSV

- Permission: `payroll`
- `POST /api/payroll/export-bulk-csv`
- Accepts a list of payroll run IDs and exports a combined CSV file for QuickBooks import covering all selected runs.

#### View a payroll run

- Permission: `payroll`
- `GET /api/payroll/:id`
- Returns the PayrollRun with all PayrollEntries and their PayrollBenefitSnapshots.

#### View an employee's payroll entry

- Permission: `payroll`
- `GET /api/payroll/:id/employee/:employeeId`
- Returns the PayrollEntry for the given employee within the given PayrollRun, including:
  - Frozen home base, pay classification, and hourly rate
  - Total ST/OT/DT hours and PTO hours by type
  - Labor cost, PTO cost, benefits cost, deductions, payroll tax
  - All PayrollBenefitSnapshots with frozen rates and calculated amounts
  - The individual time entries that were included in this payroll entry

### Credit Card Expenses

#### View all credit card expenses for a user

- Permission: None
- `GET /api/material-entries`
- Returns a list of material entries created by the current user, or entries created by users this user is a supervisor of, or all entries if the user has the `accounts_payable` permission.
- Supports filtering via query parameters: `employeeId`, `vendor` (partial match, case-insensitive), `projectId`, `startDate`, `endDate`.
- Supports sorting by `createdAt` in addition to default sort.

#### Create a material entry

- Permission: None
- `POST /api/material-entries`
- Creates a new material entry. `projectId` is optional — expenses may not be tied to a specific project (e.g., gas, general supplies). Supports two creation flows:
  1. **Manual entry** — user fills in all fields directly.
  2. **OCR-assisted entry** — user uploads a receipt image/PDF via `POST /api/ocr/extract-receipt`, reviews and edits the extracted fields (date, vendor, amount, PO number), then submits the material entry with the corrected data and the uploaded receiptUrl.

#### Edit a material entry

- Permission: None
- `PUT /api/material-entries/:id`
- Edits the material entry. Can only be edited by the user who created the material entry or the user who is a supervisor of the user who created the material entry or if the user has the `accounts_payable` permission.
- **Edit locking after approval:** Once an expense has been approved by accounts payable (`isApprovedByAccountsPayable = true`), the original creator can no longer edit it. Only users with `projects:manager`, `payroll`, or `admin` permissions can edit approved expenses. Creators can freely edit their expenses before AP approval.

#### Delete a material entry

- Permission: None
- `DELETE /api/material-entries/:id`
- Deletes the material entry. Can only be deleted by the user who created the material entry or the user who is a supervisor of the user who created the material entry or if the user has the `accounts_payable` permission.

#### Mark a material entry as ready for approval

- Permission: None
- `POST /api/material-entries/:id/ready-for-approval`
- Marks a material entry as ready for approval. Can only be marked as ready for approval by the user who created the material entry.

#### Mark a material entry as approved

- Permission: None
- `POST /api/material-entries/:id/approve`
- Marks a material entry as approved. Can only be marked as approved by the supervisor of the user who created the material entry or if the user has the `accounts_payable` permission. If the user has the `accounts_payable` permission, it will be marked as approved automatically, otherwise will be sent to accounts payable for approval.

### Material Entries

#### View all material entries

- Permission: None
- `GET /api/material-entries`
- Returns a list of material entries, filterable by `projectId` query parameter.

#### Create a material entry

- Permission: None
- `POST /api/material-entries`
- Creates a new material entry for a project.

#### Edit a material entry

- Permission: None
- `PUT /api/material-entries/:id`

#### Delete a material entry

- Permission: None
- `DELETE /api/material-entries/:id`

### Rental Entries

#### View all rental entries

- Permission: None
- `GET /api/rental-entries`
- Returns a list of rental entries, filterable by `projectId` query parameter.

#### Create a rental entry

- Permission: None
- `POST /api/rental-entries`
- Creates a new rental entry for a project.

#### Edit a rental entry

- Permission: None
- `PUT /api/rental-entries/:id`

#### Delete a rental entry

- Permission: None
- `DELETE /api/rental-entries/:id`

### Tools & General Expense Entries

#### View all tools & general expense entries

- Permission: None
- `GET /api/tools-general-entries`
- Returns a list of tools & general expense entries, filterable by `projectId` query parameter.

#### Create a tools & general expense entry

- Permission: None
- `POST /api/tools-general-entries`
- Creates a new tools & general expense entry for a project.

#### Edit a tools & general expense entry

- Permission: None
- `PUT /api/tools-general-entries/:id`

#### Delete a tools & general expense entry

- Permission: None
- `DELETE /api/tools-general-entries/:id`

### Subcontractor Entries

#### View all subcontractor entries

- Permission: None
- `GET /api/subcontractor-entries`
- Returns a list of subcontractor entries, filterable by `projectId` query parameter.

#### Create a subcontractor entry

- Permission: None
- `POST /api/subcontractor-entries`
- Creates a new subcontractor entry for a project.

#### Edit a subcontractor entry

- Permission: None
- `PUT /api/subcontractor-entries/:id`

#### Delete a subcontractor entry

- Permission: None
- `DELETE /api/subcontractor-entries/:id`

### Daily Logs

#### View all daily logs for a user

- Permission: None
- `GET /api/daily-logs`
- Returns a list of daily logs created by the current user.

#### Create a daily log

- Permission: None
- `POST /api/daily-logs`
- Creates a new daily log.

#### Edit a daily log

- Permission: None
- `PUT /api/daily-logs/:id`
- Edits the daily log. Can only be edited by the user who created the daily log.

#### Delete a daily log

- Permission: None
- `DELETE /api/daily-logs/:id`
- Deletes the daily log. Can only be deleted by the user who created the daily log.

### T&M Sheets

#### View all T&M sheets for a user

- Permission: None
- `GET /api/tm-sheets`
- Returns a list of T&M sheets created by the current user.
- Supports optional query filters: `customerId` (int), `startDate` (ISO date), `endDate` (ISO date) to filter by customer and date range.

#### Create a T&M sheet

- Permission: None
- `POST /api/tm-sheets`
- Creates a new T&M sheet. If `isDraft: true` is set, saves without generating PDF or sending email. Otherwise, generates a PDF and emails it to the customer representative and relevant parties.

#### Finalize a draft T&M sheet

- Permission: None
- `POST /api/tm-sheets/:id/finalize`
- Finalizes a draft T&M sheet by setting `isDraft = false`. Locks editing and starts the signature workflow. No email is sent on finalize — the user explicitly sends "Email for Signature" from the Customer Signature step. Returns 400 if the sheet is not a draft or not marked complete. Can only be finalized by the creator.

#### Send signature request email

- Permission: None (creator or project manager)
- `POST /api/tm-sheets/:id/send-signature-request`
- Body: `{ customerRepresentativeId: number }`. Creates a token, sends an email to the selected customer rep with a unique sign link. The link points to `/tm-sign/[id]?token=xxx` (PWA or web). Token expires in 7 days.

#### Skip employee signature

- Permission: None (creator only)
- `POST /api/tm-sheets/:id/signatures/skip-employee`
- Skips the Spectra employee signature and allows proceeding to the customer signature step.

#### Skip customer signature

- Permission: None (creator only)
- `POST /api/tm-sheets/:id/signatures/skip-customer`
- Completes the T&M sheet without customer signature. Sends the final PDF to all configured recipients.

#### Get T&M sign page (public)

- Permission: None (public, token required)
- `GET /api/tm-sheets/:id/sign-page?token=xxx`
- Returns read-only T&M summary for the public sign page. Validates token and returns 404/410 if invalid or expired.

#### Submit customer signature (public)

- Permission: None (public, token required)
- `POST /api/tm-sheets/:id/signatures/customer-public`
- Body: `{ token: string, signatureData: string }`. Validates token, captures customer signature, marks sheet complete, and emails the signed PDF to all recipients.

#### Edit a T&M sheet

- Permission: None
- `PUT /api/tm-sheets/:id`
- Edits the T&M sheet. Can only be edited by the user who created the T&M sheet.

#### Download a T&M sheet PDF

- Permission: None
- `GET /api/tm-sheets/:id/pdf`
- Generates and downloads a PDF for the T&M sheet. The PDF includes project info, labor (ST/OT/DT), materials, equipment, subcontractors, signature, and photos.

#### Get project data for T&M auto-population

- Permission: None (authenticated)
- `GET /api/tm-sheets/project-data/:projectId`
- Returns existing project data that can be used to pre-populate a T&M sheet:
  - **Time entries** (from TimeEntry) — employee name, date, ST/OT/DT hours
  - **Material entries** (from MaterialEntry) — vendor as material name, date, quantity, amount, unit of measure, receipt URL
  - **Subcontractor entries** (from SubcontractorEntry) — subcontractor name, date, amount, receipt URL
  - **Equipment entries** (from RentalEntry) — vendor as equipment name, date, quantity, amount, receipt URL
  - **Receipt URLs** — all receipt/invoice image URLs collected across all entry types
- Returns entries regardless of approval status. Frontend maps this data into T&M entry format and auto-attaches receipt images to the T&M sheet's `pictureUrls`.

#### Delete a T&M sheet

- Permission: None
- `DELETE /api/tm-sheets/:id`
- Deletes the T&M sheet. Can only be deleted by the user who created the T&M sheet.

### Equipment

#### List equipment

- Permission: None (authenticated)
- `GET /api/equipment`
- Returns all equipment items. Optional `?isActive=true` query param to filter.

#### Create equipment

- Permission: `admin:manage`
- `POST /api/equipment`
- Creates a new equipment item (name, type, description).

#### Update equipment

- Permission: `admin:manage`
- `PUT /api/equipment/:id`
- Updates equipment fields (name, type, description, isActive).

#### Delete equipment

- Permission: `admin:manage`
- `DELETE /api/equipment/:id`
- Soft-deletes the equipment (sets isActive to false).

### Admin Settings

#### Get T&M default email recipients

- Permission: `admin`
- `GET /api/admin/tm-default-recipients`
- Returns the list of default email addresses that receive all T&M sheet PDFs.

#### Update T&M default email recipients

- Permission: `admin`
- `PUT /api/admin/tm-default-recipients`
- Updates the list of default email addresses for T&M sheets.

#### Department CRUD (Dynamic Departments)

- Permission: `admin`
- `GET /api/admin/departments` — Returns all departments.
- `POST /api/admin/departments` — Creates a new department. Request body: `{ name: string, isActive: boolean }`.
- `PUT /api/admin/departments/:id` — Updates a department.
- `DELETE /api/admin/departments/:id` — Soft-deletes a department (sets isActive to false). Cannot delete departments that have active employees.

### Change Orders

#### View all change orders for a project

- Permission: `projects:manager`
- `GET /api/change-orders`
- Returns a list of change orders for a given project.

#### Create a change order

- Permission: `projects:manager`
- `POST /api/change-orders`
- Creates a new change order for a given project.

#### Edit a change order

- Permission: `projects:manager`
- `PUT /api/change-orders/:id`
- Edits the change order.

#### Delete a change order

- Permission: `projects:manager`
- `DELETE /api/change-orders/:id`
- Deletes the change order.

### Committed Costs

#### View all committed costs for a project

- Permission: `projects:manager` or `accounts_payable`
- `GET /api/committed-costs`
- Returns a list of committed costs for a given project.

#### Create a committed cost

- Permission: `projects:manager` or `accounts_payable`
- `POST /api/committed-costs`
- Creates a new committed cost for a given project.

#### Edit a committed cost

- Permission: `projects:manager` or `accounts_payable`
- `PUT /api/committed-costs/:id`
- Edits the committed cost.

#### Delete a committed cost

- Permission: `projects:manager` or `accounts_payable`
- `DELETE /api/committed-costs/:id`
- Deletes the committed cost.

### Billing

#### View upcoming billing events

- Permission: `projects:manager` or `accounts_receivable`
- `GET /api/billing/events`
- Returns upcoming billing events (pencil copy and invoice due dates) for all active projects with recurring billing. Looks ahead 3 months. Excludes events that already have a matching billing entry. Overdue events are flagged and sorted first.

#### View all billing for a project

- Permission: `projects:manager` or `accounts_receivable`
- `GET /api/billing`
- Returns a list of billing for a given project.

#### Create a billing entry

- Permission: `projects:manager` or `accounts_receivable`
- `POST /api/billing`
- Creates a new billing entry for a given project.

#### Edit a billing entry

- Permission: `projects:manager` or `accounts_receivable`
- `PUT /api/billing/:id`
- Edits the billing entry.

#### Delete a billing entry

- Permission: `projects:manager` or `accounts_receivable`
- `DELETE /api/billing/:id`
- Deletes the billing entry.

### Approvals

- Permission: None
- `GET /api/approvals`
- Returns a list of approvals for the current user.

#### Get pending approval count

- Permission: None
- `GET /api/approvals/pending-count`
- Returns the count of pending approvals for the current user. Used for badge display on the Approvals nav item. The count includes both time entry approvals and expense approvals pending the user's action.

#### Create an approval

- Permission: None
- `POST /api/approvals`
- Creates a new approval.

#### Resolve an approval

- Permission: None
- `POST /api/approvals/:id/resolve`
- Resolves an approval.

### Alerts

- Permission: None
- `GET /api/alerts`
- Returns a list of alerts for the current user, filterable by `status` query parameter (ACTIVE, ARCHIVED, TRASHED). Defaults to ACTIVE.

#### Create an alert

- Permission: None
- `POST /api/alerts`
- Creates a new alert with AlertRecipient entries for each target user. Supports `linkUrl` for clickable navigation.

#### Archive an alert

- Permission: None
- `POST /api/alerts/:id/archive`
- Archives an alert (sets status to ARCHIVED).

#### Trash an alert

- Permission: None
- `POST /api/alerts/:id/trash`
- Trashes an alert (sets status to TRASHED).

#### Restore an alert

- Permission: None
- `POST /api/alerts/:id/restore`
- Restores an archived or trashed alert back to ACTIVE status.

### Reminders

Reminders are independent of daily logs and are used to set project-level reminders that generate alerts when due.

#### View all reminders

- Permission: `projects:view`
- `GET /api/reminders`
- Returns a list of reminders, filterable by `projectId` query parameter.

#### Create a reminder

- Permission: `projects:view`
- `POST /api/reminders`
- Creates a new reminder for a project with a title, message, and reminder date.

#### Update a reminder

- Permission: `projects:view`
- `PATCH /api/reminders/:id`
- Updates a reminder. Can only be updated by the user who created it.

#### Delete a reminder

- Permission: `projects:view`
- `DELETE /api/reminders/:id`
- Deletes a reminder. Can only be deleted by the user who created it.

#### Complete a reminder

- Permission: `projects:view`
- `POST /api/reminders/:id/complete`
- Marks a reminder as completed.

### Cron Jobs

The following cron jobs run on the backend:

#### Daily reminder alert cron (midnight daily)

- Checks all incomplete reminders where `reminderDate` is today or in the past.
- Creates an alert of type `REMINDER_DUE` for the user who created the reminder.

#### Daily billing alert cron (midnight daily)

- For projects with `isRecurringBilling = true`:
  - Checks if today matches the project's `pencilCopyMonthlyDate` (adjusted for month length — if the date exceeds the month's days, uses the last day of the month).
  - Creates an alert of type `PENCIL_COPY_DUE` for users with the `accounts_receivable` permission.
  - Checks if today matches the project's `invoiceMonthlyDate` (same adjustment).
  - Creates an alert of type `FINAL_INVOICE_DUE` for users with the `accounts_receivable` permission.

#### Unread alert email digest cron (8am Monday–Friday)

- Checks all users who have active (status = ACTIVE) alerts.
- Sends a digest email via Resend summarizing active alerts for each user.

### Admin

#### View the admin page

- Permission: None
- `GET /api/admin`
- Displays a page with the following information:
  - Account subscription status
  - List of users and their permissions
  - Ability to assign permissions to other users

#### Update user permissions

- Permission: None
- `POST /api/admin/update-user-permissions`
- Updates the permissions of a user.

### Bug Reporting

An in-app bug reporter available to all authenticated users on both the web app and PWA. Appears as a floating, draggable circular button in the bottom-right corner of the screen.

#### Submit a bug report

- Permission: None (any authenticated user)
- `POST /api/bug-reports`
- Creates a `BugReport` record in the database and sends an email notification to the dev team (andrew@cursive.team, rachel@cursive.team, vivek@cursive.team).
- The frontend automatically captures context data in rolling in-memory buffers:
  - Navigation history (last 10 pages visited with timestamps)
  - API call history (last 20 calls with method, URL, status code, and duration)
  - Console errors (last 10 errors with message and stack trace)
- On submission, the bug report includes: user's description, optional screenshots (uploaded to S3), current page, all captured context, browser user agent, and window dimensions.
- Email delivery is best-effort — if it fails, the DB record is still saved and the user sees a success response.

**Frontend components:**

- `apps/web/src/components/bug-reporter.tsx` — Web floating button + dialog
- `apps/pwa/src/components/bug-reporter.tsx` — PWA floating button + dialog (positioned above bottom tab bar)
- `apps/web/src/lib/activity-tracker.ts` — Web activity capture module
- `apps/pwa/src/lib/activity-tracker.ts` — PWA activity capture module

## 6. Views

This section describes the views of the app, including the pages and components that make up the web and mobile apps.

### Web App

#### Login Page

Initial page with unauthenticated user has a login form with email and password fields. Users can sign up with an invite code sent to their email. Users can reset their password if they forgot it.

#### Home Page

The home page includes links to the following modules, which are viewable based on permission access:

- Projects (requires `projects:view` permission) — unified view with customers as first sub-view
- Time (no permission required)
- Credit Card Expenses (no permission required)
- Daily Logs (no permission required)
- T&M (no permission required)
- Accounts Receivable (requires `accounts_receivable` permission)
- Accounts Payable (requires `accounts_payable` permission)
- Payroll (requires `payroll` permission)
- Approvals (requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, `admin`) — shows badge with pending approval count, refreshed on navigation
- Alerts (requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, `admin`) — shows badge with unread alert count, refreshed on navigation
- My Payroll (no permission required) — employee's own payroll history and PTO balance
- Employees (requires `employees:view_field`, `employees:view_all`, `employees:create_field`, or `employees:create_all` permission)
- Admin (requires `admin` permission)
-

#### Employees

The default employees view is accessible to users with `employees:view_field`, `employees:view_all`, `employees:create_field`, or `employees:create_all`. Users with field-scoped permissions (`employees:view_field` / `employees:create_field`) see only field employees. Users with all-scoped permissions (`employees:view_all` / `employees:create_all`) see all employees. The list view shows active employees only. The "Create Employee" button is visible to users with `employees:create_field` or `employees:create_all`.

On the employee detail page, users with edit access can delete an employee via a confirmation dialog. Deleting an employee performs a soft-delete (`isActive = false`) and removes that employee from the default employees list.

On the employee detail page, admins have a **Roles / Permissions** action that links to the Admin permissions editor with that employee preselected so permissions can be adjusted directly from employee context.

Employee create and edit forms display **conditional PTO fields** based on pay type: hourly employees see PTO hours fields (Vacation Hours, Holiday Hours, Sick Hours, Personal Hours), while salary employees see PTO days fields (Vacation Days, Holiday Days, Sick Days, Personal Days). The employee detail page also displays PTO balances using the appropriate unit — hours for hourly employees, days for salary employees.

#### Projects (merged with Customers)

The Projects module consolidates the old Customers and Projects views into a single unified view. The entry point is the customer list, from which you navigate into a customer's projects.

##### Customer List (Projects entry point)

- Permission: `projects:view` or `customers:create`
- Page: `/projects`
- Displays a list of customers alongside with a "Create Customer" button to users with the `customers:create` permission. Clicking a customer navigates to the customer detail page showing their projects.
- **Sorting**: Customers are sorted by `customerNumber` (ascending) by default.
- **Active/Archived tabs**: The customer list has Active and Archived tabs. Active shows customers with `isActive = true`, Archived shows `isActive = false`. Users with `customers:create` permission can archive/unarchive customers from the customer detail page.
- **Address display**: Customer addresses are displayed multi-line (street on first line, city/state/zip on second line) parsed from the comma-separated address string.

##### Customer Detail

- Permission: `projects:view` or `customers:create`
- Page: `/projects/customers/:id`
- Displays the customer's detailed information and a list of their projects, along with an edit and delete button to users with the `customers:create` permission. Clicking on a project redirects to the project details page. Includes a "Create Project" button for users with the `projects:create` permission.
- **Archive/Unarchive**: Users with `customers:create` permission can archive or unarchive a customer from the action menu. Archived customers show an "Archived" badge. Address is displayed multi-line.

##### Create a Customer

- Permission: `customers:create`
- Page: `/projects/customers/create`
- Creates a new customer.

##### Edit a Customer

- Permission: `customers:create`
- Page: `/projects/customers/:id/edit`
- Edits the customer.

##### Project Details

- Permission: `projects:manager`
- Page: `/projects/:id`

The projects detail page includes a "Send to Billing" button that creates billing entries from approved items (time, expenses, change orders, T&M). It also includes a reminders section for creating and managing project-level reminders.

The projects detail page includes the following different tabs, each of which have CRUD operations:

- Project details + financial summary
- Labor
- Materials and tools
- Committed costs
- Change orders
- T&M

###### Project Details + Financial Summary

Displays the project's details (including estimate fields: estimateNumber, estimateMaterialAmount, estimateSubcontractorAmount, estimateRentalAmount, estimateToolsGeneralAmount) and financial summary with budget vs spent breakdowns. Note: `projectBidAmount` is displayed as "Estimate Amount" in the UI (no schema rename needed).

###### Labor

This tab summarizes labor for a given project and is derived from TimeEntry data but also includes the labor summary fields for the project.

There are also CRUD operations for creating/editing/deleting time entries for the project. When submitting time entries, the user is shown a confirmation page that highlights entries outside normal values (non-first shift, overtime/double time, straight time over 40 hours, auto-corrected PTO, weekend standard time). The user can go back to make adjustments or confirm submission.

Admin-only columns (pay classification, hourly rate) are only visible to supervisors and users with the `payroll` permission.

###### Materials and Tools

The materials and tools tab displays a list of materials and tools used on the project, and is fetched from the MaterialEntry model.

There are also CRUD operations for creating/editing/deleting materials and tools for the project.

###### Committed Costs

The committed costs tab displays a list of committed costs for the project, and is fetched from the CommittedCostEntry model.

There are also CRUD operations for creating/editing/deleting committed costs for the project.
The create/edit flow includes vendor selection, PO number/amount, description, retainage fields, and amount invoiced with currency-formatted inputs.

###### Change Orders

The change orders tab displays a list of change orders for the project, and is fetched from the ChangeOrderEntry model.

There are also CRUD operations for creating/editing/deleting change orders for the project.

###### T&M

The T&M tab displays a list of T&M sheets for the project, and is fetched from the TmSheet model.

There are also CRUD operations for creating/editing/deleting T&M sheets for the project. When creating a T&M sheet, the signer is selected from a dropdown of customer representatives with `canSignTm = true` for the project's customer. Selecting a representative auto-populates the name, email, and phone fields, and sends the `signerName` for display above the signature line on the T&M PDF.

##### Create a Project

- Permission: `projects:create`
- Page: `/projects/create`
- Creates a new project. Validation errors from the backend are surfaced as field-level errors (e.g., "Job number already exists") rather than a generic toast message.

##### Export project data

Users with the `projects:manager` permission can export all the data of a projected, including the snapshotted derived fields, into an Excel sheet which matches the "New Job Tracking Template" listed in the References section.

#### Time (Web)

- Permission: None
- Page: `/time`
- Weekly timesheet grid view with a week selector (Mon-Sun, cannot navigate to future weeks) and a dynamic grid where each row represents an employee+project combination with a per-row shift selector.
- Shift Differential is entered per row via a dropdown (`1st Shift`, `2nd Shift`, `3rd Shift`) rather than day-level checkboxes.
- Users with management/payroll permissions see editable Home Base, Pay Classification, and Benefits dropdown columns on each row (defaulted from the selected employee). Foremen/field users do not see these columns.
- **Customer → Project hierarchical select**: Project selection is a two-step process — first select a customer, then select a project belonging to that customer. This prevents long flat project lists.
- Each row has 7 day columns (Mon-Sun) with ST/OT/DT sub-columns for hour entry, plus expandable PTO inputs per day.
- **Weekend warnings**: Saturday and Sunday hour inputs display amber highlighting and tooltips when non-standard hour types are entered (e.g., ST on Saturday, ST or OT on Sunday).
- **PTO self-only restriction**: PTO toggle buttons only appear when the selected employee is the currently logged-in user. Users cannot enter PTO for other employees.
- Shows existing entries for the selected week in a read-only summary table below the entry grid.
- **Submit for Approval**: The "Submit for Approval" button creates a TimeSheet via `POST /api/time-sheets` with all grid entries bundled, then immediately submits it via `POST /api/time-sheets/:id/submit`. This advances the sheet to SUBMITTED status and all entries to SENT_TO_SUPERVISOR, making them visible to the supervisor in the "My Reports" tab and the Approvals page.
- **Searchable dropdowns** for employee and project selection (client-side filterable select components).
- **Undo delete**: When deleting a time entry, the entry is hidden immediately and an 8-second toast with an "Undo" button is shown. The actual API delete call is delayed until the toast expires. Clicking "Undo" cancels the delete and restores the entry.

#### Credit Card Expenses (Web)

- Permission: None
- Page: `/expenses`
- Allows office users to view and manage material, rental, tools & general, and subcontractor expense entries. Shows entries the user has created, entries for employees they supervise, or all entries if they have the `accounts_payable` permission.
- Supports creating, editing, and deleting entries with OCR-assisted receipt upload.

#### Daily Logs (Web)

- Permission: None
- Page: `/daily-logs`
- Allows office users to view and manage daily log entries.
- In **Project Details → Daily Logs** (`/projects/:id`), daily log rows are clickable and open a detail modal showing:
  - Work performed (full notes)
  - Subcontractor table including crew size and hours
  - Attached photos as thumbnails with click-to-expand preview modal

#### T&M (Web)

- Permission: None
- Page: `/tm-sheets`
- Allows office users to view and manage T&M sheets.
- **List view** (`/tm-sheets`): Shows all T&M sheets in a sortable table with T&M #, project, description, employee count, customer rep, and created date. Rows are clickable to navigate to the detail/edit page. "New T&M Sheet" button navigates to `/tm-sheets/new`. Includes filters for customer (dropdown), start date, and end date, with a "Clear Filters" button.
- **New T&M Sheet** (`/tm-sheets/new`): Full-page entry form matching mobile functionality:
  - Customer → Project hierarchy (two selects)
  - Description textarea
  - **Employees section**: Add/remove employee rows with employee select, date, ST/OT/DT hours. At least one employee with hours required.
  - **Equipment section**: Add/remove equipment rows with name, date, quantity.
  - **Materials section**: Add/remove material rows with name, date, unit of measure, quantity.
  - **Subcontractors section**: Add/remove subcontractor rows with name, date, hours.
  - Photos/documents upload (FileUpload component)
  - Customer representative: select from customer reps dropdown (fetched by customer ID) or manual entry
  - **Signature capture**: Canvas-based signature pad (using `signature_pad` library) with modal overlay, clear/cancel/done controls
  - Action buttons: Save as Draft / Create T&M Sheet
- **Edit/View T&M Sheet** (`/tm-sheets/[id]`): Same form pre-populated with existing data. Draft sheets are fully editable with Save Changes and Finalize & Send buttons. Finalized sheets are read-only with Download PDF option.
- **Spectra employee signer** (optional): T&M sheets support an optional internal Spectra employee signature before the customer signature. Schema fields: `spectraSignerEmployeeId` (FK to Employee), `spectraSignerName` (frozen at save), `spectraSignatureUrl` (uploaded signature image). On both web and mobile, a "Spectra Employee Signer" section allows selecting an employee and capturing their signature via canvas/modal. The backend looks up the employee name and uploads the signature to storage.
- **Customer rep filtering**: Customer representative dropdowns on both web and mobile filter to only show reps with `canSignTm: true`.
- **Complete checkbox**: T&M sheets have an `isComplete` boolean field (default false). Both web and PWA forms include YES/NO radio options to mark the sheet as complete. The sheet must be marked YES before it can be finalized — the backend returns 400 if `isComplete` is false when finalizing. The "Finalize" button is disabled until YES is selected.
- **Draft workflow**: T&M sheets can be saved as drafts (`isDraft: true`) which skip PDF generation and email. Draft sheets show a "Draft" badge. Finalize saves changes then calls `POST /api/tm-sheets/:id/finalize` to lock the sheet and start the signature workflow (no email is sent on finalize).
- **Employee signature (optional)**: After finalize, the user can capture the Spectra employee signature or click "Skip Employee Signature" to proceed without it.
- **Customer signature**: The user can (1) capture customer signature in-person, (2) click "Email for Signature" to send a sign link to a selected customer rep (modal with rep dropdown), or (3) click "Submit without Customer Signature" to complete without customer sign-off. When "Email for Signature" is used, the customer rep receives an email with a unique link to `/tm-sign/[id]?token=xxx` — a public page (no login required) where they can view the T&M summary and sign inline. The link expires in 7 days.
- **Re-send for Signature**: After sending the signature request email, the page shows "Email was sent to X" and a "Re-send for Signature" button to resend the link.

### Accounts Receivable

- Permission: `accounts_receivable`
- Page: `/accounts-receivable`
- Split-view layout (`flex-col lg:flex-row`):
  - **Left panel (~3/4 width):** Three-level Customer → Project → Detail navigation.
    - Customer list with name, address, created date.
    - Project list (active/completed) with job number, name, dates, and billing schedule.
    - Project detail with summary cards (billed/received/outstanding), recurring billing schedule editor, billing entry CRUD, and explicit journey actions:
      - **Submit Pencil Copy** action to create a pencil copy entry
      - **Mark as Final Copy** action on pencil copy rows to advance to final stage
    - Billing schedule editor uses date pickers for **Pencil Copy Due Date** and **Final Invoice Due Date** (stored as recurring monthly day-of-month under the hood).
  - **Right panel (~1/4 width):** Scrolling billing event log fetched from `GET /api/billing/events`.
    - Includes **List** and **Calendar** views for due dates.
    - Calendar view supports month navigation and day selection for due-date verification.
    - In project detail context, calendar view shows that project's recurring due-date markers (Pencil/Final) for easier verification.
    - List view shows upcoming pencil copy and invoice due dates sorted by date (overdue first).
    - Each event shows date, stage badge (Pencil Copy/Invoice), job number, and customer name. Smart billing labels display "Monthly" for recurring or "Final Invoice" for non-recurring projects.
    - Overdue items highlighted with danger styling.
    - Clicking an event navigates the left panel directly to that project's detail view.
    - Refreshes automatically after any billing entry CRUD operation.

### Accounts Payable

- Permission: `accounts_payable`
- Page: `/accounts-payable`
- Follows Customer → Project navigation pattern (same as the Projects module).
- Displays customers first, then their projects, then committed costs and expenses for a selected project.
- Expenses can be linked to POs where applicable (via the `poNumber` field on MaterialEntry).
- **Apply to Committed Costs toggle**: When creating material or subcontractor entries, an "Apply to Committed Costs" checkbox links the entry to an existing committed cost PO via `committedCostEntryId`. Shows a dropdown of committed cost POs for the project when enabled.
- **Expense-to-committed-cost reflection**: Approved expenses can be edited from the Accounts Payable expense list to enable "Apply to Committed Costs", select a committed cost PO, and align PO number. Saving this edit automatically updates the linked committed cost's `amountInvoiced` and refreshes the project totals.

### Payroll

- Permission: `payroll`
- Page: `/payroll`
- Displays two sections:
  1. **Pending approval** — time entries submitted for payroll approval, grouped by week ending date (auto-picks the next upcoming week if no week is selected). For each week, shows a summary of all employees and their total ST/OT/DT/PTO hours. Includes a "Run Payroll" button (disabled until all time entries for that week are in APPROVED_BY_PAYROLL status). Clicking "Run Payroll" opens a dialog with a payroll tax rate input (pre-filled at 7.65%), then calls `POST /api/payroll/run` with the tax rate and creates the PayrollRun with frozen PayrollEntries.
  2. **Completed payroll runs** — list of past PayrollRun records with weekEndingDate, runDate, and total amounts. Each has an "Export CSV" button (`GET /api/payroll/:id/export-csv`) to download a QuickBooks journal entry CSV and an "Unlock" button (`POST /api/payroll/:id/unlock`) for corrections. Checkboxes allow selecting multiple runs for a bulk CSV export via `POST /api/payroll/export-bulk-csv`.
- Clicking into a completed payroll run navigates to a detail page (`/payroll/:payrollRunId`) showing:
  - Week ending date, run date, locked status, and editable payroll tax rate
  - Employee table with name, employee number, hours, labor cost, benefits, tax, and total
  - "Download CSV" button for QuickBooks journal entry export
  - Clicking an employee row navigates to their individual weekly view
- Time sheets are split into two sections: hourly employees and salaried employees. Salaried employees have a daily rate calculated as `annualSalary / 260` and show differently on the payroll report.

#### Individual Employee Weekly View

- Permission: `payroll`
- Page: `/payroll/:payrollRunId/employee/:employeeId`
- Displays data from the frozen PayrollEntry and PayrollBenefitSnapshots:
  - Employee name, number, frozen home base, pay classification, and hourly rate
  - Time entries grouped by project, showing:
    - Project name and job number
    - Hours per day (Mon–Sun) broken down by ST/OT/DT
    - Total hours for the project
  - Weekly totals: total ST, OT, DT hours, total labor cost
  - PTO breakdown: vacation, holiday, sick, personal hours and total PTO cost
  - Benefits breakdown: each PayrollBenefitSnapshot showing title, rate, hours applied, calculated amount (with note if benefits were applied to PTO)
  - Deductions breakdown: same format, for employee deductions
  - Payroll tax amount

### Calendar Page

A shared calendar for tracking company events, PTO, meetings, holidays, and training. Supports full-day, multi-day, and timed events, all displayed in Eastern time.

- Permission: `calendar:view` required to see the calendar; `calendar:edit` required for create/edit/delete
- Page: `/calendar`
- Month grid with event indicators, day selection, and event list below
- Events are categorized by type: **PTO**, **Meeting**, **Holiday**, **Training**, **Other** — each with a distinct color
- Category filter chips allow toggling visibility of each event category
- Create/edit dialog with title, category select, all-day toggle, start/end date+time, and notes
- Events are stored in the `CalendarEvent` model with a `category` field and queried by month overlap
- Approved time-off requests automatically create PTO calendar events

### Alerts Page (Web)

- Permission: Requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, or `admin`
- Page: `/alerts`
- Displays project/billing-focused alerts for office workflows:
  - Vendor invoice due notifications
  - Pencil copy due notifications
  - Monthly/final invoice due notifications
  - Recurring billing reminders
  - Project completed / ready-for-billing notifications
- Supports **Unread / Read / Archived** filters mapped to alert statuses:
  - Unread = `ACTIVE`
  - Read = `ARCHIVED`
  - Archived = `TRASHED`
- Supports per-alert actions:
  - **Mark as Read** (Unread → Read)
  - **Archive** (Read → Archived)
  - **Undo Archive** (Archived → Read)
- Supports bulk actions:
  - **Mark All as Read** from the Unread filter
  - **Archive All** from the Read filter
- Alerts with a `linkUrl` are clickable and navigate to the relevant project or billing context.

### Approvals Page

- Permission: Requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, `admin`, or being a supervisor (has subordinates)
- Page: `/approvals`
- Allows a user to view and resolve pending approvals (time entries, expenses, and time-off requests).
- **Time Off tab**: Supervisors and admins can approve/deny pending time-off requests. Approving a request auto-creates a PTO calendar event and sends an alert to the employee.
- **Receipt thumbnails**: Expense approval cards display an inline thumbnail of the receipt image (if `receiptUrl` exists). Clicking the thumbnail opens a modal with the full-size image.

### My Payroll Page (Employee Self-Service)

- Permission: None (all authenticated users)
- Page: `/my-payroll`
- Displays the authenticated employee's payroll history (all PayrollEntry records) and current PTO balance.
- **Request Time Off**: Button opens a dialog to submit a time-off request (type, employee, start/end date, notes). Employees can request for themselves; supervisors can also request on behalf of subordinates.
- **Time Off Requests** table shows the user's submitted requests with type, employee, dates, status badge, and requested date.
- Time-off requests are routed to the requester's supervisor for approval via the Approvals page.
- Shows week ending date, hours breakdown, pay amounts, and running totals.
- Visible to all users in the sidebar navigation.

### Admin Page

The admin page is accessible to users with the `admin` permission and displays a page with the following information:

- Account subscription status
- List of users and their permissions
- Ability to assign permissions to other users
- **Home Bases** tab: manages home bases. Each home base is displayed as an expandable card — clicking a home base reveals the pay classifications nested under it. Pay classifications are managed directly within the home base context (no standalone pay classifications tab).
- **Benefits** tab: manages benefit packages. Each benefit is displayed as an expandable card — clicking a benefit reveals the line items (benefit and deduction entries) nested under it. Line items can be created and deleted inline via `POST /api/admin/benefits/:benefitId/line-items` and `DELETE /api/admin/benefits/:benefitId/line-items/:id`.
- **QB Account Mappings** tab: manages the mapping between departments and QuickBooks account numbers for each cost type (Gross Pay, Benefits, Payroll Tax, Workers Comp). Supports create (upsert) and delete operations via `POST /api/admin/qb-account-mappings` and `DELETE /api/admin/qb-account-mappings/:id`.
- **Departments** tab: manages dynamic departments (CRUD). Default departments: FIELD, OFFICE, ESTIMATING. Supports creating new departments and soft-deleting existing ones.

Admins can edit user permissions, QB account mappings, departments, home bases, benefits, and pay classifications from this page.

- Permission: `admin`
- Page: `/admin`

### Mobile App

The mobile app is meant for work on the go, and has the following views. The mobile app is primarily targeted at iPad/iPhone (iOS) with Android as a secondary priority.

#### Login Page

Initial page with unauthenticated user has a login form with email and password fields. Users can sign up with an invite code sent to their email. Users can reset their password if they forgot it.

#### Home Page

The home page includes a scrollable bottom navigation bar with the following icons/modules:

- Time
- Credit Card Expenses
- Daily Logs
- T&M
- Approvals
- Alerts
- Create Project
- Settings (includes sign out)

By default, the home page shows the Time module.

#### Time

- Permission: None
- The Time tab has two views:
  1. **Calendar/list view** (`index.tsx`): Day-by-day view with week navigation and day selector. Shows time entries for the selected day. FAB buttons to add a single entry or open the weekly batch timesheet.
  2. **Weekly timesheet** (`time-sheet.tsx`): Week selector (Mon-Sun, cannot navigate to future weeks). Dynamic rows, each with customer → project → employee selection, a per-row shift selector, and 7 day columns with ST/OT/DT numeric inputs. Expandable PTO section per row for Vacation/Holiday/Sick/Personal hours per day. Phone layout has horizontal scrolling for day columns; tablet shows more at once. Submit creates entries via POST for each non-empty day/row. **Undo delete**: same toast-based undo pattern as web (8s window) for time entry deletion.
- Single entry view (`time-entry.tsx`) for quick individual time entry creation/editing.

#### Credit Card Expenses

- Permission: None
- Page: `/expenses`
- Project selection follows Customer → Project pattern (active only).
- Allows a user to select a project and create material, rental, tools & general, and subcontractor expense entries for the project.
- Supports camera capture or file upload of a receipt. The system uses Reducto OCR to extract date, vendor, amount, and PO number from the image. Extracted fields are shown for the user to review and edit before submitting.

#### T&M

- Permission: None
- Page: `/tm`
- Project selection follows Customer → Project pattern (active only).
- Allows a user to select a project and create a T&M ticket for the project.
- Includes a signature capture section using `react-native-signature-canvas` — opens a full-screen signature pad modal where the customer representative can sign. The signature is saved as base64 PNG data and uploaded to storage on submit.
- **Draft workflow**: "Save as Draft" option saves without generating PDF or sending email. Draft sheets show a "Draft" badge and a "Finalize" action.

#### Daily Logs

- Permission: None
- Page: `/daily-logs`
- Project selection follows Customer → Project pattern (active only).
- Allows a user to select a project and create a daily log for the project.
- Daily log detail/edit screen (`/daily-logs/[id]`) remains editable for the creator at all times, including across multiple revisit/save cycles (no date-based lockout).
- Subcontractor rows include name and crew size fields to capture worker count for the day.
- When creating a new daily log, an optional "Set Reminder" toggle section is available. When enabled, shows title (prefilled with "Follow up: [project name]"), date, and optional message fields. On submit, creates a Reminder via `POST /api/reminders` linked to the project. The existing cron job handles creating REMINDER_DUE alerts when the date arrives.

#### Approvals

- Permission: Requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, `admin`, or being a supervisor
- Page: `/approvals`
- Allows a user to view and resolve approvals for the current user, including time-off requests for supervisors.
- **Badge**: The Approvals tab icon shows a count badge with pending approvals (including time-off requests), refreshed on navigation.

#### Calendar

- Permission: `calendar:view` required to see the calendar tab; `calendar:edit` required for create/edit/delete
- Page: `/calendar` (tab) + `/calendar-event` (form screen)
- Month grid with event dots (colored by category), day selection, and event list for the selected day
- Category filter chips (PTO, Meeting, Holiday, Training, Other) for toggling event visibility
- Tapping an event navigates to detail/edit (edit actions require `calendar:edit`)

#### Alerts

- Permission: Requires at least one of `projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, or `admin`
- Page: `/alerts`
- Allows a user to view alerts for the current user, including reminder alerts, billing alerts, and approval alerts.
- Displays Active and Trash tabs, filtering by alert status (ACTIVE vs TRASHED).
- Alerts with a `linkUrl` are clickable and navigate to the relevant page.
- Tapping an alert can archive or trash it. Trashed alerts can be restored.

#### Create Project

- Permission: `projects:create`
- Page: `/create-project`
- Allows a user to create a new project from the mobile app. Project selection follows Customer → Project pattern (select customer first, then create project under that customer).

#### Settings

- Page: `/settings`
- Includes sign out functionality and app settings.

### PWA (Progressive Web App)

The PWA (`apps/pwa`) is a 1:1 clone of the mobile app built as a Next.js Progressive Web App. It provides the same field-worker experience as the native mobile app, installable directly from a URL via "Add to Home Screen" — no app store required. Uses `@ducanh2912/next-pwa` for service worker and offline shell caching.

The PWA has its own UI components (not shared with web or mobile per project guidelines), styled with Tailwind CSS for a mobile-first layout. Auth uses BetterAuth browser client with HTTP-only cookies (same as web app). Uses `signature_pad` for T&M signature capture (replacing React Native's signature canvas). File uploads use standard `<input type="file">` with camera capture support.

**Navigation:** Bottom tab bar with 9 tabs: Home, Time, Expenses, Daily Logs, T&M, Approvals, Calendar, Alerts, Settings. Approvals and Alerts are only shown for users with management/office permissions (`projects:manager`, `payroll`, `accounts_payable`, `accounts_receivable`, `admin`).

**Offline entry behavior (PWA):**

- Daily Logs, Credit Card Expenses, and T&M creation flows support offline-safe submission in the PWA.
- If a create/finalize action is attempted while offline, the app shows a clear offline toast and saves the request locally in a browser queue (`localStorage`).
- Queued entries auto-sync when connectivity is restored (triggered by browser online events), with a success toast indicating synced item count.
- For T&M, clicking **Finalize** while offline preserves the submission as a synced draft and prompts the user to finalize once back online.

**Screens (1:1 with mobile app):**

- Auth: Login, Signup, Forgot Password
- Home: Dashboard with welcome message and quick-link cards (`/`)
- Time: Entry list (`/timesheets`), new/edit time entry, time sheet detail
- T&M: Sheet list, new sheet (with signature capture), sheet detail with finalize/PDF
- Expenses: List, new entry, detail
- Daily Logs: List, new entry, detail/edit (creator can always edit existing logs)
- Approvals: List (with "Employee Summary" sub-tab), time sheet approval detail
- Calendar: Month view, new/edit event, event detail
- Alerts: List with active/trash filtering
- Settings: App settings + sign out

## 7. References

All references are located in the `references` folder. Please read the descriptions of the references before starting a task, then read the reference files if relevant. These are the current references:

- Project Spec - Spectra - 2_4_26.docx: The source of truth for the project spec, approved by the client. Describes main workflows and deliverables we must achieve.
- New Job Tracking Template.xlsx: The template for the new job tracking system which describes the fields and data that should be tracked for a project. We do not have to match all the fields here (except when we export a project it should be a copy of this template). The Project Spec remains the source of truth for the project structure and functionality.
- Individual Employee Weekly Time Sheet.xlsx: Describes fields and data which comprise an employee's weekly time sheet. Again, we do not have to match all the fields here - the project spec is the source of truth.
- Weekly Time sheet.xlsx: Describes fields and data which comprise a weekly time sheet. Again, we do not have to match all the fields here - the project spec is the source of truth.
- Vince Check-in 2_12_26.docx: Call transcript from check-in with Vince (client) on 2/12/26. Contains answers to open questions and new feature requests that have been incorporated into this spec.
- Vince Check-in 2_19_26.docx: Call transcript from check-in with Vince (client) on 2/19/26. Contains additional feature requests and refinements incorporated into this spec (dynamic departments, T&M drafts, payroll overrides, self-service payroll, approval badges, searchable dropdowns, receipt thumbnails, grace period for closed projects, undo delete, PM supervisor assignment).

## 8. TODO

-
