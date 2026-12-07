-- Saved designs can be shared: staff approve them before the public gallery shows them.
CREATE TYPE "DesignSharing" AS ENUM ('PRIVATE', 'PENDING', 'PUBLIC', 'REJECTED');

ALTER TABLE "Design" ADD COLUMN "sharing" "DesignSharing" NOT NULL DEFAULT 'PRIVATE';
ALTER TABLE "Design" ADD COLUMN "sharedVersion" INTEGER;
ALTER TABLE "Design" ADD COLUMN "publicVersion" INTEGER;
ALTER TABLE "Design" ADD COLUMN "reviewedAt" TIMESTAMP(3);
CREATE INDEX "Design_sharing_idx" ON "Design"("sharing");
CREATE INDEX "Design_publicVersion_idx" ON "Design"("publicVersion");

ALTER TABLE "DesignVersion" ADD COLUMN "previewAssetId" TEXT;
ALTER TABLE "DesignVersion" ADD CONSTRAINT "DesignVersion_previewAssetId_fkey" FOREIGN KEY ("previewAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
