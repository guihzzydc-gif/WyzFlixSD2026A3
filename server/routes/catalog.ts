import { Router } from "express";
import { AVAILABLE_PLANS } from "../../lib/plans";
import * as catalogHandler from "../handlers/catalog/handler";
import { adaptWebHandler } from "../lib/express-adapter";

export const catalogRouter = Router();

catalogRouter.get("/catalog", adaptWebHandler(catalogHandler.GET));
catalogRouter.get("/plans", (_req, res) => {
  res.json({ success: true, data: AVAILABLE_PLANS });
});
