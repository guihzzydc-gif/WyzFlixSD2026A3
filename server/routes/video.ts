import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as videoByIdHandler from "../handlers/video/[id]/handler";
import * as streamSessionHandler from "../handlers/video/stream/[sessionId]/handler";
import * as ticketHandler from "../handlers/video/ticket/handler";

export const videoRouter = Router();

videoRouter.get("/ticket", adaptWebHandler(ticketHandler.GET));
videoRouter.get("/stream/:sessionId", adaptWebHandler(streamSessionHandler.GET));
videoRouter.get("/:id", adaptWebHandler(videoByIdHandler.GET));

