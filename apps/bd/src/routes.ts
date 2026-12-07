import { Router } from "express";
import { requireAuth } from "./middleware/auth";
import { authRouter } from "./modules/auth/auth.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import * as products from "./modules/products/products.controller";
import * as categories from "./modules/categories/categories.controller";
import * as designs from "./modules/designs/designs.controller";
import * as orders from "./modules/orders/orders.controller";
import * as settings from "./modules/settings/settings.controller";
import * as content from "./modules/content/content.controller";
import * as studio from "./modules/studio/studio.controller";
import { authLimiter, checkoutLimiter } from "./middleware/rate-limit";
import { prisma } from "./config/prisma";

export const apiRouter = Router();

apiRouter.get("/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ data: { status: "ok", time: new Date().toISOString() } });
});

apiRouter.use("/auth", authRouter);

apiRouter.get("/categories", categories.listPublic);
apiRouter.get("/products", products.list);
// Before /products/:slug so "facets" is not read as a slug.
apiRouter.get("/products/facets", products.facets);
apiRouter.get("/products/:slug", products.getBySlug);
apiRouter.get("/products/:id/configuration", products.getConfiguration);

apiRouter.get("/gallery/designs", designs.gallery);
apiRouter.get("/gallery/designs/:id", designs.galleryDesign);
apiRouter.get("/designs", requireAuth, designs.list);
apiRouter.post("/designs", requireAuth, designs.create);
apiRouter.get("/designs/:id", requireAuth, designs.get);
apiRouter.put("/designs/:id", requireAuth, designs.update);
apiRouter.delete("/designs/:id", requireAuth, designs.remove);

// Guest checkout: no account needed. The buyer's details travel with the order.
apiRouter.post("/cart/quote", orders.quote);
apiRouter.post("/orders", checkoutLimiter, orders.checkout);
apiRouter.get("/orders/:number", authLimiter, orders.lookup);

// Payment + pickup details shown on order confirmation.
apiRouter.get("/store/settings", settings.get);
// Editable Home section content (Admin › Content), defaults included.
apiRouter.get("/content/home", content.home);
apiRouter.get("/studio/garments", studio.garments);

apiRouter.use("/admin", adminRouter);
