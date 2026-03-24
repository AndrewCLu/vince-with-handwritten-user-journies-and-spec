-- CreateTable
CREATE TABLE "BugReport" (
    "id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "currentPage" TEXT NOT NULL,
    "screenshotUrls" TEXT[],
    "navigationHistory" JSONB NOT NULL DEFAULT '[]',
    "apiCallHistory" JSONB NOT NULL DEFAULT '[]',
    "consoleErrors" JSONB NOT NULL DEFAULT '[]',
    "userAgent" TEXT NOT NULL,
    "windowWidth" INTEGER NOT NULL,
    "windowHeight" INTEGER NOT NULL,
    "reporterUserId" TEXT NOT NULL,
    "reporterName" TEXT NOT NULL,
    "reporterEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BugReport_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "BugReport" ADD CONSTRAINT "BugReport_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
