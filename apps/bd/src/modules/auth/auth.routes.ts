import { Router } from "express";
import { authLimiter } from "../../middleware/rate-limit";
import * as controller from "./auth.controller";

export const authRouter = Router();
authRouter.post("/register", authLimiter, controller.register);
authRouter.post("/login", authLimiter, controller.login);
authRouter.post("/admin/login", authLimiter, controller.adminLogin);
authRouter.post("/logout", controller.logout);
authRouter.get("/me", controller.me);
