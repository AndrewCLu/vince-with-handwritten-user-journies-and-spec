-- AddForeignKey
ALTER TABLE "TmSignatureToken" ADD CONSTRAINT "TmSignatureToken_customerRepresentativeId_fkey" FOREIGN KEY ("customerRepresentativeId") REFERENCES "CustomerRepresentative"("id") ON DELETE CASCADE ON UPDATE CASCADE;
