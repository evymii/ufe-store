import { Router } from "express";
import { requireAdmin } from "../../middleware/auth";
import { singleUpload } from "../../middleware/upload";
import * as admin from "./admin.controller";
import * as categories from "../categories/categories.controller";
import * as colors from "../colors/colors.controller";
import * as logos from "../logos/logos.controller";
import * as fonts from "../fonts/fonts.controller";
import * as models from "../models/models.controller";
import * as products from "../products/products.admin.controller";
import * as customization from "../customization/customization.controller";
import * as orders from "../orders/orders.controller";
import * as designs from "../designs/designs.controller";
import * as settings from "../settings/settings.controller";
import * as content from "../content/content.controller";
import * as reports from "../reports/reports.controller";

/** Every route below requires an authenticated ADMIN or SUPER_ADMIN. */
export const adminRouter = Router();
adminRouter.use(requireAdmin);

adminRouter.get("/dashboard", admin.dashboard);
adminRouter.get("/audit-logs", admin.auditLogs);
adminRouter.get("/customers", admin.customers);

adminRouter.get("/reports/sales", reports.sales);
// Registered before /orders/:id so "export.csv" is not taken for an order id.
adminRouter.get("/orders/export.csv", reports.ordersCsv);
adminRouter.get("/orders", orders.adminList);
adminRouter.get("/orders/:id", orders.adminGet);
adminRouter.post("/orders/:id/status", orders.changeStatus);

adminRouter.get("/settings", settings.get);
adminRouter.put("/settings", settings.update);

adminRouter.get("/content/home", content.homeAdmin);
adminRouter.put("/content/home/:section", content.updateSection);
adminRouter.delete("/content/home/:section", content.resetSection);
adminRouter.post("/content/images", singleUpload("IMAGE"), content.uploadImage);

adminRouter.get("/categories", categories.listAdmin);
adminRouter.post("/categories", categories.create);
adminRouter.patch("/categories/:id", categories.update);
adminRouter.delete("/categories/:id", categories.remove);

adminRouter.get("/colors", colors.list);
adminRouter.post("/colors", colors.create);
adminRouter.patch("/colors/:id", colors.update);
adminRouter.delete("/colors/:id", colors.remove);

adminRouter.get("/logos", logos.list);
adminRouter.get("/logos/:id", logos.get);
adminRouter.post("/logos", singleUpload("LOGO"), logos.create);
adminRouter.put("/logos/:id/file", singleUpload("LOGO"), logos.replaceFile);
adminRouter.patch("/logos/:id", logos.update);
adminRouter.delete("/logos/:id", logos.remove);

// Design sharing: staff approve share requests before the public gallery shows them.
adminRouter.get("/designs", designs.reviewList);
adminRouter.post("/designs/:id/approve", designs.approve);
adminRouter.post("/designs/:id/reject", designs.reject);

adminRouter.get("/fonts", fonts.list);
adminRouter.post("/fonts", singleUpload("FONT"), fonts.create);
adminRouter.put("/fonts/:id/file", singleUpload("FONT"), fonts.replaceFile);
adminRouter.patch("/fonts/:id", fonts.update);
adminRouter.delete("/fonts/:id", fonts.remove);

adminRouter.get("/models", models.list);
adminRouter.get("/models/:id", models.get);
adminRouter.get("/models/:id/master", models.master);
adminRouter.post("/models", singleUpload("MODEL"), models.create);
adminRouter.put("/models/:id/file", singleUpload("MODEL"), models.replaceFile);
adminRouter.post("/models/:id/validate", models.revalidate);
adminRouter.patch("/models/:id", models.update);
adminRouter.delete("/models/:id", models.remove);

adminRouter.get("/products", products.list);
adminRouter.post("/products", products.create);
adminRouter.get("/products/:id", products.get);
adminRouter.patch("/products/:id", products.update);
adminRouter.patch("/products/:id/status", products.setStatus);
adminRouter.get("/products/:id/readiness", products.readiness);
adminRouter.post("/products/:id/go-live", products.goLive);
adminRouter.delete("/products/:id", products.remove);
adminRouter.post("/products/:id/variants", products.createVariant);
adminRouter.patch("/products/:id/variants/:variantId", products.updateVariant);
adminRouter.delete("/products/:id/variants/:variantId", products.deleteVariant);
adminRouter.post("/products/:id/images", singleUpload("IMAGE"), products.addImage);
adminRouter.delete("/products/:id/images/:imageId", products.deleteImage);

adminRouter.post("/products/:productId/zones", customization.createZone);
adminRouter.put("/products/:productId/zones/:zoneId", customization.updateZone);
adminRouter.delete("/products/:productId/zones/:zoneId", customization.deleteZone);
adminRouter.post("/products/:productId/regions", customization.createRegion);
adminRouter.put("/products/:productId/regions/:regionId", customization.updateRegion);
adminRouter.delete("/products/:productId/regions/:regionId", customization.deleteRegion);

adminRouter.get("/customization/:productId", customization.getDraft);
adminRouter.put("/customization/:productId", customization.updateDraft);
adminRouter.get("/customization/:productId/check", customization.check);
adminRouter.post("/customization/:productId/publish", customization.publish);
