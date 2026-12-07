-- Designs may target a 3D model without a product (studio garments).
ALTER TABLE "Design" ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE "Design" ADD COLUMN "modelId" TEXT;
ALTER TABLE "Design" ADD CONSTRAINT "Design_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "ProductModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Design" ADD CONSTRAINT "Design_one_garment" CHECK (("productId" IS NULL) <> ("modelId" IS NULL));
