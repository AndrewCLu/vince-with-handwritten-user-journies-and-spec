-- DropForeignKey
ALTER TABLE "AlertRecipient" DROP CONSTRAINT "AlertRecipient_userId_fkey";

-- DropForeignKey
ALTER TABLE "AlertPreference" DROP CONSTRAINT "AlertPreference_userId_fkey";

-- AddForeignKey
ALTER TABLE "AlertRecipient" ADD CONSTRAINT "AlertRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertPreference" ADD CONSTRAINT "AlertPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
