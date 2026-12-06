-- Named one-tap placement spots per region (editor "quick placement").
ALTER TABLE "PlacementRegion" ADD COLUMN "anchors" JSONB NOT NULL DEFAULT '[]';
