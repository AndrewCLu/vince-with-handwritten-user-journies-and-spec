-- CreateTable
CREATE TABLE "TmSignatureToken" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "customerRepresentativeId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmSignatureToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TmSignatureToken_token_key" ON "TmSignatureToken"("token");

-- CreateIndex
CREATE INDEX "TmSignatureToken_token_idx" ON "TmSignatureToken"("token");

-- CreateIndex
CREATE INDEX "TmSignatureToken_tmSheetId_idx" ON "TmSignatureToken"("tmSheetId");

-- AddForeignKey
ALTER TABLE "TmSignatureToken" ADD CONSTRAINT "TmSignatureToken_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
