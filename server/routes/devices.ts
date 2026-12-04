import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as devicesHandler from "../handlers/devices/handler";
import * as deviceByIdHandler from "../handlers/devices/[deviceId]/handler";

export const devicesRouter = Router();

devicesRouter.get("/", adaptWebHandler(devicesHandler.GET));
devicesRouter.delete("/:deviceId", adaptWebHandler(deviceByIdHandler.DELETE));
