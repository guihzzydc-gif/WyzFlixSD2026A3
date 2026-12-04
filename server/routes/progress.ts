import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as progressHandler from "../handlers/progress/handler";

export const progressRouter = Router();

progressRouter.get("/", adaptWebHandler(progressHandler.GET));
progressRouter.post("/", adaptWebHandler(progressHandler.POST));
progressRouter.delete("/", adaptWebHandler(progressHandler.DELETE));
