import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as heartbeatHandler from "../handlers/playback/heartbeat/handler";
import * as startHandler from "../handlers/playback/start/handler";
import * as stopHandler from "../handlers/playback/stop/handler";
import * as ticketHandler from "../handlers/playback/ticket/handler";

export const playbackRouter = Router();

playbackRouter.post("/heartbeat", adaptWebHandler(heartbeatHandler.POST));
playbackRouter.post("/start", adaptWebHandler(startHandler.POST));
playbackRouter.post("/stop", adaptWebHandler(stopHandler.POST));
playbackRouter.post("/ticket", adaptWebHandler(ticketHandler.POST));

