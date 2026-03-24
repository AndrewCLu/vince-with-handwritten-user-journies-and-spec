-- CreateTable: Department
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Department_name_key" ON "Department"("name");

-- Seed default departments
INSERT INTO "Department" ("id", "name", "isActive") VALUES
    (gen_random_uuid(), 'FIELD', true),
    (gen_random_uuid(), 'OFFICE', true),
    (gen_random_uuid(), 'ESTIMATING', true);

-- AlterTable: Employee - add departmentId column (nullable initially)
ALTER TABLE "Employee" ADD COLUMN "departmentId" TEXT;

-- Backfill Employee.departmentId from employeeDepartment enum
UPDATE "Employee" SET "departmentId" = d."id"
FROM "Department" d
WHERE "Employee"."employeeDepartment"::text = d."name";

-- Make departmentId NOT NULL after backfill
ALTER TABLE "Employee" ALTER COLUMN "departmentId" SET NOT NULL;

-- Drop old enum column from Employee
ALTER TABLE "Employee" DROP COLUMN "employeeDepartment";

-- AddForeignKey: Employee -> Department
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable: QbAccountMapping - add departmentId column (nullable initially)
ALTER TABLE "QbAccountMapping" ADD COLUMN "departmentId" TEXT;

-- Backfill QbAccountMapping.departmentId from department enum
UPDATE "QbAccountMapping" SET "departmentId" = d."id"
FROM "Department" d
WHERE "QbAccountMapping"."department"::text = d."name";

-- Make departmentId NOT NULL after backfill
ALTER TABLE "QbAccountMapping" ALTER COLUMN "departmentId" SET NOT NULL;

-- Drop old unique constraint
ALTER TABLE "QbAccountMapping" DROP CONSTRAINT IF EXISTS "QbAccountMapping_department_accountType_key";

-- Drop old enum column from QbAccountMapping
ALTER TABLE "QbAccountMapping" DROP COLUMN "department";

-- AddForeignKey: QbAccountMapping -> Department
ALTER TABLE "QbAccountMapping" ADD CONSTRAINT "QbAccountMapping_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex: new unique constraint on QbAccountMapping
CREATE UNIQUE INDEX "QbAccountMapping_departmentId_accountType_key" ON "QbAccountMapping"("departmentId", "accountType");

-- DropEnum: EmployeeDepartment (only if no other references)
DROP TYPE IF EXISTS "EmployeeDepartment";

-- AlterTable: TmSheet - add isDraft
ALTER TABLE "TmSheet" ADD COLUMN "isDraft" BOOLEAN NOT NULL DEFAULT false;
