export type ContentType = "movie" | "series";
export type PlaybackState = "playing" | "paused" | "buffering";
export type PartyStatus = "active" | "closed";

export interface WatchPartyMember {
  socketId?: string | undefined;
  userId: string;
  profileId: string;
  profileName: string;
  avatarUrl?: string | null | undefined;
  isHost: boolean;
  joinedAt: number;
  lastPingAt: number;
}

export interface WatchPartyDocument {
  _id?: any;
  partyId: string;
  hostUserId: string;
  hostProfileId: string;
  hostProfileName: string;

  // Media information
  contentType: ContentType;
  contentId: string | number;
  streamId: string | number;
  title: string;
  seriesTitle?: string | null | undefined;
  posterPath?: string | null | undefined;
  backdropPath?: string | null | undefined;

  // Episode information (if series)
  seasonNumber?: number | null | undefined;
  episodeNumber?: number | null | undefined;
  episodeName?: string | null | undefined;
  currentEpisodeId?: number | null | undefined;

  // Playback state
  currentTime: number; // in seconds
  duration: number; // in seconds
  playbackState: PlaybackState;
  version: number; // sequence version counter

  // Timestamps & Lifecycle
  createdAt: Date;
  updatedAt: Date;
  lastHostHeartbeat: Date;
  status: PartyStatus;
  closedReason?: string | null | undefined;
  expiresAt: Date;
}

export interface CreatePartyInput {
  userId: string;
  profileId: string;
  profileName: string;
  contentType: ContentType;
  contentId: string | number;
  streamId: string | number;
  title: string;
  seriesTitle?: string | null | undefined;
  posterPath?: string | null | undefined;
  backdropPath?: string | null | undefined;
  seasonNumber?: number | null | undefined;
  episodeNumber?: number | null | undefined;
  episodeName?: string | null | undefined;
  currentEpisodeId?: number | null | undefined;
  currentTime?: number | undefined;
  duration?: number | undefined;
  playbackState?: PlaybackState | undefined;
}

export interface PartySyncState {
  partyId: string;
  isHost: boolean;
  hostProfileId: string;
  hostProfileName: string;
  hostUserId?: string | undefined;
  contentType: ContentType;
  contentId: string | number;
  streamId: string | number;
  title: string;
  seriesTitle?: string | null | undefined;
  posterPath?: string | null | undefined;
  backdropPath?: string | null | undefined;
  seasonNumber?: number | null | undefined;
  episodeNumber?: number | null | undefined;
  episodeName?: string | null | undefined;
  currentEpisodeId?: number | null | undefined;
  currentTime: number;
  duration: number;
  playbackState: PlaybackState;
  version: number;
  status: PartyStatus;
  memberCount: number;
  members: Array<{
    profileId: string;
    profileName: string;
    avatarUrl?: string | null | undefined;
    isHost: boolean;
  }>;
  serverTime: number;
}

// Client-to-Server Events
export type ClientEvent =
  | {
      type: "party:join";
      partyId: string;
      profileId: string;
      profileName: string;
      userId?: string | undefined;
      avatarUrl?: string | null | undefined;
      token?: string | undefined;
      profileProof?: string | undefined;
    }
  | {
      type: "party:leave";
      partyId: string;
    }
  | {
      type: "player:play";
      partyId: string;
      currentTime: number;
      version: number;
    }
  | {
      type: "player:pause";
      partyId: string;
      currentTime: number;
      version: number;
    }
  | {
      type: "player:seek";
      partyId: string;
      currentTime: number;
      version: number;
    }
  | {
      type: "player:state";
      partyId: string;
      currentTime: number;
      playbackState: PlaybackState;
      version: number;
    }
  | {
      type: "episode:change";
      partyId: string;
      seasonNumber: number;
      episodeNumber: number;
      episodeId: number;
      episodeName?: string | undefined;
      streamId: number | string;
      currentTime: number;
      version: number;
    }
  | {
      type: "host:heartbeat";
      partyId: string;
    }
  | {
      type: "party:close";
      partyId: string;
      reason?: string | undefined;
    };

// Server-to-Client Events
export type ServerEvent =
  | {
      type: "party:sync";
      data: PartySyncState;
    }
  | {
      type: "player:play";
      currentTime: number;
      version: number;
      serverTime: number;
    }
  | {
      type: "player:pause";
      currentTime: number;
      version: number;
      serverTime: number;
    }
  | {
      type: "player:seek";
      currentTime: number;
      version: number;
      serverTime: number;
    }
  | {
      type: "player:state";
      currentTime: number;
      playbackState: PlaybackState;
      version: number;
      serverTime: number;
    }
  | {
      type: "episode:change";
      seasonNumber: number;
      episodeNumber: number;
      episodeId: number;
      episodeName?: string | undefined;
      streamId: number | string;
      currentTime: number;
      version: number;
      serverTime: number;
    }
  | {
      type: "host:status";
      connected: boolean;
      graceRemainingSeconds?: number | undefined;
    }
  | {
      type: "member:update";
      memberCount: number;
      members: Array<{
        profileId: string;
        profileName: string;
        avatarUrl?: string | null | undefined;
        isHost: boolean;
      }>;
    }
  | {
      type: "member:joined";
      profileId: string;
      profileName: string;
      autoSync: boolean;
      currentTime: number;
    }
  | {
      type: "party:close";
      reason: string;
    }
  | {
      type: "party:error";
      message: string;
      code?: string | undefined;
    };
