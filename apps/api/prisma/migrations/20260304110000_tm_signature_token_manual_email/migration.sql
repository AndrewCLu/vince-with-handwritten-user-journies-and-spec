-- AlterTable: Make customerRepresentativeId nullable and add manual email fields
ALTER TABLE "TmSignatureToken" ALTER COLUMN "customerRepresentativeId" DROP NOT NULL;

ALTER TABLE "TmSignatureToken" ADD COLUMN "recipientEmail" TEXT;
ALTER TABLE "TmSignatureToken" ADD COLUMN "recipientName" TEXT;
