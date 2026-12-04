import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as profilesHandler from "../handlers/profiles/handler";
import * as unlockHandler from "../handlers/profiles/unlock/handler";

export const profilesRouter = Router();

profilesRouter.get("/", adaptWebHandler(profilesHandler.GET));
profilesRouter.post("/unlock", adaptWebHandler(unlockHandler.POST));
