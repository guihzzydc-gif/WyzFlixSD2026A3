import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as cacheHandler from "../handlers/admin/cache/handler";
import * as financeHandler from "../handlers/admin/finance/handler";
import * as statsHandler from "../handlers/admin/stats/handler";
import * as usersHandler from "../handlers/admin/users/handler";
import * as userByIdHandler from "../handlers/admin/users/[id]/handler";
import * as userPlanHandler from "../handlers/admin/users/[id]/plan/handler";
import * as userSuspendHandler from "../handlers/admin/users/[id]/suspend/handler";

export const adminRouter = Router();

adminRouter.post("/cache", adaptWebHandler(cacheHandler.POST));
adminRouter.get("/finance", adaptWebHandler(financeHandler.GET));
adminRouter.get("/stats", adaptWebHandler(statsHandler.GET));
adminRouter.get("/users", adaptWebHandler(usersHandler.GET));
adminRouter.post("/users", adaptWebHandler(usersHandler.POST));
adminRouter.patch("/users/:id", adaptWebHandler(userByIdHandler.PATCH));
adminRouter.delete("/users/:id", adaptWebHandler(userByIdHandler.DELETE));
adminRouter.post("/users/:id/plan", adaptWebHandler(userPlanHandler.POST));
adminRouter.post("/users/:id/suspend", adaptWebHandler(userSuspendHandler.POST));
