-- A 3D model published from an apps/fd/public folder (`pnpm models:sync`) records which one.
ALTER TABLE "ProductModel" ADD COLUMN "publicSource" TEXT;
CREATE UNIQUE INDEX "ProductModel_publicSource_key" ON "ProductModel"("publicSource");
