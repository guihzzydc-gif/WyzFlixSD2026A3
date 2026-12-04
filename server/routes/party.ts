import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as activeHandler from "../handlers/party/active/handler";
import * as createHandler from "../handlers/party/create/handler";
import * as partyByIdHandler from "../handlers/party/[partyId]/handler";
import * as commandHandler from "../handlers/party/[partyId]/command/handler";
import * as heartbeatHandler from "../handlers/party/[partyId]/heartbeat/handler";

export const partyRouter = Router();

partyRouter.get("/active", adaptWebHandler(activeHandler.GET));
partyRouter.post("/create", adaptWebHandler(createHandler.POST));
partyRouter.get("/:partyId", adaptWebHandler(partyByIdHandler.GET));
partyRouter.delete("/:partyId", adaptWebHandler(partyByIdHandler.DELETE));
partyRouter.post("/:partyId/command", adaptWebHandler(commandHandler.POST));
partyRouter.post("/:partyId/heartbeat", adaptWebHandler(heartbeatHandler.POST));

