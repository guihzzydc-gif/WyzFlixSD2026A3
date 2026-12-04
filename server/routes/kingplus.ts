import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as seriesHandler from "../handlers/kingplus/series/handler";
import * as streamHandler from "../handlers/kingplus/stream/handler";
import * as vodHandler from "../handlers/kingplus/vod/handler";

export const kingplusRouter = Router();

kingplusRouter.get("/series", adaptWebHandler(seriesHandler.GET));
kingplusRouter.get("/stream", adaptWebHandler(streamHandler.GET));
kingplusRouter.get("/vod", adaptWebHandler(vodHandler.GET));

