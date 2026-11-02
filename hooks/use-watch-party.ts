"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  PartySyncState,
  PlaybackState,
  ServerEvent,
  ClientEvent,
} from "@/lib/party/party-types";
import { toast } from "sonner";

interface UseWatchPartyProps {
  partyId?: string | null;
  enabled?: boolean | undefined;
  videoRef?: React.RefObject<HTMLVideoElement | null> | undefined;
  onEpisodeChangeRequest?: ((data: {
    seasonNumber: number;
    episodeNumber: number;
    episodeId: number;
    streamId: number | string;
    episodeName?: string | undefined;
    currentTime?: number | undefined;
  }) => void) | undefined;
  onPartyClosed?: ((reason: string) => void) | undefined;
  initialIsHost?: boolean | undefined;
}

export function useWatchParty({
  partyId,
  initialIsHost = false,
  enabled = false,
  videoRef,
  onEpisodeChangeRequest,
  onPartyClosed,
}: UseWatchPartyProps) {
  const { user, activeProfile } = useAuth();
  const [partyState, setPartyState] = useState<PartySyncState | null>(null);
  const [isCreatedHost, setIsCreatedHost] = useState(initialIsHost);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [hostConnected, setHostConnected] = useState(true);
  const [graceRemaining, setGraceRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncingParticipant, setSyncingParticipant] = useState<{ name: string; countdown: number } | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const versionRef = useRef<number>(1);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatTimerRef = useRef<NodeJS.Timeout | null>(null);
  const stateSyncTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoResumeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHostRef = useRef<boolean>(false);
  const isApplyingRemoteEventRef = useRef<boolean>(false);
  const lastSyncedEpisodeRef = useRef<{ id?: number | string | null; season?: number | null }>({});

  useEffect(() => {
    if (initialIsHost) {
      setIsCreatedHost(true);
    }
  }, [initialIsHost]);

  const effectiveProfileId =
    activeProfile?.id ||
    user?.activeProfileId ||
    (user?.id ? `user_${user.id}` : "default_profile");
  const effectiveProfileName =
    activeProfile?.name || user?.name || "Usuário";

  const effectiveAvatar = useMemo(() => {
    // 1. Check if profile or user has Discord linked
    const discord = activeProfile?.discord || user?.discord;
    if (discord?.avatar && discord.id) {
      if (discord.avatar.startsWith("http://") || discord.avatar.startsWith("https://")) {
        return discord.avatar;
      }
      return `https://cdn.discordapp.com/avatars/${discord.id}/${discord.avatar}.png`;
    }
    // 2. Profile avatarUrl
    if (activeProfile?.avatarUrl) {
      return activeProfile.avatarUrl;
    }
    return "/avatars/avatar-1.png";
  }, [activeProfile, user]);

  const presenceQuery = useMemo(() => {
    return `profileId=${encodeURIComponent(effectiveProfileId)}&profileName=${encodeURIComponent(effectiveProfileName)}&avatarUrl=${encodeURIComponent(effectiveAvatar)}`;
  }, [effectiveProfileId, effectiveProfileName, effectiveAvatar]);

  // Strict Host determination: Only the user who explicitly created this party session on their client is the Host.
  // Anyone joining via URL /party/[partyId] is strictly a Viewer.
  const isHost = Boolean(isCreatedHost || initialIsHost);
  isHostRef.current = isHost;

  // HTTP Fallback to load party metadata immediately
  useEffect(() => {
    if (!partyId || !enabled) return;
    fetch(`/api/party/${partyId}?${presenceQuery}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.party) {
          const p = json.party;
          console.log(`%c[WP-INIT-FETCH] partyId=${partyId} isHost=${isHost} state=${p.playbackState} time=${p.currentTime}s members=${p.memberCount || 1}`, "color: #3b82f6; font-weight: bold;");
          setPartyState((prev) => prev || {
            partyId: p.partyId,
            isHost,
            hostProfileId: p.hostProfileId,
            hostProfileName: p.hostProfileName,
            hostUserId: p.hostUserId,
            contentType: p.contentType,
            contentId: p.contentId,
            streamId: p.streamId,
            title: p.title,
            seriesTitle: p.seriesTitle,
            posterPath: p.posterPath,
            backdropPath: p.backdropPath,
            seasonNumber: p.seasonNumber,
            episodeNumber: p.episodeNumber,
            episodeName: p.episodeName,
            currentEpisodeId: p.currentEpisodeId,
            currentTime: p.currentTime,
            duration: p.duration,
            playbackState: p.playbackState,
            version: p.version || 1,
            status: p.status,
            memberCount: p.memberCount || p.activeCount || 1,
            members: p.members || [
              {
                profileId: p.hostProfileId,
                profileName: p.hostProfileName,
                avatarUrl: effectiveAvatar,
                isHost: true,
              },
            ],
            serverTime: Date.now(),
          });
        }
      })
      .catch(() => {});
  }, [partyId, enabled, activeProfile, user, effectiveProfileId, isHost, presenceQuery, effectiveAvatar]);

  const getWsUrl = useCallback(() => {
    if (typeof window === "undefined") return "";
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const hostname = window.location.hostname || "localhost";
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${protocol}//${hostname}:6063`;
    }
    if (process.env["NEXT_PUBLIC_PARTY_WS_URL"]) {
      return process.env["NEXT_PUBLIC_PARTY_WS_URL"];
    }
    if (hostname === "wyzflix.lat" || hostname === "www.wyzflix.lat") {
      return `${protocol}//${hostname}/party-ws`;
    }
    return `${protocol}//${hostname}:6063`;
  }, []);

  const sendEvent = useCallback((event: ClientEvent) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(event));
    }
  }, []);

  // Connect & maintain WebSocket
  useEffect(() => {
    if (!enabled || !partyId) {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      setIsConnected(false);
      return;
    }

    let isMounted = true;
    let reconnectAttempts = 0;

    const connect = () => {
      if (!isMounted) return;
      setIsConnecting(true);

      const url = getWsUrl();
      console.log(`%c[WP-WS] Connecting to ${url}...`, "color: #3b82f6; font-weight: bold;");
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) return;
        console.log(`%c[WP-WS] Connected successfully! Joining party: ${partyId}`, "color: #10b981; font-weight: bold;");
        setIsConnected(true);
        setIsConnecting(false);
        setError(null);
        reconnectAttempts = 0;

        // Join room
        sendEvent({
          type: "party:join",
          partyId,
          profileId: effectiveProfileId,
          profileName: effectiveProfileName,
          userId: user?.id,
          avatarUrl: effectiveAvatar,
        });
      };

      ws.onmessage = (e) => {
        if (!isMounted) return;
        try {
          const event: ServerEvent = JSON.parse(e.data);
          if (event.type !== "player:state") {
            console.log(`%c[WP-EVENT-RECEIVED] ${event.type}`, "color: #8b5cf6; font-weight: bold;", event);
          }

          switch (event.type) {
            case "party:sync": {
              console.log(`%c[WP-SYNC] State received: isHost=${event.data.isHost} state=${event.data.playbackState} time=${event.data.currentTime}`, "color: #06b6d4;", event.data);
              setPartyState(event.data);
              versionRef.current = Math.max(versionRef.current, event.data.version);

              // Initial sync: if viewer, sync player time and state
              if (!event.data.isHost && videoRef?.current) {
                const video = videoRef.current;
                isApplyingRemoteEventRef.current = true;

                if (Math.abs(video.currentTime - event.data.currentTime) > 1.0) {
                  video.currentTime = event.data.currentTime;
                }

                if (event.data.playbackState === "playing" && video.paused) {
                  video.play().catch(() => {});
                } else if (event.data.playbackState === "paused" && !video.paused) {
                  video.pause();
                }

                setTimeout(() => {
                  isApplyingRemoteEventRef.current = false;
                }, 300);
              }
              break;
            }

            case "player:play": {
              console.log(`%c[WP-PLAY-APPLIED] Viewer applying Play at ${event.currentTime}s`, "color: #10b981;");
              versionRef.current = Math.max(versionRef.current, event.version);
              setPartyState((prev) => (prev ? { ...prev, playbackState: "playing" } : null));

              if (!isHostRef.current && videoRef?.current) {
                const video = videoRef.current;
                isApplyingRemoteEventRef.current = true;

                if (Math.abs(video.currentTime - event.currentTime) > 1.5) {
                  video.currentTime = event.currentTime;
                }
                video.play().catch(() => {});

                setTimeout(() => {
                  isApplyingRemoteEventRef.current = false;
                }, 800);
              }
              break;
            }

            case "player:pause": {
              console.log(`%c[WP-PAUSE-APPLIED] Viewer applying Pause at ${event.currentTime}s`, "color: #ef4444;");
              versionRef.current = Math.max(versionRef.current, event.version);
              setPartyState((prev) => (prev ? { ...prev, playbackState: "paused" } : null));

              if (!isHostRef.current && videoRef?.current) {
                const video = videoRef.current;
                isApplyingRemoteEventRef.current = true;

                if (Math.abs(video.currentTime - event.currentTime) > 1.5) {
                  video.currentTime = event.currentTime;
                }
                video.pause();

                setTimeout(() => {
                  isApplyingRemoteEventRef.current = false;
                }, 800);
              }
              break;
            }

            case "player:seek": {
              console.log(`%c[WP-SEEK-APPLIED] Viewer applying Seek to ${event.currentTime}s`, "color: #f59e0b;");
              versionRef.current = Math.max(versionRef.current, event.version);
              setPartyState((prev) => (prev ? { ...prev, currentTime: event.currentTime } : null));

              if (!isHostRef.current && videoRef?.current) {
                const video = videoRef.current;
                isApplyingRemoteEventRef.current = true;
                video.currentTime = event.currentTime;

                setTimeout(() => {
                  isApplyingRemoteEventRef.current = false;
                }, 800);
              }
              break;
            }

            case "player:state": {
              versionRef.current = Math.max(versionRef.current, event.version);

              if (!isHostRef.current && videoRef?.current) {
                const video = videoRef.current;
                const isPlaying = event.playbackState === "playing";
                const diff = Math.abs(video.currentTime - event.currentTime);
                const driftThreshold = isPlaying ? 3.0 : 0.5;

                // Drift correction: only if drift > 3.0s when playing, or > 0.5s when paused
                if (diff > driftThreshold) {
                  console.log(`[WP-DRIFT-CORRECT] diff=${diff.toFixed(2)}s, correcting to ${event.currentTime}s`);
                  isApplyingRemoteEventRef.current = true;
                  video.currentTime = event.currentTime;
                  setTimeout(() => {
                    isApplyingRemoteEventRef.current = false;
                  }, 200);
                }

                if (event.playbackState === "playing" && video.paused) {
                  video.play().catch(() => {});
                } else if (event.playbackState === "paused" && !video.paused) {
                  video.pause();
                }
              }
              break;
            }

            case "episode:change": {
              versionRef.current = Math.max(versionRef.current, event.version);
              lastSyncedEpisodeRef.current = {
                id: event.episodeId || event.streamId,
                season: event.seasonNumber,
              };
              setPartyState((prev) =>
                prev
                  ? {
                      ...prev,
                      seasonNumber: event.seasonNumber,
                      episodeNumber: event.episodeNumber,
                      currentEpisodeId: event.episodeId,
                      episodeName: event.episodeName,
                      streamId: event.streamId,
                      currentTime: event.currentTime,
                    }
                  : null
              );

              if (!isHostRef.current) {
                toast.info(`O Host alterou para o Episódio ${event.episodeNumber}`);
                if (onEpisodeChangeRequest) {
                  onEpisodeChangeRequest({
                    seasonNumber: event.seasonNumber,
                    episodeNumber: event.episodeNumber,
                    episodeId: event.episodeId,
                    streamId: event.streamId,
                    episodeName: event.episodeName,
                    currentTime: event.currentTime,
                  });
                }
              }
              break;
            }

            case "host:status": {
              setHostConnected(event.connected);
              if (!event.connected) {
                setGraceRemaining(event.graceRemainingSeconds || 45);
                toast.warning("O Host desconectou. Aguardando reconexão...", { duration: 4000 });
              } else {
                setGraceRemaining(null);
                toast.success("O Host reconectou!", { duration: 3000 });
              }
              break;
            }

            case "member:update": {
              setPartyState((prev) =>
                prev
                  ? {
                      ...prev,
                      memberCount: event.memberCount,
                      members: event.members,
                    }
                  : null
              );
              break;
            }

            case "member:joined": {
              if (event.autoSync) {
                // Pause video immediately on both Host and Viewers
                if (videoRef?.current) {
                  isApplyingRemoteEventRef.current = true;
                  videoRef.current.pause();
                  if (!isHostRef.current) {
                    videoRef.current.currentTime = event.currentTime;
                  }
                  setTimeout(() => {
                    isApplyingRemoteEventRef.current = false;
                  }, 300);
                }

                setSyncingParticipant({ name: event.profileName, countdown: 3 });

                if (autoResumeTimerRef.current) clearInterval(autoResumeTimerRef.current);
                let remaining = 3;
                autoResumeTimerRef.current = setInterval(() => {
                  remaining--;
                  if (remaining <= 0) {
                    if (autoResumeTimerRef.current) clearInterval(autoResumeTimerRef.current);
                    autoResumeTimerRef.current = null;
                    setSyncingParticipant(null);

                    // Host automatically unpauses and syncs everyone
                    if (isHostRef.current && videoRef?.current) {
                      const curTime = videoRef.current.currentTime || event.currentTime;
                      sendPlay(curTime);
                      toast.success("Todos sincronizados! Continuando reprodução...");
                    }
                  } else {
                    setSyncingParticipant({ name: event.profileName, countdown: remaining });
                  }
                }, 1000);
              }
              break;
            }

            case "party:close": {
              setPartyState((prev) => (prev ? { ...prev, status: "closed" } : null));
              if (videoRef?.current) {
                try {
                  videoRef.current.pause();
                } catch (e) {}
              }
              if (onPartyClosed) {
                onPartyClosed(event.reason);
              }
              break;
            }

            case "party:error": {
              setError(event.message);
              toast.error(event.message);
              break;
            }
          }
        } catch (err) {
          console.warn("[useWatchParty] Error parsing message:", err);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setIsConnected(false);
        setIsConnecting(false);

        // Auto-reconnect with exponential backoff
        if (reconnectAttempts < 6) {
          const delay = Math.min(1000 * Math.pow(1.5, reconnectAttempts), 8000);
          reconnectAttempts++;
          reconnectTimeoutRef.current = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        if (!isMounted) return;
        setIsConnected(false);
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [enabled, partyId, activeProfile, getWsUrl, sendEvent, user, videoRef, onEpisodeChangeRequest, onPartyClosed]);

  const sendHttpCommand = useCallback(
    async (cmd: Record<string, any>) => {
      if (!partyId) return;
      try {
        await fetch(`/api/party/${partyId}/command`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...cmd,
            isHost,
            profileId: effectiveProfileId,
            userId: user?.id,
          }),
        });
      } catch {}
    },
    [partyId, isHost, effectiveProfileId, user]
  );

  // Host Periodic Heartbeat & State Broadcast (WS + HTTP)
  useEffect(() => {
    if (!enabled || !isHost || !partyId) {
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      if (stateSyncTimerRef.current) clearInterval(stateSyncTimerRef.current);
      return;
    }

    // Send state sync every 2.0s — uses current version WITHOUT incrementing.
    // Only explicit commands (play/pause/seek) should increment the version.
    stateSyncTimerRef.current = setInterval(() => {
      if (videoRef?.current) {
        const video = videoRef.current;
        const curTime = video.currentTime || 0;
        const pState = video.paused ? "paused" : "playing";
        const currentVersion = versionRef.current;

        if (socketRef.current?.readyState === WebSocket.OPEN) {
          sendEvent({
            type: "player:state",
            partyId,
            currentTime: curTime,
            playbackState: pState,
            version: currentVersion,
          });
        }

        // Dual-mode state update over HTTP (only updates cache, no version bump)
        sendHttpCommand({
          type: "state",
          currentTime: curTime,
          playbackState: pState,
        });
      }
    }, 2000);

    // Host presence & spectator list sync (updates spectator count & avatars in real time)
    const hostMemberPollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/party/${partyId}?${presenceQuery}`);
        const json = await res.json();
        if (json.success && json.party) {
          const p = json.party;
          setPartyState((prev) => {
            if (!prev) return null;
            return {
              ...prev,
              memberCount: p.memberCount || 1,
              members: p.members || [],
            };
          });
        }
      } catch {}
    }, 2000);

    // Send heartbeat every 10s
    heartbeatTimerRef.current = setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        sendEvent({
          type: "host:heartbeat",
          partyId,
        });
      }
      fetch(`/api/party/${partyId}/heartbeat`, { method: "POST" }).catch(() => {});
    }, 10000);

    return () => {
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      if (stateSyncTimerRef.current) clearInterval(stateSyncTimerRef.current);
      clearInterval(hostMemberPollTimer);
    };
  }, [enabled, isHost, partyId, sendEvent, videoRef, sendHttpCommand, presenceQuery]);

  const lastSentRef = useRef<{ type: string; time: number; timestamp: number }>({ type: "", time: 0, timestamp: 0 });
  const onPartyClosedRef = useRef(onPartyClosed);
  onPartyClosedRef.current = onPartyClosed;
  const onEpisodeChangeRequestRef = useRef(onEpisodeChangeRequest);
  onEpisodeChangeRequestRef.current = onEpisodeChangeRequest;

  // Viewer Continuous HTTP Sync Guard (Synchronizes even when WS is unavailable or firewalled)
  useEffect(() => {
    if (!enabled || !partyId || isHost) {
      if (isHost) {
        console.log(`[WP-POLL-SKIP] Host does not poll (host is authoritative broadcast)`);
      }
      return;
    }

    console.log(`%c[WP-POLL-START] Viewer active polling for party ${partyId} (400ms interval)...`, "color: #06b6d4; font-weight: bold;");

    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/party/${partyId}?${presenceQuery}`);
        const json = await res.json();
        if (json.success && json.party) {
          const p = json.party;
          if (p.status === "closed") {
            if (videoRef?.current) {
              try {
                videoRef.current.pause();
              } catch (e) {}
            }
            if (onPartyClosedRef.current) onPartyClosedRef.current("A sessão foi encerrada pelo anfitrião.");
            return;
          }

          setPartyState((prev) => ({
            ...(prev || {}),
            partyId: p.partyId,
            isHost: false,
            hostProfileId: p.hostProfileId,
            hostProfileName: p.hostProfileName,
            hostUserId: p.hostUserId,
            contentType: p.contentType,
            contentId: p.contentId,
            streamId: p.streamId,
            title: p.title,
            seriesTitle: p.seriesTitle,
            posterPath: p.posterPath,
            backdropPath: p.backdropPath,
            seasonNumber: p.seasonNumber,
            episodeNumber: p.episodeNumber,
            episodeName: p.episodeName,
            currentEpisodeId: p.currentEpisodeId,
            currentTime: p.currentTime,
            duration: p.duration,
            playbackState: p.playbackState,
            version: p.version,
            status: p.status,
            memberCount: p.memberCount || 1,
            members: p.members || [],
            serverTime: Date.now(),
          }));

          // Synchronize episode change for viewers if host switched episode
          const targetEpId = p.currentEpisodeId || (p.contentType === "series" ? p.streamId : null);
          if (
            targetEpId &&
            lastSyncedEpisodeRef.current.id !== undefined &&
            (String(lastSyncedEpisodeRef.current.id) !== String(targetEpId) ||
              (p.seasonNumber && lastSyncedEpisodeRef.current.season !== p.seasonNumber))
          ) {
            console.log(`%c[VIEWER-POLL-EPISODE-CHANGE] Syncing to episode ${p.episodeNumber || targetEpId} (id: ${targetEpId})`, "color: #ec4899; font-weight: bold;");
            lastSyncedEpisodeRef.current = { id: targetEpId, season: p.seasonNumber };
            toast.info(`O Host alterou para o Episódio ${p.episodeNumber || ""}`);
            if (onEpisodeChangeRequestRef.current) {
              onEpisodeChangeRequestRef.current({
                seasonNumber: p.seasonNumber || 1,
                episodeNumber: p.episodeNumber || 1,
                episodeId: Number(targetEpId),
                streamId: p.streamId || targetEpId,
                episodeName: p.episodeName || undefined,
                currentTime: p.currentTime || 0,
              });
            }
          } else if (targetEpId && lastSyncedEpisodeRef.current.id === undefined) {
            lastSyncedEpisodeRef.current = { id: targetEpId, season: p.seasonNumber };
          }

          // Synchronize viewer video playback with smooth projected time to prevent stutter/micro-jumps
          if (videoRef?.current) {
            const video = videoRef.current;
            const isPlaying = p.playbackState === "playing";

            // When playing, project the host time forward based on time elapsed since the server snapshot
            let targetTime = p.currentTime;
            if (isPlaying && p.serverTime) {
              const elapsedSec = Math.max(0, (Date.now() - p.serverTime) / 1000);
              // Project up to 2.5s (the interval between host state syncs)
              targetTime = p.currentTime + Math.min(elapsedSec, 2.5);
            }

            const diff = Math.abs(video.currentTime - targetTime);

            // 1. Playback State Synchronization (Play/Pause)
            if (p.playbackState === "paused" && !video.paused) {
              console.log(`%c[VIEWER-POLL-PAUSE] Syncing state to PAUSED at ${p.currentTime.toFixed(2)}s`, "color: #ef4444; font-weight: bold;");
              isApplyingRemoteEventRef.current = true;
              video.pause();
              video.currentTime = p.currentTime;
              setTimeout(() => {
                isApplyingRemoteEventRef.current = false;
              }, 200);
            } else if (p.playbackState === "playing" && video.paused) {
              console.log(`%c[VIEWER-POLL-PLAY] Syncing state to PLAYING at ${targetTime.toFixed(2)}s`, "color: #10b981; font-weight: bold;");
              isApplyingRemoteEventRef.current = true;
              if (Math.abs(video.currentTime - targetTime) > 2.0) {
                video.currentTime = targetTime;
              }
              video.play().catch(() => {});
              setTimeout(() => {
                isApplyingRemoteEventRef.current = false;
              }, 200);
            } else if (isPlaying) {
              // 2. Continuous Playback Drift Correction:
              // Only seek if genuinely drifted by > 3.0 seconds (e.g. host skipped forward/backward).
              // Minor differences (<3s) are normal buffering differences and must NOT cause stutter.
              if (diff > 3.0) {
                console.log(`%c[VIEWER-POLL-SEEK] Syncing seek jump from ${video.currentTime.toFixed(2)}s to ${targetTime.toFixed(2)}s (diff: ${diff.toFixed(2)}s)`, "color: #f59e0b; font-weight: bold;");
                isApplyingRemoteEventRef.current = true;
                video.currentTime = targetTime;
                setTimeout(() => {
                  isApplyingRemoteEventRef.current = false;
                }, 200);
              }
            }
          }
        }
      } catch {}
    }, 400);

    return () => {
      console.log(`[WP-POLL-STOP] Viewer stopped polling for party ${partyId}`);
      clearInterval(pollInterval);
    };
  }, [enabled, partyId, isHost, videoRef]);

  // Actions for the Host: Dual-Channel broadcast (WebSocket for sub-10ms latency + HTTP for persistent state & firewalled viewers)
  const sendPlay = useCallback(
    (currentTime: number) => {
      if (!isHost || !partyId) {
        console.warn(`[WP-HOST-PLAY-BLOCKED] isHost=${isHost} partyId=${partyId}`);
        return;
      }
      const now = Date.now();
      if (lastSentRef.current.type === "play" && now - lastSentRef.current.timestamp < 200) return;
      lastSentRef.current = { type: "play", time: currentTime, timestamp: now };

      versionRef.current++;
      console.log(`%c[WP-HOST-PLAY] Broadcasting PLAY at ${currentTime.toFixed(2)}s (v${versionRef.current})`, "color: #10b981; font-weight: bold;");
      sendEvent({
        type: "player:play",
        partyId,
        currentTime,
        version: versionRef.current,
      });
      sendHttpCommand({ type: "play", currentTime });
    },
    [isHost, partyId, sendEvent, sendHttpCommand]
  );

  const sendPause = useCallback(
    (currentTime: number) => {
      if (!isHost || !partyId) {
        console.warn(`[WP-HOST-PAUSE-BLOCKED] isHost=${isHost} partyId=${partyId}`);
        return;
      }
      const now = Date.now();
      if (lastSentRef.current.type === "pause" && now - lastSentRef.current.timestamp < 200) return;
      lastSentRef.current = { type: "pause", time: currentTime, timestamp: now };

      versionRef.current++;
      console.log(`%c[WP-HOST-PAUSE] Broadcasting PAUSE at ${currentTime.toFixed(2)}s (v${versionRef.current})`, "color: #ef4444; font-weight: bold;");
      sendEvent({
        type: "player:pause",
        partyId,
        currentTime,
        version: versionRef.current,
      });
      sendHttpCommand({ type: "pause", currentTime });
    },
    [isHost, partyId, sendEvent, sendHttpCommand]
  );

  const sendSeek = useCallback(
    (currentTime: number) => {
      if (!isHost || !partyId) {
        console.warn(`[WP-HOST-SEEK-BLOCKED] isHost=${isHost} partyId=${partyId}`);
        return;
      }
      const now = Date.now();
      if (lastSentRef.current.type === "seek" && Math.abs(lastSentRef.current.time - currentTime) < 0.2 && now - lastSentRef.current.timestamp < 200) return;
      lastSentRef.current = { type: "seek", time: currentTime, timestamp: now };

      versionRef.current++;
      console.log(`%c[WP-HOST-SEEK] Broadcasting SEEK to ${currentTime.toFixed(2)}s (v${versionRef.current})`, "color: #f59e0b; font-weight: bold;");
      sendEvent({
        type: "player:seek",
        partyId,
        currentTime,
        version: versionRef.current,
      });
      sendHttpCommand({ type: "seek", currentTime });
    },
    [isHost, partyId, sendEvent, sendHttpCommand]
  );

  const sendEpisodeChange = useCallback(
    (data: {
      seasonNumber: number;
      episodeNumber: number;
      episodeId: number;
      streamId: number | string;
      episodeName?: string | undefined;
    }) => {
      if (!isHost || !partyId) return;
      versionRef.current++;
      sendEvent({
        type: "episode:change",
        partyId,
        seasonNumber: data.seasonNumber,
        episodeNumber: data.episodeNumber,
        episodeId: data.episodeId,
        episodeName: data.episodeName,
        streamId: data.streamId,
        currentTime: 0,
        version: versionRef.current,
      });
      sendHttpCommand({
        type: "episode:change",
        ...data,
      });
    },
    [isHost, partyId, sendEvent, sendHttpCommand]
  );

  const closeParty = useCallback(
    (reason = "A sessão foi encerrada pelo proprietário.") => {
      if (!partyId) return;
      sendEvent({
        type: "party:close",
        partyId,
        reason,
      });
      setPartyState((prev) => (prev ? { ...prev, status: "closed" } : null));
    },
    [partyId, sendEvent]
  );

  return {
    partyState,
    isConnected,
    isConnecting,
    isHost,
    memberCount: partyState?.memberCount || 1,
    members: partyState?.members || [],
    hostConnected,
    graceRemaining,
    error,
    syncingParticipant,
    isApplyingRemoteEventRef,
    sendPlay,
    sendPause,
    sendSeek,
    sendEpisodeChange,
    closeParty,
  };
}
