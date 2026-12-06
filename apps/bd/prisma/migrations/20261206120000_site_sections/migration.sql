-- Editable Home section content (Admin › Content). Absent rows fall back to built-in defaults.
CREATE TABLE "SiteSection" (
    "key" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSection_pkey" PRIMARY KEY ("key")
);
