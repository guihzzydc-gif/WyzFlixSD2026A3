import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as detailsHandler from "../handlers/tv/details/[id]/handler";
import * as deviceHandler from "../handlers/tv/device/handler";
import * as deviceAuthorizeHandler from "../handlers/tv/device/authorize/handler";
import * as deviceTokenHandler from "../handlers/tv/device/token/handler";
import * as episodesHandler from "../handlers/tv/episodes/[id]/handler";
import * as homeHandler from "../handlers/tv/home/handler";
import * as searchHandler from "../handlers/tv/search/handler";

export const tvRouter = Router();

tvRouter.get("/details/:id", adaptWebHandler(detailsHandler.GET));
tvRouter.post("/device", adaptWebHandler(deviceHandler.POST));
tvRouter.get("/device/authorize", adaptWebHandler(deviceAuthorizeHandler.GET));
tvRouter.post("/device/authorize", adaptWebHandler(deviceAuthorizeHandler.POST));
tvRouter.post("/device/token", adaptWebHandler(deviceTokenHandler.POST));
tvRouter.get("/episodes/:id", adaptWebHandler(episodesHandler.GET));
tvRouter.get("/home", adaptWebHandler(homeHandler.GET));
tvRouter.get("/search", adaptWebHandler(searchHandler.GET));

