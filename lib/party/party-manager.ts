import {
  WatchPartyDocument,
  WatchPartyMember,
  PartySyncState,
  PlaybackState,
  ServerEvent,
} from "./party-types";
import {
  getWatchParty,
  updatePartyPlaybackState,
  updatePartyEpisode,
  touchPartyHeartbeat,
  closeWatchParty,
  HOST_GRACE_PERIOD_MS,
} from "./party-db";

interface ActiveRoom {
  partyId: string;
  hostUserId: string;
  hostProfileId: string;
  hostProfileName: string;
  hostSocket: any | null;
  hostDisconnectTimer: NodeJS.Timeout | null;
  members: Map<string, { socket: any; member: WatchPartyMember }>;
  httpMembers?: Map<string, { profileId: string; profileName: string; avatarUrl?: string | null | undefined; isHost: boolean; lastPing: number; userId?: string | undefined }>;
  cachedState: WatchPartyDocument;
  version: number;
  /** Timestamp of the last explicit command (play/pause/seek/episode:change) to protect against stale state overwrites */
  lastExplicitCommandAt: number;
}

// In-memory active rooms registry
const activeRooms = new Map<string, ActiveRoom>();

/**
 * Safely sends a JSON event over a WebSocket.
 */
function sendJson(socket: any, event: ServerEvent) {
  try {
    if (socket && socket.readyState === 1 /* OPEN */) {
      socket.send(JSON.stringify(event));
    }
  } catch (err) {
    console.warn("[PartyManager] Error sending WebSocket message:", err);
  }
}

/**
 * Broadcasts an event to all members in a room.
 * Optionally excludes a specific socket (e.g. sender).
 */
function broadcast(room: ActiveRoom, event: ServerEvent, excludeSocket?: any) {
  let sentCount = 0;
  for (const [, { socket }] of room.members) {
    if (socket !== excludeSocket) {
      sendJson(socket, event);
      sentCount++;
    }
  }
  if (event.type !== "player:state") {
    console.log(`[PARTY-BROADCAST] type=${event.type} partyId=${room.partyId} recipients=${sentCount}/${room.members.size}`);
  }
}

/**
 * Generates the synchronized state payload for clients.
 */
function buildSyncPayload(
  room: ActiveRoom,
  targetProfileId: string,
  targetUserId?: string
): PartySyncState {
  const isHost =
    (Boolean(targetUserId) &&
      Boolean(room.hostUserId) &&
      String(targetUserId) !== "guest" &&
      String(targetUserId) === String(room.hostUserId));

  const memberList = Array.from(room.members.values()).map(({ member }) => ({
    profileId: member.profileId,
    profileName: member.profileName,
    avatarUrl: member.avatarUrl,
    isHost: member.isHost,
  }));

  return {
    partyId: room.partyId,
    isHost,
    hostProfileId: room.hostProfileId,
    hostProfileName: room.hostProfileName,
    hostUserId: room.hostUserId,
    contentType: room.cachedState.contentType,
    contentId: room.cachedState.contentId,
    streamId: room.cachedState.streamId,
    title: room.cachedState.title,
    seriesTitle: room.cachedState.seriesTitle,
    posterPath: room.cachedState.posterPath,
    backdropPath: room.cachedState.backdropPath,
    seasonNumber: room.cachedState.seasonNumber,
    episodeNumber: room.cachedState.episodeNumber,
    episodeName: room.cachedState.episodeName,
    currentEpisodeId: room.cachedState.currentEpisodeId,
    currentTime: room.cachedState.currentTime,
    duration: room.cachedState.duration,
    playbackState: room.cachedState.playbackState,
    version: room.version,
    status: room.cachedState.status,
    memberCount: room.members.size,
    members: memberList,
    serverTime: Date.now(),
  };
}

/**
 * Broadcasts the updated member list to everyone in the room.
 */
function broadcastMemberUpdate(room: ActiveRoom) {
  const memberList = Array.from(room.members.values()).map(({ member }) => ({
    profileId: member.profileId,
    profileName: member.profileName,
    avatarUrl: member.avatarUrl,
    isHost: member.isHost,
  }));

  broadcast(room, {
    type: "member:update",
    memberCount: room.members.size,
    members: memberList,
  });
}

export class WatchPartyManager {
  /**
   * Retrieves an active room or initializes it from MongoDB if active.
   */
  static async getOrLoadRoom(partyId: string): Promise<ActiveRoom | null> {
    let room = activeRooms.get(partyId);
    if (room) return room;

    const partyDoc = await getWatchParty(partyId);
    if (!partyDoc || partyDoc.status !== "active") {
      return null;
    }

    room = {
      partyId: partyDoc.partyId,
      hostUserId: partyDoc.hostUserId,
      hostProfileId: partyDoc.hostProfileId,
      hostProfileName: partyDoc.hostProfileName,
      hostSocket: null,
      hostDisconnectTimer: null,
      members: new Map(),
      httpMembers: new Map(),
      cachedState: partyDoc,
      version: partyDoc.version || 1,
      lastExplicitCommandAt: 0,
    };

    activeRooms.set(partyId, room);
    return room;
  }

  /**
   * Connects a member (Host or Viewer) to a Watch Party room.
   */
  static async join(
    socket: any,
    data: {
      partyId: string;
      userId: string;
      profileId: string;
      profileName: string;
      avatarUrl?: string | null | undefined;
    }
  ) {
    const room = await this.getOrLoadRoom(data.partyId);
    if (!room) {
      sendJson(socket, {
        type: "party:error",
        message: "Esta Watch Party não existe ou já foi encerrada.",
        code: "PARTY_NOT_FOUND",
      });
      return;
    }

    const isHost =
      (Boolean(data.userId) &&
        Boolean(room.hostUserId) &&
        String(data.userId) !== "guest" &&
        String(data.userId) === String(room.hostUserId));

    if (isHost) {
      // Reconnection of Host: cancel grace period countdown
      if (room.hostDisconnectTimer) {
        clearTimeout(room.hostDisconnectTimer);
        room.hostDisconnectTimer = null;
      }
      room.hostSocket = socket;
      room.hostProfileId = data.profileId;
      room.hostProfileName = data.profileName;

      // Broadcast that Host is online
      broadcast(room, {
        type: "host:status",
        connected: true,
      });
    }

    const member: WatchPartyMember = {
      userId: data.userId,
      profileId: data.profileId,
      profileName: data.profileName,
      avatarUrl: data.avatarUrl || null,
      isHost,
      joinedAt: Date.now(),
      lastPingAt: Date.now(),
    };

    // Store socket mapping using unique profile ID
    room.members.set(data.profileId, { socket, member });

    // 1. Send complete initial sync payload to the joined user
    const syncState = buildSyncPayload(room, data.profileId, data.userId);
    sendJson(socket, {
      type: "party:sync",
      data: syncState,
    });

    // 2. Broadcast updated member count to all
    broadcastMemberUpdate(room);

    // 3. Smart Auto-Sync: If a new viewer joins, broadcast member:joined and pause briefly for buffer sync
    if (!isHost) {
      room.cachedState.playbackState = "paused";
      broadcast(room, {
        type: "member:joined",
        profileId: data.profileId,
        profileName: data.profileName,
        autoSync: true,
        currentTime: room.cachedState.currentTime,
      });
      broadcast(room, {
        type: "player:pause",
        currentTime: room.cachedState.currentTime,
        version: room.version,
        serverTime: Date.now(),
      });
      updatePartyPlaybackState(data.partyId, {
        currentTime: room.cachedState.currentTime,
        playbackState: "paused",
        version: room.version,
      }).catch(() => {});
    }
  }

  /**
   * Disconnects a member from the room.
   * If Host disconnects, starts the grace period countdown.
   */
  static leave(socket: any, partyId?: string) {
    for (const [rId, room] of activeRooms.entries()) {
      if (partyId && rId !== partyId) continue;

      let foundProfileId: string | null = null;
      for (const [profileId, item] of room.members.entries()) {
        if (item.socket === socket) {
          foundProfileId = profileId;
          break;
        }
      }

      if (foundProfileId) {
        room.members.delete(foundProfileId);

        if (socket === room.hostSocket) {
          room.hostSocket = null;

          // Notify viewers that host disconnected temporarily
          broadcast(room, {
            type: "host:status",
            connected: false,
            graceRemainingSeconds: Math.round(HOST_GRACE_PERIOD_MS / 1000),
          });

          // Start Grace Period countdown
          if (room.hostDisconnectTimer) clearTimeout(room.hostDisconnectTimer);
          room.hostDisconnectTimer = setTimeout(() => {
            if (!room.hostSocket) {
              this.close(room.partyId, "A sessão foi encerrada porque o proprietário saiu.");
            }
          }, HOST_GRACE_PERIOD_MS);
        }

        broadcastMemberUpdate(room);

        // If completely empty and host left
        if (room.members.size === 0 && !room.hostSocket && !room.hostDisconnectTimer) {
          activeRooms.delete(rId);
        }
      }
    }
  }

  /**
   * Server-Authoritative: Host triggers Play.
   */
  static async handlePlay(
    socket: any,
    partyId: string,
    currentTime: number,
    version: number
  ) {
    const room = activeRooms.get(partyId);
    if (!room) return;

    const isHostSocket =
      socket === room.hostSocket ||
      Array.from(room.members.values()).some((m) => m.socket === socket && m.member.isHost);

    if (!isHostSocket) {
      sendJson(socket, {
        type: "party:error",
        message: "Apenas o proprietário da sessão pode controlar a reprodução.",
        code: "UNAUTHORIZED_HOST_ONLY",
      });
      return;
    }

    if (version <= room.version) return;

    room.version = version;
    room.lastExplicitCommandAt = Date.now();
    room.cachedState.currentTime = currentTime;
    room.cachedState.playbackState = "playing";
    room.cachedState.version = version;

    // Broadcast to viewers
    broadcast(
      room,
      {
        type: "player:play",
        currentTime,
        version,
        serverTime: Date.now(),
      },
      socket
    );

    // Persist to MongoDB
    updatePartyPlaybackState(partyId, {
      currentTime,
      playbackState: "playing",
      version,
    }).catch(() => {});
  }

  /**
   * Server-Authoritative: Host triggers Pause.
   */
  static async handlePause(
    socket: any,
    partyId: string,
    currentTime: number,
    version: number
  ) {
    const room = activeRooms.get(partyId);
    if (!room) return;

    const isHostSocket =
      socket === room.hostSocket ||
      Array.from(room.members.values()).some((m) => m.socket === socket && m.member.isHost);

    if (!isHostSocket) {
      sendJson(socket, {
        type: "party:error",
        message: "Apenas o proprietário da sessão pode controlar a reprodução.",
        code: "UNAUTHORIZED_HOST_ONLY",
      });
      return;
    }

    if (version <= room.version) return;

    room.version = version;
    room.lastExplicitCommandAt = Date.now();
    room.cachedState.currentTime = currentTime;
    room.cachedState.playbackState = "paused";
    room.cachedState.version = version;

    // Broadcast to viewers
    broadcast(
      room,
      {
        type: "player:pause",
        currentTime,
        version,
        serverTime: Date.now(),
      },
      socket
    );

    updatePartyPlaybackState(partyId, {
      currentTime,
      playbackState: "paused",
      version,
    }).catch(() => {});
  }

  /**
   * Server-Authoritative: Host seeks to a new time.
   */
  static async handleSeek(
    socket: any,
    partyId: string,
    currentTime: number,
    version: number
  ) {
    const room = activeRooms.get(partyId);
    if (!room) return;

    const isHostSocket =
      socket === room.hostSocket ||
      Array.from(room.members.values()).some((m) => m.socket === socket && m.member.isHost);

    if (!isHostSocket) {
      sendJson(socket, {
        type: "party:error",
        message: "Apenas o proprietário da sessão pode avançar/voltar o vídeo.",
        code: "UNAUTHORIZED_HOST_ONLY",
      });
      return;
    }

    if (version <= room.version) return;

    room.version = version;
    room.lastExplicitCommandAt = Date.now();
    room.cachedState.currentTime = currentTime;
    room.cachedState.version = version;

    broadcast(
      room,
      {
        type: "player:seek",
        currentTime,
        version,
        serverTime: Date.now(),
      },
      socket
    );

    updatePartyPlaybackState(partyId, {
      currentTime,
      playbackState: room.cachedState.playbackState,
      version,
    }).catch(() => {});
  }

  /**
   * Server-Authoritative: Host periodic state report for drift correction.
   */
  static async handleState(
    socket: any,
    partyId: string,
    currentTime: number,
    playbackState: PlaybackState,
    version: number
  ) {
    const room = activeRooms.get(partyId);
    if (!room) return;

    const isHostSocket =
      socket === room.hostSocket ||
      Array.from(room.members.values()).some((m) => m.socket === socket && m.member.isHost);

    if (!isHostSocket) return;

    if (version >= room.version) {
      room.version = version;
      room.cachedState.currentTime = currentTime;
      room.cachedState.version = version;

      // Only update playbackState if no explicit command was sent recently
      // This prevents stale state syncs from overwriting pause/seek/play commands
      const msSinceExplicit = Date.now() - room.lastExplicitCommandAt;
      if (msSinceExplicit > 5000) {
        room.cachedState.playbackState = playbackState;
      }

      broadcast(
        room,
        {
          type: "player:state",
          currentTime,
          playbackState: room.cachedState.playbackState, // Send the PROTECTED state, not the raw input
          version,
          serverTime: Date.now(),
        },
        socket
      );

      touchPartyHeartbeat(partyId).catch(() => {});
    }
  }

  /**
   * Server-Authoritative: Host switches series episode or season.
   */
  static async handleEpisodeChange(
    socket: any,
    data: {
      partyId: string;
      seasonNumber: number;
      episodeNumber: number;
      episodeId: number;
      episodeName?: string | undefined;
      streamId: number | string;
      currentTime: number;
      version: number;
    }
  ) {
    const room = activeRooms.get(data.partyId);
    if (!room) return;

    const isHostSocket =
      socket === room.hostSocket ||
      Array.from(room.members.values()).some((m) => m.socket === socket && m.member.isHost);

    if (!isHostSocket) {
      sendJson(socket, {
        type: "party:error",
        message: "Apenas o proprietário da sessão pode trocar de episódio.",
        code: "UNAUTHORIZED_HOST_ONLY",
      });
      return;
    }

    if (data.version <= room.version) return;

    room.version = data.version;
    room.cachedState.seasonNumber = data.seasonNumber;
    room.cachedState.episodeNumber = data.episodeNumber;
    room.cachedState.currentEpisodeId = data.episodeId;
    room.cachedState.episodeName = data.episodeName || null;
    room.cachedState.streamId = data.streamId;
    room.cachedState.currentTime = data.currentTime || 0;
    room.cachedState.version = data.version;

    // Broadcast episode switch to all viewers
    broadcast(
      room,
      {
        type: "episode:change",
        seasonNumber: data.seasonNumber,
        episodeNumber: data.episodeNumber,
        episodeId: data.episodeId,
        episodeName: data.episodeName,
        streamId: data.streamId,
        currentTime: data.currentTime || 0,
        version: data.version,
        serverTime: Date.now(),
      },
      socket
    );

    updatePartyEpisode(data.partyId, data).catch(() => {});
  }

  /**
   * Handles Host Heartbeat.
   */
  static handleHostHeartbeat(socket: any, partyId: string) {
    const room = activeRooms.get(partyId);
    if (!room) return;
    touchPartyHeartbeat(partyId).catch(() => {});
  }

  /**
   * Executes a command coming from HTTP REST (dual-mode sync fallback).
   */
  static async executeCommand(partyId: string, cmd: {
    type: "play" | "pause" | "seek" | "state" | "episode:change";
    currentTime?: number | undefined;
    playbackState?: PlaybackState | undefined;
    seasonNumber?: number | undefined;
    episodeNumber?: number | undefined;
    episodeId?: number | undefined;
    streamId?: number | string | undefined;
    episodeName?: string | undefined;
  }) {
    const room = await this.getOrLoadRoom(partyId);
    if (!room) return null;

    // State updates only refresh cached currentTime — no version bump, no broadcast.
    // CRITICAL: Do NOT update playbackState from state syncs within 3s of an explicit command
    // to prevent stale HTTP state requests from overwriting pause/seek/play commands.
    if (cmd.type === "state") {
      if (cmd.currentTime !== undefined) {
        room.cachedState.currentTime = cmd.currentTime;
      }
      const msSinceExplicit = Date.now() - room.lastExplicitCommandAt;
      if (cmd.playbackState && msSinceExplicit > 3000) {
        room.cachedState.playbackState = cmd.playbackState;
      }
      touchPartyHeartbeat(partyId).catch(() => {});
      updatePartyPlaybackState(partyId, {
        currentTime: room.cachedState.currentTime,
        playbackState: room.cachedState.playbackState,
        version: room.version,
      }).catch(() => {});
      return room.cachedState;
    }

    // Mark this as an explicit command
    room.lastExplicitCommandAt = Date.now();

    room.version++;
    const version = room.version;

    if (cmd.type === "play") {
      const curT = cmd.currentTime ?? room.cachedState.currentTime;
      room.cachedState.currentTime = curT;
      room.cachedState.playbackState = "playing";
      room.cachedState.version = version;
      broadcast(room, {
        type: "player:play",
        currentTime: curT,
        version,
        serverTime: Date.now(),
      });
      updatePartyPlaybackState(partyId, {
        currentTime: curT,
        playbackState: "playing",
        version,
      }).catch(() => {});
    } else if (cmd.type === "pause") {
      const curT = cmd.currentTime ?? room.cachedState.currentTime;
      room.cachedState.currentTime = curT;
      room.cachedState.playbackState = "paused";
      room.cachedState.version = version;
      broadcast(room, {
        type: "player:pause",
        currentTime: curT,
        version,
        serverTime: Date.now(),
      });
      updatePartyPlaybackState(partyId, {
        currentTime: curT,
        playbackState: "paused",
        version,
      }).catch(() => {});
    } else if (cmd.type === "seek") {
      const curT = cmd.currentTime ?? 0;
      room.cachedState.currentTime = curT;
      room.cachedState.version = version;
      broadcast(room, {
        type: "player:seek",
        currentTime: curT,
        version,
        serverTime: Date.now(),
      });
      updatePartyPlaybackState(partyId, {
        currentTime: curT,
        playbackState: room.cachedState.playbackState,
        version,
      }).catch(() => {});
    } else if (cmd.type === "episode:change" && cmd.episodeId) {
      room.cachedState.seasonNumber = cmd.seasonNumber || 1;
      room.cachedState.episodeNumber = cmd.episodeNumber || 1;
      room.cachedState.currentEpisodeId = cmd.episodeId;
      room.cachedState.streamId = cmd.streamId || cmd.episodeId;
      room.cachedState.episodeName = cmd.episodeName || null;
      room.cachedState.currentTime = cmd.currentTime || 0;
      room.cachedState.playbackState = "playing";
      room.cachedState.version = version;

      broadcast(room, {
        type: "episode:change",
        seasonNumber: room.cachedState.seasonNumber,
        episodeNumber: room.cachedState.episodeNumber,
        episodeId: cmd.episodeId,
        streamId: room.cachedState.streamId,
        episodeName: room.cachedState.episodeName || undefined,
        currentTime: room.cachedState.currentTime,
        version,
        serverTime: Date.now(),
      });

      updatePartyEpisode(partyId, {
        seasonNumber: room.cachedState.seasonNumber,
        episodeNumber: room.cachedState.episodeNumber,
        episodeId: cmd.episodeId,
        streamId: room.cachedState.streamId,
        episodeName: room.cachedState.episodeName || null,
        currentTime: room.cachedState.currentTime,
        version,
      }).catch(() => {});
    }

    touchPartyHeartbeat(partyId).catch(() => {});
    return room.cachedState;
  }

  /**
   * Returns current active room cached state in memory if room is active.
   */
  static getRoomState(partyId: string) {
    const room = activeRooms.get(partyId);
    return room ? room.cachedState : null;
  }

  /**
   * Records presence of a member connecting or polling via HTTP.
   */
  static async recordMemberPing(partyId: string, member: {
    profileId: string;
    profileName: string;
    avatarUrl?: string | null | undefined;
    isHost: boolean;
    userId?: string | undefined;
  }) {
    const room = await this.getOrLoadRoom(partyId);
    if (!room) return;

    if (!room.httpMembers) {
      room.httpMembers = new Map();
    }

    room.httpMembers.set(member.profileId, {
      profileId: member.profileId,
      profileName: member.profileName,
      avatarUrl: member.avatarUrl ?? null,
      isHost: Boolean(member.userId && member.userId === room.hostUserId),
      lastPing: Date.now(),
      userId: member.userId,
    });

    // Prune members inactive for > 10s
    const threshold = Date.now() - 10_000;
    for (const [key, val] of room.httpMembers.entries()) {
      if (val.lastPing < threshold && !val.isHost) {
        room.httpMembers.delete(key);
      }
    }
  }

  /**
   * Returns list of all active members (WS + HTTP) in the room.
   */
  static getRoomMembers(partyId: string): Array<{
    profileId: string;
    profileName: string;
    avatarUrl?: string | null | undefined;
    isHost: boolean;
  }> {
    const room = activeRooms.get(partyId);
    if (!room) return [];

    const map = new Map<string, { profileId: string; profileName: string; avatarUrl?: string | null | undefined; isHost: boolean }>();

    // 1. Add host first
    map.set(room.hostProfileId, {
      profileId: room.hostProfileId,
      profileName: room.hostProfileName,
      avatarUrl: null,
      isHost: true,
    });

    // 2. Add WebSocket members
    for (const [, { member }] of room.members) {
      map.set(member.profileId, {
        profileId: member.profileId,
        profileName: member.profileName,
        avatarUrl: member.avatarUrl ?? null,
        isHost: member.isHost,
      });
    }

    // 3. Add HTTP members (active within last 10s)
    if (room.httpMembers) {
      const threshold = Date.now() - 10_000;
      for (const [profileId, val] of room.httpMembers.entries()) {
        if (val.lastPing >= threshold || val.isHost) {
          map.set(profileId, {
            profileId: val.profileId,
            profileName: val.profileName,
            avatarUrl: val.avatarUrl ?? null,
            isHost: val.isHost,
          });
        }
      }
    }

    return Array.from(map.values());
  }

  /**
   * Closes a Watch Party session and notifies all viewers.
   */
  static async close(partyId: string, reason = "A sessão foi encerrada pelo proprietário.") {
    const room = activeRooms.get(partyId);
    if (room) {
      if (room.hostDisconnectTimer) {
        clearTimeout(room.hostDisconnectTimer);
        room.hostDisconnectTimer = null;
      }

      broadcast(room, {
        type: "party:close",
        reason,
      });

      activeRooms.delete(partyId);
    }

    await closeWatchParty(partyId, reason);
  }
}
