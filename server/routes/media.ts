import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as artworkHandler from "../handlers/artwork/[mediaType]/[id]/handler";
import * as extensionHandler from "../handlers/download/extension/handler";
import * as imageProxyHandler from "../handlers/image-proxy/handler";
import * as trailerHandler from "../handlers/trailer/handler";
import * as appearanceHandler from "../handlers/user/appearance/handler";

export const mediaRouter = Router();

mediaRouter.get("/artwork/:mediaType/:id", adaptWebHandler(artworkHandler.GET));
mediaRouter.get("/download/extension", adaptWebHandler(extensionHandler.GET));
mediaRouter.get("/image-proxy", adaptWebHandler(imageProxyHandler.GET));
mediaRouter.get("/trailer", adaptWebHandler(trailerHandler.GET));
mediaRouter.get("/user/appearance", adaptWebHandler(appearanceHandler.GET));
mediaRouter.put("/user/appearance", adaptWebHandler(appearanceHandler.PUT));

