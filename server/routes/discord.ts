import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as activitySyncHandler from "../handlers/discord/activity/sync/handler";
import * as activityTokenHandler from "../handlers/discord/activity/token/handler";
import * as channelsHandler from "../handlers/discord/channels/handler";
import * as guildConfigHandler from "../handlers/discord/guild-config/handler";
import * as guildStatusHandler from "../handlers/discord/guild-status/handler";
import * as guildsHandler from "../handlers/discord/guilds/handler";
import * as preferencesHandler from "../handlers/discord/preferences/handler";
import * as progressHandler from "../handlers/discord/progress/handler";
import * as requestAccessHandler from "../handlers/discord/request-access/handler";
import * as streamHandler from "../handlers/discord/stream/handler";

export const discordRouter = Router();

discordRouter.get("/activity/sync", adaptWebHandler(activitySyncHandler.GET));
discordRouter.post("/activity/sync", adaptWebHandler(activitySyncHandler.POST));
discordRouter.post("/activity/token", adaptWebHandler(activityTokenHandler.POST));
discordRouter.get("/channels", adaptWebHandler(channelsHandler.GET));
discordRouter.post("/guild-config", adaptWebHandler(guildConfigHandler.POST));
discordRouter.get("/guild-status", adaptWebHandler(guildStatusHandler.GET));
discordRouter.get("/guilds", adaptWebHandler(guildsHandler.GET));
discordRouter.get("/preferences", adaptWebHandler(preferencesHandler.GET));
discordRouter.post("/preferences", adaptWebHandler(preferencesHandler.POST));
discordRouter.get("/progress", adaptWebHandler(progressHandler.GET));
discordRouter.post("/progress", adaptWebHandler(progressHandler.POST));
discordRouter.delete("/progress", adaptWebHandler(progressHandler.DELETE));
discordRouter.post("/request-access", adaptWebHandler(requestAccessHandler.POST));
discordRouter.get("/stream", adaptWebHandler(streamHandler.GET));
discordRouter.post("/stream", adaptWebHandler(streamHandler.POST));

