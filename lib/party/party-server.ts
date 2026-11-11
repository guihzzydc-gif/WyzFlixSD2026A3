import { verifyProfileProof } from "@/lib/profile-security";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import { WatchPartyManager } from "./party-manager";
import { ClientEvent } from "./party-types";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { decrypt } from "@/lib/auth";

export const DEFAULT_PARTY_PORT = 6062;

declare global {
  var _watchPartyWsServer: WebSocketServer | undefined;
  var _watchPartyHttpServer: http.Server | undefined;
}

/**
 * Initializes the standalone WebSocket server for WyzFlix Watch Party.
 */
export function initWatchPartyServer(port = Number(process.env["WATCH_PARTY_PORT"] || DEFAULT_PARTY_PORT)) {
  if (global._watchPartyWsServer) {
    return global._watchPartyWsServer;
  }

  const server = http.createServer((req, res) => {
    // Health check endpoint
    if (req.url === "/health" || req.url === "/") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", service: "wyzflix-watch-party" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

  wss.on("connection", (ws: WebSocket, req) => {
    const origin = req.headers.origin;
    const trusted = (process.env["TRUSTED_APP_ORIGINS"] || "").split(",").map(v => v.trim()).filter(Boolean);
    if (origin && !trusted.includes(origin)) { ws.close(1008, "Forbidden origin"); return; }
    let currentPartyId: string | null = null;
    let authenticatedProfileId: string | null = null;
    let authenticatedToken: string | null = null;
    let authenticatedProof: string | null = null;
    const clientIp = req.socket.remoteAddress;
    console.log(`[WS-SERVER] Client connected from ${clientIp}`);

    let pendingMessages = 0;
    let messageQueue = Promise.resolve();
    let messageWindow = Date.now();
    let messageCount = 0;
    ws.on("message", (rawMessage) => {
      if (Date.now() - messageWindow > 1000) { messageWindow = Date.now(); messageCount = 0; }
      if (++messageCount > 30) { ws.close(1008, "Rate limit"); return; }
      if (++pendingMessages > 30) { ws.close(1008, "Message queue limit"); return; }
      messageQueue = messageQueue.then(async () => {
      if (ws.readyState !== WebSocket.OPEN) { pendingMessages--; return; }
      try {
        const text = rawMessage.toString();
        const event: ClientEvent = JSON.parse(text);
        if (event.type !== "player:state" && event.type !== "host:heartbeat") {
          console.log(`[WS-SERVER-INCOMING] type=${event.type} partyId=${event.partyId} from profileId=${authenticatedProfileId || "unjoined"}`);
        }

        if (!event || typeof event.partyId !== "string") return;
        if (event.type !== "party:join" && event.partyId !== currentPartyId) return;
        // Open sockets must not retain authority after logout, suspension or a PIN change.
        if (currentPartyId && event.type !== "party:join") {
          const payload = await decrypt(authenticatedToken || "");
          const user = await (await getDb()).collection("users").findOne({ _id: new ObjectId(payload.id) });
          const profile = user?.["profiles"]?.find((p: any) => p.id === authenticatedProfileId);
          if (!profile || !await verifyProfileProof(authenticatedProof, payload.id, profile)) {
            ws.close(1008, "Profile access revoked"); return;
          }
        }
        switch (event.type) {
          case "party:join": {
            if (currentPartyId) return;
            console.log(`[WS-SERVER-JOIN] profileId=${event.profileId} profileName=${event.profileName} partyId=${event.partyId}`);

            const cookieToken = req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith("wyz_session="))?.slice(12);
            const payload = await decrypt(event.token || cookieToken || "");
            const userId = String(payload.id);
            const db = await getDb();
            const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
            const profile = user?.["profiles"]?.find((p: any) => p.id === event.profileId);
            if (!profile) { ws.close(1008, "Invalid profile"); return; }
            const unlockPrefix = "wyz_profile_unlock=";
            const profileProof = event.profileProof || req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith(unlockPrefix))?.slice(unlockPrefix.length);
            if (!await verifyProfileProof(profileProof, userId, profile)) { ws.close(1008, "Profile locked"); return; }
            if (ws.readyState !== WebSocket.OPEN) return;
            currentPartyId = event.partyId;
            authenticatedProfileId = profile.id;
            authenticatedToken = event.token || cookieToken || null;
            authenticatedProof = profileProof || null;
            await WatchPartyManager.join(ws, {
              partyId: event.partyId,
              userId,
              profileId: event.profileId,
              profileName: profile.name,
              avatarUrl: event.avatarUrl,
            });
            break;
          }

          case "party:leave": {
            WatchPartyManager.leave(ws, event.partyId);
            currentPartyId = null;
            break;
          }

          case "player:play": {
            await WatchPartyManager.handlePlay(
              ws,
              event.partyId,
              event.currentTime,
              event.version
            );
            break;
          }

          case "player:pause": {
            await WatchPartyManager.handlePause(
              ws,
              event.partyId,
              event.currentTime,
              event.version
            );
            break;
          }

          case "player:seek": {
            await WatchPartyManager.handleSeek(
              ws,
              event.partyId,
              event.currentTime,
              event.version
            );
            break;
          }

          case "player:state": {
            await WatchPartyManager.handleState(
              ws,
              event.partyId,
              event.currentTime,
              event.playbackState,
              event.version
            );
            break;
          }

          case "episode:change": {
            await WatchPartyManager.handleEpisodeChange(ws, {
              partyId: event.partyId,
              seasonNumber: event.seasonNumber,
              episodeNumber: event.episodeNumber,
              episodeId: event.episodeId,
              episodeName: event.episodeName,
              streamId: event.streamId,
              currentTime: event.currentTime,
              version: event.version,
            });
            break;
          }

          case "host:heartbeat": {
            WatchPartyManager.handleHostHeartbeat(ws, event.partyId);
            break;
          }

          case "party:close": {
            const room = await WatchPartyManager.getOrLoadRoom(event.partyId);
            if (room?.hostSocket !== ws) { ws.send(JSON.stringify({ type: "party:error", message: "Only the host can close this party." })); return; }
            await WatchPartyManager.close(event.partyId, event.reason);
            break;
          }
        }
      } catch (err) {
        ws.close(1008, "Invalid message or authentication");
      } finally { pendingMessages--; }
      });
    });

    ws.on("close", () => {
      WatchPartyManager.leave(ws, currentPartyId || undefined);
    });

    ws.on("error", (err) => {
      console.warn("[PartyServer] WebSocket error:", err.message);
      WatchPartyManager.leave(ws, currentPartyId || undefined);
    });
  });

  server.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`[PartyServer] Port ${port} is already in use. Skipping server re-bind.`);
    } else {
      console.error("[PartyServer] Server error:", err);
    }
  });

  const bindHost = process.env["WATCH_PARTY_HOST"] || "127.0.0.1";
  server.listen(port, bindHost, () => {
    console.log(`[WyzFlix] Watch Party WebSocket Server running on port ${port}`);
  });

  global._watchPartyHttpServer = server;
  global._watchPartyWsServer = wss;

  return wss;
}
