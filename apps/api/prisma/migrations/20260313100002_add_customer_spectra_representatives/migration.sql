-- CreateTable
CREATE TABLE "CustomerSpectraRepresentative" (
    "id" TEXT NOT NULL,
    "customerId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerSpectraRepresentative_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerSpectraRepresentative_customerId_employeeId_key" ON "CustomerSpectraRepresentative"("customerId", "employeeId");

-- AddForeignKey
ALTER TABLE "CustomerSpectraRepresentative" ADD CONSTRAINT "CustomerSpectraRepresentative_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerSpectraRepresentative" ADD CONSTRAINT "CustomerSpectraRepresentative_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
