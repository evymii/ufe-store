-- Lossless master of each model's current file, kept in the private archive (R2 / local), and
-- the optimisation report (original → master → web copy sizes and encodings).
ALTER TABLE "ProductModel" ADD COLUMN "masterKey" TEXT;
ALTER TABLE "ProductModel" ADD COLUMN "masterBytes" INTEGER;
ALTER TABLE "ProductModel" ADD COLUMN "optimization" JSONB;
