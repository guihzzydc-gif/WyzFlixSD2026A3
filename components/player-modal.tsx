"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  ArrowLeft,
  RotateCcw,
  RotateCw,
  HelpCircle,
  PictureInPicture,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Volume1,
  Volume2,
  VolumeX,
  Settings,
  Radio,
  SkipForward,
  Layers,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  Tv,
  Sparkles,
  Users,
  Copy,
  Crown,
  Eye,
  LogOut,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Hls from "hls.js";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import {
  setWatchingPresence,
  clearWatchingPresence,
} from "@/lib/discord-rpc-client";
import { useWatchParty } from "@/hooks/use-watch-party";
import { useAuth } from "@/hooks/use-auth";

interface PlayerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  seriesTitle?: string | undefined;
  /** Series ID if watching a series */
  seriesId?: string | number | null | undefined;
  /** HLS stream URL (.m3u8) */
  streamUrl: string | null;
  /** Whether the stream is loading */
  loading?: boolean;
  /** Available streams for audio/subtitle selection */
  streams?: { id: number; name: string }[];
  /** Stream type for constructing the proxy URL */
  streamType?: "vod" | "series";
  /** Media type ("movie" or "tv") */
  mediaType?: "movie" | "tv" | undefined;
  /** Poster image URL or TMDB path */
  posterPath?: string | null | undefined;
  /** Backdrop image URL or TMDB path */
  backdropPath?: string | null | undefined;
  /** Episode name */
  episodeName?: string | null | undefined;
  /** Episode number */
  episodeNumber?: number | null | undefined;
  /** Season number */
  seasonNumber?: number | null | undefined;
  /** Page URL for direct watch button in Discord */
  mediaUrl?: string | undefined;
  /** Callback for starting Discord video stream */
  onDiscordStream?: (() => void) | undefined;
  /** Storage key used to save/restore playback position */
  progressKey?: string | undefined;
  /** If true, start from the beginning ignoring saved progress */
  fromBeginning?: boolean | undefined;
  /** Callback for advancing to the next episode (series only) */
  onNextEpisode?: (() => void) | undefined;
  /** Label for next episode button, e.g. "E02" */
  nextEpisodeLabel?: string | undefined;
  /** Whether there is a next episode available */
  hasNextEpisode?: boolean | undefined;
  /** Series seasons list for drawer */
  seasons?:
    | Array<{ seasonNumber: number; name: string; episodeCount?: number }>
    | undefined;
  /** Current selected season number */
  currentSeason?: number | undefined;
  /** Callback when user selects a season */
  onSelectSeason?: ((seasonNumber: number) => void) | undefined;
  /** Episodes list for current season */
  episodes?:
    | Array<{
        id: number;
        episodeNumber: number;
        name: string;
        overview?: string;
        stillPath?: string | null;
      }>
    | undefined;
  /** Current active episode ID */
  currentEpisodeId?: number | null | undefined;
  /** Callback when user selects an episode from drawer */
  onSelectEpisode?: ((episodeId: number) => void) | undefined;
  /** Optional initial watch party ID (when joining via /party/:partyId) */
  initialPartyId?: string | null | undefined;
  /** Optional pre-configured resume time (e.g. from Watch Party state) */
  initialResumeTime?: number | undefined;
}

const safeGetStorage = (key?: string): string | null => {
  if (!key) return null;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return localStorage.getItem(key);
    }
  } catch {}
  return null;
};

const safeSetStorage = (key?: string, val?: string | number) => {
  if (!key || val === undefined) return;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem(key, String(val));
    }
  } catch {}
};

export function PlayerModal({
  open,
  onOpenChange,
  title,
  seriesTitle,
  seriesId,
  streamUrl,
  loading = false,
  streams = [],
  streamType = "vod",
  mediaType,
  posterPath,
  backdropPath,
  episodeName,
  episodeNumber,
  seasonNumber,
  mediaUrl,
  onDiscordStream,
  progressKey,
  fromBeginning = false,
  initialResumeTime = 0,
  onNextEpisode,
  nextEpisodeLabel,
  hasNextEpisode = false,
  seasons,
  currentSeason,
  onSelectSeason,
  episodes,
  currentEpisodeId,
  onSelectEpisode,
  initialPartyId,
}: PlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const centerAnimTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const loadedUrlRef = useRef<string | null>(null);

  const { user, activeProfile } = useAuth();

  const [partyId, setPartyId] = useState<string | null>(initialPartyId || null);
  const [isCreatedHost, setIsCreatedHost] = useState(false);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [isCreatingParty, setIsCreatingParty] = useState(false);
  const [partyCopied, setPartyCopied] = useState(false);
  const [isPartyTerminated, setIsPartyTerminated] = useState(false);
  const [partyTerminatedReason, setPartyTerminatedReason] = useState("");

  useEffect(() => {
    if (initialPartyId) {
      setPartyId(initialPartyId);
    }
  }, [initialPartyId]);

  const {
    partyState,
    isConnected: isPartyConnected,
    isHost: isPartyHost,
    memberCount: partyMemberCount,
    members: partyMembers,
    syncingParticipant,
    isApplyingRemoteEventRef: partyRemoteEventRef,
    sendPlay: sendPartyPlay,
    sendPause: sendPartyPause,
    sendSeek: sendPartySeek,
    sendEpisodeChange: sendPartyEpisodeChange,
    closeParty: sendPartyClose,
  } = useWatchParty({
    partyId,
    initialIsHost: isCreatedHost,
    enabled: Boolean(open && partyId),
    videoRef,
    onEpisodeChangeRequest: (epData) => {
      console.log(`[WP-VIEWER] Remote episode change: ep ${epData.episodeNumber} (id: ${epData.episodeId})`);
      setActiveStreamId(null);
      setSavedResumeTime(epData.currentTime || 0);
      if (videoRef.current) {
        videoRef.current.currentTime = epData.currentTime || 0;
      }
      if (onSelectSeason && epData.seasonNumber && epData.seasonNumber !== currentSeason) {
        onSelectSeason(epData.seasonNumber);
      }
      if (onSelectEpisode) {
        onSelectEpisode(epData.episodeId);
      }
    },
    onPartyClosed: (reason) => {
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch (e) {}
      }
      setIsPlaying(false);
      setIsPartyTerminated(true);
      setPartyTerminatedReason(reason || "A sessão de Watch Party foi encerrada pelo anfitrião.");
      setPartyId(null);
      setIsCreatedHost(false);
    },
  });

  const handleCreateParty = async () => {
    setIsCreatingParty(true);
    try {
      let targetStreamId: string | number | null = currentEpisodeId ?? activeStreamId ?? null;
      if (!targetStreamId && streams && streams.length > 0 && streams[0]?.id) {
        targetStreamId = streams[0].id;
      }
      if (!targetStreamId && streamUrl) {
        const match = streamUrl.match(/\/api\/video\/([^\/\?]+)/);
        if (match && match[1]) targetStreamId = match[1];
      }
      if (!targetStreamId && progressKey) {
        const parts = progressKey.split("_");
        const lastPart = parts[parts.length - 1];
        if (lastPart) targetStreamId = lastPart;
      }

      let catalogContentId = targetStreamId;
      if (mediaUrl) {
        const match = mediaUrl.match(/\/titulo\/(?:movie|tv)\/([^\/\?]+)/);
        if (match && match[1]) catalogContentId = match[1];
      }

      const res = await fetch("/api/party/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify((() => {
          const isPartySeries = mediaType === "tv" || (mediaType !== "movie" && streamType === "series");
          return {
            profileId: activeProfile?.id,
            profileName: activeProfile?.name || user?.name || "Host",
            contentType: isPartySeries ? "series" : "movie",
            contentId: catalogContentId || targetStreamId || 1,
            streamId: targetStreamId || catalogContentId || 1,
            title,
            seriesTitle: isPartySeries ? (seriesTitle || null) : null,
            posterPath: posterPath || null,
            backdropPath: backdropPath || null,
            seasonNumber: isPartySeries ? (seasonNumber || currentSeason || null) : null,
            episodeNumber: isPartySeries ? (episodeNumber || null) : null,
            episodeName: isPartySeries ? (episodeName || null) : null,
            currentEpisodeId: isPartySeries ? (currentEpisodeId || null) : null,
            currentTime: videoRef.current?.currentTime || 0,
            duration: videoRef.current?.duration || 0,
            playbackState: isPlaying ? "playing" : "paused",
          };
        })()),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erro ao criar Watch Party");
      }

      setIsCreatedHost(true);
      setPartyId(data.party.partyId);
      const url = typeof window !== "undefined" ? `${window.location.origin}/party/${data.party.partyId}` : `https://wyzflix.lat/party/${data.party.partyId}`;
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(url);
      }
      setPartyCopied(true);
      setTimeout(() => setPartyCopied(false), 2000);
      toast.success("Link da sessão copiado!");
    } catch (err: any) {
      toast.error(err.message || "Não foi possível criar a Watch Party");
    } finally {
      setIsCreatingParty(false);
    }
  };

  const handleCopyPartyLink = () => {
    if (!partyId) return;
    const url = typeof window !== "undefined" ? `${window.location.origin}/party/${partyId}` : `https://wyzflix.lat/party/${partyId}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setPartyCopied(true);
    toast.success("Link da sessão copiado!");
    setTimeout(() => setPartyCopied(false), 2000);
  };

  const handleCloseParty = async () => {
    if (!partyId) return;
    if (isPartyHost) {
      sendPartyClose("A sessão foi encerrada pelo proprietário.");
    }
    setPartyId(null);
    setIsCreatedHost(false);
    setPartyModalOpen(false);
    toast.info("Você saiu da Watch Party.");
  };

  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);
  const lastVolumeRef = useRef<number>(1);

  const [centerAnimation, setCenterAnimation] = useState<
    "play" | "pause" | null
  >(null);
  const [episodesDrawerOpen, setEpisodesDrawerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [screenCaptureBlocked, setScreenCaptureBlocked] = useState(false);
  const [nextEpisodeCountdown, setNextEpisodeCountdown] = useState<number | null>(null);
  const [nextEpisodeDismissed, setNextEpisodeDismissed] = useState(false);
  const autoNextTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Anti-Screen Recording Protection (Intercepts screen recording APIs)
  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    let originalGetDisplayMedia: any = null;
    if (navigator?.mediaDevices?.getDisplayMedia) {
      originalGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getDisplayMedia = async function (constraints?: DisplayMediaStreamOptions) {
        setScreenCaptureBlocked(true);
        if (videoRef.current) {
          videoRef.current.pause();
        }
        throw new DOMException(
          "Gravação de tela desativada para conteúdo protegido por direitos autorais.",
          "NotAllowedError"
        );
      };
    }

    return () => {
      if (originalGetDisplayMedia && navigator?.mediaDevices) {
        navigator.mediaDevices.getDisplayMedia = originalGetDisplayMedia;
      }
    };
  }, [open]);

  // TV / WebOS / AirPlay Cast Trigger
  const handleTvCast = useCallback(() => {
    // 1. Try iOS Safari AirPlay Picker (LG WebOS with AirPlay / Apple TV)
    if (videoRef.current && (videoRef.current as any).webkitShowPlaybackTargetPicker) {
      try {
        (videoRef.current as any).webkitShowPlaybackTargetPicker();
        toast.success("Selecione sua TV (LG WebOS, Samsung, AirPlay)");
        return;
      } catch {}
    }

    // 2. Try Remote Playback API (Android Chrome / Smart TV / Chromecast)
    if (
      videoRef.current &&
      (videoRef.current as any).remote &&
      typeof (videoRef.current as any).remote.prompt === "function"
    ) {
      try {
        (videoRef.current as any)
          .remote.prompt()
          .then(() => {
            toast.success("Transmitindo para a Smart TV!");
          })
          .catch(() => {
            setCastModalOpen(true);
          });
        return;
      } catch {}
    }

    // 3. Fallback: Open dedicated WebOS / Smart TV modal
    setCastModalOpen(true);
  }, []);

  // Fullscreen state listener
  useEffect(() => {
    const handleFsChange = () => {
      const isFs = Boolean(
        (typeof document !== "undefined" && document.fullscreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).webkitFullscreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).mozFullScreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).msFullscreenElement),
      );
      setIsFullscreen(isFs);
    };

    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    document.addEventListener("mozfullscreenchange", handleFsChange);
    document.addEventListener("MSFullscreenChange", handleFsChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
      document.removeEventListener("mozfullscreenchange", handleFsChange);
      document.removeEventListener("MSFullscreenChange", handleFsChange);
    };
  }, []);

  // Viewport orientation detection and auto-landscape mode
  const [viewportOrientation, setViewportOrientation] = useState<
    "portrait" | "landscape"
  >("landscape");
  const [isForcedLandscape, setIsForcedLandscape] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const updateOrientation = () => {
      const isPortrait =
        window.innerHeight > window.innerWidth && window.innerWidth <= 850;
      setViewportOrientation(isPortrait ? "portrait" : "landscape");
    };
    updateOrientation();
    window.addEventListener("resize", updateOrientation);
    window.addEventListener("orientationchange", updateOrientation);
    return () => {
      window.removeEventListener("resize", updateOrientation);
      window.removeEventListener("orientationchange", updateOrientation);
    };
  }, []);

  // Screen Orientation Lock API for supporting mobile devices
  useEffect(() => {
    if (open) {
      try {
        if (
          typeof screen !== "undefined" &&
          screen.orientation &&
          typeof (screen.orientation as any).lock === "function"
        ) {
          (screen.orientation as any).lock("landscape").catch(() => {});
        } else if (typeof (screen as any).lockOrientation === "function") {
          (screen as any).lockOrientation("landscape");
        } else if (typeof (screen as any).mozLockOrientation === "function") {
          (screen as any).mozLockOrientation("landscape");
        } else if (typeof (screen as any).msLockOrientation === "function") {
          (screen as any).msLockOrientation("landscape");
        }
      } catch {}
    } else {
      try {
        if (
          typeof screen !== "undefined" &&
          screen.orientation &&
          typeof screen.orientation.unlock === "function"
        ) {
          screen.orientation.unlock();
        } else if (typeof (screen as any).unlockOrientation === "function") {
          (screen as any).unlockOrientation();
        }
      } catch {}
    }
  }, [open]);

  const isRotatedMode =
    open && viewportOrientation === "portrait" && isForcedLandscape;

  // Scrubber dragging state
  const [isDraggingSeek, setIsDraggingSeek] = useState(false);
  const [dragSeekTime, setDragSeekTime] = useState(0);
  const [hoverSeekTime, setHoverSeekTime] = useState<number | null>(null);
  const [hoverSeekPercent, setHoverSeekPercent] = useState<number>(0);
  const isDraggingSeekRef = useRef(false);

  // Track last saved second to avoid saving too frequently
  const lastSavedTimeRef = useRef<number>(0);

  // Seasons horizontal scroll handling
  const seasonsScrollRef = useRef<HTMLDivElement>(null);
  const isDraggingSeasonsRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);

  const scrollSeasons = (direction: "left" | "right") => {
    if (seasonsScrollRef.current) {
      const amount = direction === "left" ? -200 : 200;
      seasonsScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
    }
  };

  const handleSeasonsMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingSeasonsRef.current = true;
    startXRef.current = e.pageX - (seasonsScrollRef.current?.offsetLeft || 0);
    scrollLeftRef.current = seasonsScrollRef.current?.scrollLeft || 0;
  };

  const handleSeasonsMouseLeaveOrUp = () => {
    isDraggingSeasonsRef.current = false;
  };

  const handleSeasonsMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingSeasonsRef.current || !seasonsScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - (seasonsScrollRef.current.offsetLeft || 0);
    const walk = (x - startXRef.current) * 1.5;
    seasonsScrollRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  // Auto scroll active season into view
  useEffect(() => {
    if (episodesDrawerOpen && seasonsScrollRef.current) {
      setTimeout(() => {
        const activeEl = seasonsScrollRef.current?.querySelector(
          "[data-active='true']",
        ) as HTMLElement | null;
        if (activeEl) {
          activeEl.scrollIntoView({
            behavior: "smooth",
            inline: "center",
            block: "nearest",
          });
        }
      }, 80);
    }
  }, [episodesDrawerOpen, currentSeason]);

  // Local state for stream selection and dynamic qualities
  const [activeStreamId, setActiveStreamId] = useState<number | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<
    "AUTO" | "UHD" | "FHD" | "HD" | "SD" | "CAM"
  >("HD");
  const [selectedAudio, setSelectedAudio] = useState<
    "AUTO" | "DUB" | "LEG" | "NONE"
  >("DUB");
  const [hlsLevels, setHlsLevels] = useState<
    Array<{ index: number; label: string; height: number }>
  >([]);
  const [currentHlsLevel, setCurrentHlsLevel] = useState<number>(-1); // -1 is Auto
  const [savedResumeTime, setSavedResumeTime] = useState<number>(initialResumeTime || 0);

  useEffect(() => {
    if (initialResumeTime && initialResumeTime > 0) {
      setSavedResumeTime(initialResumeTime);
    }
  }, [initialResumeTime]);

  // Sync initial stream
  useEffect(() => {
    if (streams && streams.length > 0 && streamType !== "series") {
      if (!activeStreamId || !streams.some((s) => s.id === activeStreamId)) {
        setActiveStreamId(streams[0]?.id ?? null);
      }
    } else {
      setActiveStreamId(null);
    }
  }, [streams, open, streamType]);

  useEffect(() => {
    if (streamType === "series") {
      setActiveStreamId(null);
    }
  }, [currentEpisodeId, streamUrl, streamType]);

  // Reset auto-next countdown whenever episode changes or modal closes
  useEffect(() => {
    if (autoNextTimerRef.current) {
      clearInterval(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    setNextEpisodeCountdown(null);
    setNextEpisodeDismissed(false);
  }, [currentEpisodeId, streamUrl, open]);

  const nextEpisodeObj = useMemo(() => {
    if (!episodes || !currentEpisodeId) return null;
    const currentIndex = episodes.findIndex((e) => e.id === currentEpisodeId);
    if (currentIndex !== -1 && currentIndex + 1 < episodes.length) {
      return episodes[currentIndex + 1];
    }
    return null;
  }, [episodes, currentEpisodeId]);

  const handleTriggerNextEpisode = useCallback(() => {
    if (!onNextEpisode) return;

    if (partyId && isPartyHost && episodes) {
      const currentIndex = episodes.findIndex((e) => e.id === currentEpisodeId);
      if (currentIndex !== -1 && currentIndex + 1 < episodes.length) {
        const nextEp = episodes[currentIndex + 1];
        if (nextEp) {
          sendPartyEpisodeChange({
            seasonNumber: currentSeason || seasonNumber || 1,
            episodeNumber: nextEp.episodeNumber,
            episodeId: nextEp.id,
            streamId: nextEp.id,
            episodeName: nextEp.name,
          });
        }
      }
    }

    onNextEpisode();
  }, [
    onNextEpisode,
    partyId,
    isPartyHost,
    episodes,
    currentEpisodeId,
    currentSeason,
    seasonNumber,
    sendPartyEpisodeChange,
  ]);

  const handleSelectEpisodeInDrawer = useCallback(
    (ep: { id: number; episodeNumber: number; name?: string }) => {
      if (partyId && isPartyHost) {
        sendPartyEpisodeChange({
          seasonNumber: currentSeason || seasonNumber || 1,
          episodeNumber: ep.episodeNumber,
          episodeId: ep.id,
          streamId: ep.id,
          episodeName: ep.name,
        });
      }
      setActiveStreamId(null);
      onSelectEpisode?.(ep.id);
    },
    [partyId, isPartyHost, currentSeason, seasonNumber, sendPartyEpisodeChange, onSelectEpisode]
  );

  const audioLabel =
    selectedAudio === "LEG"
      ? "Legenda Português"
      : selectedAudio === "NONE"
        ? "Sem Diálogos"
        : selectedAudio === "AUTO"
          ? "Áudio Automático"
          : "Áudio Português";

  const qualityLabel =
    selectedQuality === "AUTO"
      ? "Automático"
      : selectedQuality === "UHD"
        ? "UHD 4K"
        : selectedQuality;

  const handleSelectOption = (value: string) => {
    if (value.startsWith("stream_")) {
      const streamId = parseInt(value.replace("stream_", ""), 10);
      if (streamId !== activeStreamId) {
        const curTime = videoRef.current?.currentTime || 0;
        setSavedResumeTime(curTime);
        setActiveStreamId(streamId);
        const selected = streams.find((s) => s.id === streamId);
        toast.success(`Trocando para: ${selected?.name || "Nova versão"}`);
      }
      return;
    }

    if (value.startsWith("quality_")) {
      const q = value.replace("quality_", "").toUpperCase() as
        "AUTO" | "UHD" | "FHD" | "HD" | "SD" | "CAM";
      if (selectedQuality !== q) {
        const curTime = videoRef.current?.currentTime || 0;
        setSavedResumeTime(curTime);
        setSelectedQuality(q);

        if (hlsRef.current && hlsLevels.length > 0) {
          if (q === "AUTO") {
            hlsRef.current.currentLevel = -1;
            setCurrentHlsLevel(-1);
          } else if (q === "UHD") {
            const lvl =
              hlsLevels.find((l) => l.height >= 2160) ||
              hlsLevels[hlsLevels.length - 1];
            if (lvl) {
              hlsRef.current.currentLevel = lvl.index;
              setCurrentHlsLevel(lvl.index);
            }
          } else if (q === "FHD") {
            const lvl =
              hlsLevels.find((l) => l.height >= 1080 && l.height < 2160) ||
              hlsLevels[hlsLevels.length - 1];
            if (lvl) {
              hlsRef.current.currentLevel = lvl.index;
              setCurrentHlsLevel(lvl.index);
            }
          } else if (q === "HD") {
            const lvl =
              hlsLevels.find((l) => l.height >= 720 && l.height < 1080) ||
              hlsLevels[0];
            if (lvl) {
              hlsRef.current.currentLevel = lvl.index;
              setCurrentHlsLevel(lvl.index);
            }
          } else if (q === "SD" || q === "CAM") {
            const lvl = hlsLevels.find((l) => l.height < 720) || hlsLevels[0];
            if (lvl) {
              hlsRef.current.currentLevel = lvl.index;
              setCurrentHlsLevel(lvl.index);
            }
          }
        }
        toast.success(
          `Qualidade alterada para: ${q === "AUTO" ? "Automático" : q}`,
        );
      }
      return;
    }

    if (value.startsWith("audio_")) {
      const a = value.replace("audio_", "").toUpperCase() as
        "AUTO" | "DUB" | "LEG" | "NONE";
      if (selectedAudio !== a) {
        setSelectedAudio(a);
        const aLabel =
          a === "LEG"
            ? "Legenda Português"
            : a === "NONE"
              ? "Sem Diálogos"
              : a === "AUTO"
                ? "Automático"
                : "Áudio Português";
        toast.success(`Áudio alterado para: ${aLabel}`);
      }
      return;
    }

    if (value.startsWith("hls_")) {
      const levelIndex = parseInt(value.replace("hls_", ""), 10);
      if (hlsRef.current) {
        hlsRef.current.currentLevel = levelIndex;
        setCurrentHlsLevel(levelIndex);
        if (levelIndex === -1) {
          toast.success("Qualidade definida para: Automático");
        } else {
          const matched = hlsLevels.find((l) => l.index === levelIndex);
          toast.success(
            `Qualidade alterada para: ${matched?.label || `${matched?.height}p`}`,
          );
        }
      }
    }
  };

  const cleanStreamLabel = (name: string | undefined | null): string => {
    if (
      !name ||
      name === "Versão Principal" ||
      name === "Principal" ||
      name.toLowerCase().includes("kingplus")
    ) {
      return `${qualityLabel} (${audioLabel})`;
    }
    return name
      .replace(/\s*KingPlus\s*/gi, "")
      .replace(/\s*Stream Direto\s*/gi, "")
      .trim();
  };

  const currentUrl = activeStreamId
    ? `/api/video/${activeStreamId}?type=${streamType}&quality=${selectedQuality.toLowerCase()}&audio=${selectedAudio.toLowerCase()}${partyId ? `&partyId=${partyId}` : ""}`
    : streamUrl
      ? `${streamUrl}${streamUrl.includes("?") ? "&" : "?"}quality=${selectedQuality.toLowerCase()}&audio=${selectedAudio.toLowerCase()}${partyId ? `&partyId=${partyId}` : ""}`
      : null;
  const activeStream = streams.find(
    (s) => s.id === (activeStreamId || streams[0]?.id),
  );
  const activeStreamLabel =
    streams && streams.length > 1
      ? cleanStreamLabel(activeStream?.name)
      : `${qualityLabel} (${audioLabel})`;

  // Initialize HLS
  useEffect(() => {
    if (!open || !currentUrl || !videoRef.current) return;

    // Prevent re-loading video if base stream URL is already active
    if (loadedUrlRef.current) {
      const getBase = (u: string) => u.split("?")[0];
      if (getBase(loadedUrlRef.current) === getBase(currentUrl) && videoRef.current.src) {
        loadedUrlRef.current = currentUrl;
        return;
      }
    }

    loadedUrlRef.current = currentUrl;
    setError(null);
    setIsBuffering(true);
    const video = videoRef.current;

    // Destroy previous instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls =
      currentUrl.includes(".m3u8") || currentUrl.includes("/channel_m3u8/");

    if (!isHls) {
      video.src = currentUrl;
      // For non-HLS, seek after metadata loads
      video.addEventListener(
        "loadedmetadata",
        () => {
          setIsBuffering(false);
          const stored = safeGetStorage(progressKey);
          const targetTime =
            savedResumeTime > 5
              ? savedResumeTime
              : !fromBeginning && stored
                ? parseFloat(stored)
                : 0;
          if (targetTime > 5) video.currentTime = targetTime;
          video.play().catch(() => {});
        },
        { once: true },
      );
    } else if (Hls.isSupported()) {
      const hls = new Hls({
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
      });
      hlsRef.current = hls;

      hls.loadSource(currentUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setIsBuffering(false);
        // Extract real available quality levels
        if (hls.levels && hls.levels.length > 0) {
          const levels = hls.levels.map((lvl, index) => {
            let label = `${lvl.height}p`;
            if (lvl.height >= 2160) label = "4K UHD (2160p)";
            else if (lvl.height >= 1440) label = "2K QHD (1440p)";
            else if (lvl.height >= 1080) label = "Full HD (1080p)";
            else if (lvl.height >= 720) label = "HD (720p)";
            else if (lvl.height >= 480) label = "SD (480p)";
            else if (lvl.height >= 360) label = "360p";
            return { index, label, height: lvl.height };
          });
          setHlsLevels(levels);
        } else {
          setHlsLevels([]);
        }

        // Seek to saved position before playing
        const stored = safeGetStorage(progressKey);
        const targetTime =
          savedResumeTime > 5
            ? savedResumeTime
            : !fromBeginning && stored
              ? parseFloat(stored)
              : 0;
        if (targetTime > 5) {
          video.currentTime = targetTime;
        }
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              setError("Erro de rede ao carregar o stream. Tente novamente.");
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              break;
            default:
              setError("Erro ao reproduzir. Tente outro conteúdo.");
              hls.destroy();
              break;
          }
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = currentUrl;
      video.addEventListener("loadedmetadata", () => {
        if (!fromBeginning && progressKey) {
          const saved = safeGetStorage(progressKey);
          const savedTime = saved ? parseFloat(saved) : 0;
          if (savedTime > 5) video.currentTime = savedTime;
        }
        video.play().catch(() => {});
      });
    } else if (!isHls) {
      setError("Seu navegador não suporta reprodução HLS.");
    }

    const videoEl = videoRef.current;
    return () => {
      if (videoEl && progressKey && !fromBeginning) {
        const t = videoEl.currentTime;
        if (t > 2) safeSetStorage(progressKey, t);
      }
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [open, currentUrl, progressKey, fromBeginning]);

  // Discord Rich Presence synchronization
  const lastDiscordSyncRef = useRef<number>(0);

  const syncDiscordPresence = useCallback(
    (playingOverride?: boolean, curTimeOverride?: number) => {
      if (!open) return;
      const isNowPlaying =
        playingOverride !== undefined ? playingOverride : isPlaying;
      const nowCurTime =
        curTimeOverride !== undefined
          ? curTimeOverride
          : videoRef.current?.currentTime || currentTime || 0;
      const nowDuration = videoRef.current?.duration || duration || 0;

      const currentEp = episodes?.find((e) => e.id === currentEpisodeId);
      const activeEpName = episodeName || currentEp?.name;
      const activeEpNum = episodeNumber || currentEp?.episodeNumber;
      const activePoster = currentEp?.stillPath || backdropPath || posterPath;

      const isActualSeries =
        mediaType === "tv" ||
        (mediaType !== "movie" && (
          streamType === "series" ||
          Boolean(episodes?.length)
        ));

      setWatchingPresence({
        title,
        seriesTitle: isActualSeries ? (seriesTitle || undefined) : undefined,
        mediaType: isActualSeries ? "tv" : "movie",
        seasonNumber: isActualSeries
          ? (currentSeason || seasonNumber || undefined)
          : undefined,
        episodeNumber: isActualSeries ? (activeEpNum || undefined) : undefined,
        episodeName: isActualSeries ? (activeEpName || undefined) : undefined,
        posterUrl: activePoster,
        backdropUrl: backdropPath,
        currentTime: nowCurTime,
        duration: nowDuration,
        isPlaying: isNowPlaying,
        url: mediaUrl,
      });
    },
    [
      open,
      isPlaying,
      currentTime,
      duration,
      title,
      seriesTitle,
      streamType,
      mediaType,
      seasonNumber,
      currentSeason,
      episodeNumber,
      episodeName,
      episodes,
      currentEpisodeId,
      backdropPath,
      posterPath,
      mediaUrl,
    ],
  );

  // Centralized Server Playback Progress Synchronization (MongoDB)
  const lastServerSyncRef = useRef<number>(0);

  const syncServerProgress = useCallback(
    (curT?: number, durT?: number) => {
      if (fromBeginning) return;
      const currentT =
        curT !== undefined
          ? curT
          : videoRef.current?.currentTime || currentTime || 0;
      const durationT =
        durT !== undefined
          ? durT
          : videoRef.current?.duration || duration || 0;
      if (currentT < 2) return;

      let targetStreamId: string | number | null = currentEpisodeId ?? activeStreamId ?? null;
      if (!targetStreamId && streamUrl) {
        const match = streamUrl.match(/\/api\/video\/([^\/\?]+)/);
        if (match && match[1]) targetStreamId = match[1];
      }
      if (!targetStreamId && progressKey) {
        const parts = progressKey.split("_");
        const lastPart = parts[parts.length - 1];
        if (lastPart) targetStreamId = lastPart;
      }
      if (!targetStreamId) return;

      const isSeriesContent =
        mediaType === "tv" ||
        (mediaType !== "movie" && (
          streamType === "series" ||
          (Boolean(seriesTitle) && Boolean(episodeNumber !== undefined || currentEpisodeId))
        ));

      let resolvedSeriesId: string | undefined = undefined;
      if (isSeriesContent) {
        if (seriesId && String(seriesId) !== String(targetStreamId)) {
          resolvedSeriesId = String(seriesId);
        } else if (mediaUrl) {
          const match = mediaUrl.match(/\/titulo\/(?:tv|series)\/(\d+)/i);
          if (match && match[1]) resolvedSeriesId = match[1];
        }
      }

      let payloadTitle = title;
      if (isSeriesContent && seriesTitle) {
        if (!title.toLowerCase().startsWith(seriesTitle.toLowerCase())) {
          payloadTitle = `${seriesTitle} - ${title}`;
        }
      } else {
        if (payloadTitle.includes(" - ")) {
          const parts = payloadTitle.split(" - ").map((p) => p.trim());
          if (parts.length === 2 && parts[0] && parts[1] && parts[0].toLowerCase() === parts[1].toLowerCase()) {
            payloadTitle = parts[0];
          }
        }
      }

      const payload = {
        streamId: String(targetStreamId),
        mediaType: isSeriesContent ? ("series" as const) : ("movie" as const),
        title: payloadTitle,
        posterPath: posterPath || backdropPath || null,
        backdropPath: backdropPath || posterPath || null,
        currentTime: Math.floor(currentT),
        duration: Math.floor(durationT),
        season: isSeriesContent ? (seasonNumber || currentSeason || undefined) : undefined,
        episode: isSeriesContent ? (episodeNumber || undefined) : undefined,
        seriesId: isSeriesContent ? (resolvedSeriesId || undefined) : undefined,
      };

      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
    },
    [
      fromBeginning,
      currentTime,
      duration,
      currentEpisodeId,
      activeStreamId,
      streamUrl,
      progressKey,
      streamType,
      mediaType,
      seriesTitle,
      seriesId,
      mediaUrl,
      title,
      posterPath,
      backdropPath,
      seasonNumber,
      currentSeason,
      episodeNumber,
    ],
  );

  // Centralized Playback Session & Heartbeat Management (Simultaneous Screens Control)
  const playbackSessionIdRef = useRef<string | null>(null);
  const heartbeatTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!open) {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (playbackSessionIdRef.current) {
        const sid = playbackSessionIdRef.current;
        playbackSessionIdRef.current = null;
        fetch("/api/playback/stop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playbackSessionId: sid }),
        }).catch(() => {});
      }
      return;
    }

    let targetStreamId: string | number | null = currentEpisodeId ?? activeStreamId ?? null;
    if (!targetStreamId && streamUrl) {
      const match = streamUrl.match(/\/api\/video\/([^\/\?]+)/);
      if (match && match[1]) targetStreamId = match[1];
    }
    if (!targetStreamId && progressKey) {
      const parts = progressKey.split("_");
      const lastPart = parts[parts.length - 1];
      if (lastPart) targetStreamId = lastPart;
    }
    if (!targetStreamId) return;

    let isSubscribed = true;

    const initPlaybackSession = async () => {
      try {
        const isSessionSeries = mediaType === "tv" || (mediaType !== "movie" && streamType === "series");
        const res = await fetch("/api/playback/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            streamId: String(targetStreamId),
            mediaType: isSessionSeries ? "series" : "movie",
            season: isSessionSeries ? (seasonNumber || currentSeason || undefined) : undefined,
            episode: isSessionSeries ? (episodeNumber || undefined) : undefined,
            seriesId: isSessionSeries && seriesId ? String(seriesId) : undefined,
          }),
        });

        const json = await res.json();
        if (!isSubscribed) return;

        if (json.success && json.playbackSessionId) {
          playbackSessionIdRef.current = json.playbackSessionId;

          // Iniciar Heartbeat a cada 30 segundos
          if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = setInterval(() => {
            if (playbackSessionIdRef.current) {
              fetch("/api/playback/heartbeat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playbackSessionId: playbackSessionIdRef.current }),
              }).catch(() => {});
            }
          }, 30000);
        } else if (json.error?.code === "SCREEN_LIMIT_REACHED") {
          setError(json.error.message);
          toast.error(json.error.message, { duration: 7000 });
        }
      } catch {}
    };

    initPlaybackSession();

    return () => {
      isSubscribed = false;
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (playbackSessionIdRef.current) {
        const sid = playbackSessionIdRef.current;
        playbackSessionIdRef.current = null;
        fetch("/api/playback/stop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playbackSessionId: sid }),
        }).catch(() => {});
      }
    };
  }, [
    open,
    currentEpisodeId,
    activeStreamId,
    streamUrl,
    progressKey,
    streamType,
    mediaType,
    seasonNumber,
    currentSeason,
    episodeNumber,
    seriesTitle,
    seriesId,
  ]);

  // Cleanup on close
  useEffect(() => {
    if (!open) {
      clearWatchingPresence();
      if (videoRef.current && !fromBeginning) {
        const t = videoRef.current.currentTime;
        const d = videoRef.current.duration;
        if (t > 2) {
          if (progressKey) safeSetStorage(progressKey, t);
          syncServerProgress(t, d);
        }
      }
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      }
      setIsPlaying(false);
      setError(null);
      setCurrentTime(0);
      setDuration(0);
      setCenterAnimation(null);
      setEpisodesDrawerOpen(false);

      try {
        if (
          typeof document !== "undefined" &&
          document.fullscreenElement &&
          typeof document.exitFullscreen === "function"
        ) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {}
    }
  }, [open, progressKey, fromBeginning, syncServerProgress]);

  // Lock body scroll
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Controls visibility timeout
  const showControls = useCallback(() => {
    setIsControlsVisible(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused && !episodesDrawerOpen) {
        setIsControlsVisible(false);
      }
    }, 3000);
  }, [episodesDrawerOpen]);

  useEffect(() => {
    if (open) {
      showControls();
    }
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [open, showControls]);

  const triggerCenterAnimation = useCallback((type: "play" | "pause") => {
    setCenterAnimation(type);
    if (centerAnimTimeoutRef.current)
      clearTimeout(centerAnimTimeoutRef.current);
    centerAnimTimeoutRef.current = setTimeout(() => {
      setCenterAnimation(null);
    }, 550);
  }, []);

  // Actions
  const handlePlayPause = useCallback(() => {
    if (!videoRef.current) return;

    // In Watch Party mode, only the HOST controls playback
    if (partyId && !isPartyHost) {
      toast.info("A reprodução é sincronizada e controlada pelo Host.", { duration: 2000 });
      return;
    }

    console.log(`[PLAYER-PLAY-PAUSE-CLICK] paused=${videoRef.current.paused} partyId=${partyId} isPartyHost=${isPartyHost}`);

    if (videoRef.current.paused) {
      const curTime = videoRef.current.currentTime || 0;
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
      triggerCenterAnimation("play");
      if (partyId && isPartyHost) {
        console.log(`[PLAYER-CALL-SEND-PLAY] time=${curTime}`);
        sendPartyPlay(curTime);
      }
    } else {
      const curTime = videoRef.current.currentTime || 0;
      videoRef.current.pause();
      setIsPlaying(false);
      triggerCenterAnimation("pause");
      if (partyId && isPartyHost) {
        console.log(`[PLAYER-CALL-SEND-PAUSE] time=${curTime}`);
        sendPartyPause(curTime);
      }
    }
    showControls();
  }, [showControls, triggerCenterAnimation, partyId, isPartyHost, sendPartyPlay, sendPartyPause]);

  const handleVolumeChange = useCallback(
    (newVolume: number) => {
      if (!videoRef.current) return;
      const clamped = Math.max(0, Math.min(1, newVolume));
      videoRef.current.volume = clamped;
      setVolume(clamped);
      if (clamped === 0) {
        videoRef.current.muted = true;
        setIsMuted(true);
      } else {
        videoRef.current.muted = false;
        setIsMuted(false);
        lastVolumeRef.current = clamped;
      }
      showControls();
    },
    [showControls],
  );

  const toggleMute = useCallback(() => {
    if (!videoRef.current) return;
    if (isMuted || volume === 0) {
      const targetVol =
        lastVolumeRef.current > 0.05 ? lastVolumeRef.current : 1;
      videoRef.current.muted = false;
      videoRef.current.volume = targetVol;
      setIsMuted(false);
      setVolume(targetVol);
    } else {
      lastVolumeRef.current = volume;
      videoRef.current.muted = true;
      setIsMuted(true);
    }
    showControls();
  }, [showControls, isMuted, volume]);

  const toggleFullscreen = useCallback(() => {
    try {
      if (
        typeof window !== "undefined" &&
        window.electronAPI?.toggleFullscreen
      ) {
        window.electronAPI.toggleFullscreen();
      }

      const isFs = Boolean(
        (typeof document !== "undefined" && document.fullscreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).webkitFullscreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).mozFullScreenElement) ||
        (typeof document !== "undefined" &&
          (document as any).msFullscreenElement),
      );

      if (isFs) {
        if (typeof document.exitFullscreen === "function") {
          document.exitFullscreen().catch(() => {});
        } else if (
          typeof (document as any).webkitExitFullscreen === "function"
        ) {
          (document as any).webkitExitFullscreen();
        }
      } else {
        const el = wrapperRef.current || videoRef.current;
        if (el) {
          if (typeof el.requestFullscreen === "function") {
            el.requestFullscreen().catch(() => {});
          } else if (
            typeof (el as any).webkitRequestFullscreen === "function"
          ) {
            (el as any).webkitRequestFullscreen();
          } else if (
            videoRef.current &&
            typeof (videoRef.current as any).webkitEnterFullscreen ===
              "function"
          ) {
            (videoRef.current as any).webkitEnterFullscreen();
          }
        }
      }
    } catch {}
    showControls();
  }, [showControls]);

  const skipTime = useCallback(
    (amount: number) => {
      if (!videoRef.current) return;

      if (partyId && !isPartyHost) {
        toast.info("Apenas o Host pode avançar ou retroceder a reprodução.", { duration: 2000 });
        return;
      }

      const newTime = Math.max(
        0,
        Math.min(
          videoRef.current.duration || 0,
          videoRef.current.currentTime + amount,
        ),
      );
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
      syncDiscordPresence(isPlaying, newTime);
      if (partyId && isPartyHost) {
        sendPartySeek(newTime);
      }
      showControls();
    },
    [showControls, syncDiscordPresence, isPlaying, partyId, isPartyHost, sendPartySeek],
  );

  const calculateSeekTime = useCallback(
    (clientX: number, clientY?: number): { time: number; percent: number } => {
      if (!progressBarRef.current || !duration) return { time: 0, percent: 0 };
      const rect = progressBarRef.current.getBoundingClientRect();
      let percent = 0;
      if (isRotatedMode && clientY !== undefined) {
        // In 90deg clockwise rotation, progress goes along the vertical screen axis from rect.top to rect.bottom
        percent = Math.max(
          0,
          Math.min(1, (clientY - rect.top) / (rect.height || 1)),
        );
      } else {
        percent = Math.max(
          0,
          Math.min(1, (clientX - rect.left) / (rect.width || 1)),
        );
      }
      const time = percent * duration;
      return { time, percent };
    },
    [duration, isRotatedMode],
  );

  const handleProgressPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!videoRef.current || !duration) return;

      if (partyId && !isPartyHost) {
        toast.info("Apenas o Host pode alterar a posição do vídeo.", { duration: 2000 });
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
      isDraggingSeekRef.current = true;
      setIsDraggingSeek(true);
      const { time, percent } = calculateSeekTime(e.clientX, e.clientY);
      setDragSeekTime(time);
      setCurrentTime(time);
      videoRef.current.currentTime = time;
      setHoverSeekTime(time);
      setHoverSeekPercent(percent * 100);
      showControls();
    },
    [calculateSeekTime, duration, showControls, partyId, isPartyHost],
  );

  const handleProgressPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!duration) return;
      const { time, percent } = calculateSeekTime(e.clientX, e.clientY);
      setHoverSeekTime(time);
      setHoverSeekPercent(percent * 100);
      if (isDraggingSeekRef.current) {
        setDragSeekTime(time);
        setCurrentTime(time);
        if (videoRef.current) {
          videoRef.current.currentTime = time;
        }
        showControls();
      }
    },
    [calculateSeekTime, duration, showControls],
  );

  const handleProgressPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isDraggingSeekRef.current) {
        isDraggingSeekRef.current = false;
        setIsDraggingSeek(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
        const { time } = calculateSeekTime(e.clientX, e.clientY);
        if (videoRef.current) {
          videoRef.current.currentTime = time;
          setCurrentTime(time);
        }
        if (partyId && isPartyHost) {
          sendPartySeek(time);
        }
        syncDiscordPresence(isPlaying, time);
        showControls();
      }
    },
    [calculateSeekTime, showControls, syncDiscordPresence, isPlaying, partyId, isPartyHost, sendPartySeek],
  );

  const handleProgressPointerLeave = useCallback(() => {
    if (!isDraggingSeekRef.current) {
      setHoverSeekTime(null);
    }
  }, []);

  const togglePiP = useCallback(() => {
    if (!videoRef.current) return;
    try {
      if (typeof document !== "undefined" && document.pictureInPictureElement) {
        if (typeof document.exitPictureInPicture === "function") {
          document.exitPictureInPicture().catch(() => {});
        }
      } else if (
        typeof videoRef.current.requestPictureInPicture === "function"
      ) {
        videoRef.current.requestPictureInPicture().catch(() => {});
      } else if (
        typeof (videoRef.current as any).webkitSetPresentationMode ===
        "function"
      ) {
        const currentMode = (videoRef.current as any).webkitPresentationMode;
        (videoRef.current as any).webkitSetPresentationMode(
          currentMode === "picture-in-picture"
            ? "inline"
            : "picture-in-picture",
        );
      }
    } catch {}
    showControls();
  }, [showControls]);

  // Keyboard controls handler
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (e.key === "Escape") {
        if (episodesDrawerOpen) {
          setEpisodesDrawerOpen(false);
        } else {
          onOpenChange(false);
        }
      } else if (e.key === " " || e.key === "k" || e.key === "K") {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === "ArrowLeft" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        skipTime(-10);
      } else if (e.key === "ArrowRight" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        skipTime(10);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        handleVolumeChange(Math.min(1, (isMuted ? 0 : volume) + 0.05));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        handleVolumeChange(Math.max(0, (isMuted ? 0 : volume) - 0.05));
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      } else if (e.key === "n" || e.key === "N") {
        if (onNextEpisode && hasNextEpisode) {
          e.preventDefault();
          handleTriggerNextEpisode();
        }
      } else if (e.key === "e" || e.key === "E") {
        if (streamType === "series" && episodes && episodes.length > 0) {
          e.preventDefault();
          setEpisodesDrawerOpen((prev) => !prev);
        }
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [
    open,
    onOpenChange,
    handlePlayPause,
    skipTime,
    handleVolumeChange,
    toggleMute,
    toggleFullscreen,
    volume,
    isMuted,
    onNextEpisode,
    hasNextEpisode,
    episodesDrawerOpen,
    streamType,
    episodes,
  ]);

  // Video Events
  const handleTimeUpdate = () => {
    if (!videoRef.current || isDraggingSeekRef.current) return;
    const t = videoRef.current.currentTime;
    setCurrentTime(t);

    // Save progress to localStorage every 5 seconds
    if (
      progressKey &&
      !fromBeginning &&
      Math.abs(t - lastSavedTimeRef.current) >= 5
    ) {
      lastSavedTimeRef.current = t;
      safeSetStorage(progressKey, t);
    }

    // Sync Discord Presence every 10 seconds or on first tick
    const now = Date.now();
    if (now - lastDiscordSyncRef.current > 10000) {
      lastDiscordSyncRef.current = now;
      syncDiscordPresence(true, t);
    }

    // Sync Server Playback Progress every 12 seconds
    if (now - lastServerSyncRef.current > 12000) {
      lastServerSyncRef.current = now;
      syncServerProgress(t, videoRef.current.duration);
    }

    // Auto Next Episode Countdown (Streaming platform style)
    const d = videoRef.current.duration;
    if (
      (streamType === "series" || mediaType === "tv") &&
      hasNextEpisode &&
      onNextEpisode &&
      !nextEpisodeDismissed &&
      d > 25 &&
      t >= d - 12
    ) {
      if (nextEpisodeCountdown === null && !autoNextTimerRef.current) {
        let remaining = 8;
        setNextEpisodeCountdown(remaining);
        autoNextTimerRef.current = setInterval(() => {
          remaining--;
          if (remaining <= 0) {
            if (autoNextTimerRef.current) {
              clearInterval(autoNextTimerRef.current);
              autoNextTimerRef.current = null;
            }
            setNextEpisodeCountdown(null);
            handleTriggerNextEpisode();
          } else {
            setNextEpisodeCountdown(remaining);
          }
        }, 1000);
      }
    } else if (d > 25 && t < d - 18 && nextEpisodeCountdown !== null) {
      // User seeked backwards: cancel countdown
      if (autoNextTimerRef.current) {
        clearInterval(autoNextTimerRef.current);
        autoNextTimerRef.current = null;
      }
      setNextEpisodeCountdown(null);
    }
  };

  const handleDurationChange = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration);
    syncDiscordPresence(isPlaying, videoRef.current.currentTime);
  };

  const handleVideoError = () => {
    const mediaErr = videoRef.current?.error;
    if (mediaErr?.code === 2) {
      setError("Erro de rede ao carregar a transmissão.");
    } else if (mediaErr?.code === 3) {
      setError("Erro ao decodificar a transmissão de vídeo.");
    } else if (mediaErr?.code === 4) {
      setError("Transmissão indisponível ou formato incompatível.");
    } else {
      setError("O provedor de transmissão está temporariamente indisponível.");
    }
    setIsBuffering(false);
  };

  const handleRetryPlayback = () => {
    setError(null);
    setIsBuffering(true);
    loadedUrlRef.current = null;
    if (videoRef.current && currentUrl) {
      if (hlsRef.current) {
        hlsRef.current.loadSource(currentUrl);
        hlsRef.current.startLoad();
      } else {
        videoRef.current.src = currentUrl;
        videoRef.current.load();
        videoRef.current.play().catch(() => {});
      }
    }
  };

  // Helper to format time
  const formatTime = (secs: number) => {
    if (isNaN(secs)) return "0:00";
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    }
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  if (!open) return null;

  const displayTime = isDraggingSeek ? dragSeekTime : currentTime;
  const progressPercent =
    duration > 0
      ? Math.max(0, Math.min(100, (displayTime / duration) * 100))
      : 0;

  return (
    <div
      ref={wrapperRef}
      onMouseMove={showControls}
      style={
        isRotatedMode
          ? {
              width: "100dvh",
              height: "100dvw",
              position: "fixed",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%) rotate(90deg)",
              maxWidth: "100dvh",
              maxHeight: "100dvw",
              zIndex: 50,
            }
          : {
              width: "100%",
              height: "100%",
              position: "fixed",
              top: 0,
              left: 0,
              zIndex: 50,
            }
      }
      className="bg-black flex items-center justify-center select-none overflow-hidden"
    >
      {/* HTML5 Video Element */}
      {currentUrl && !error ? (
        <video
          ref={videoRef}
          className="w-full h-full object-contain pointer-events-none"
          autoPlay
          playsInline
          onTimeUpdate={handleTimeUpdate}
          onDurationChange={handleDurationChange}
          onLoadedMetadata={() => {
            setIsBuffering(false);
            syncDiscordPresence(isPlaying);
          }}
          onLoadedData={() => setIsBuffering(false)}
          onCanPlay={() => setIsBuffering(false)}
          onCanPlayThrough={() => setIsBuffering(false)}
          onSeeked={() => {
            setIsBuffering(false);
            const curTime = videoRef.current?.currentTime || 0;
            syncDiscordPresence(isPlaying, curTime);
            console.log(`[VIDEO-EVENT-SEEKED] curTime=${curTime} partyId=${partyId} isPartyHost=${isPartyHost} isRemote=${partyRemoteEventRef.current}`);
            // Only send seek to party if Host triggered it (not a remote sync)
            if (partyId && isPartyHost && !partyRemoteEventRef.current) {
              sendPartySeek(curTime);
            }
          }}
          onError={handleVideoError}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
            syncDiscordPresence(true);
            const curTime = videoRef.current?.currentTime || 0;
            console.log(`[VIDEO-EVENT-PLAYING] curTime=${curTime} partyId=${partyId} isPartyHost=${isPartyHost} isRemote=${partyRemoteEventRef.current}`);
            // Only send play to party if Host triggered it (not a remote sync)
            if (partyId && isPartyHost && !partyRemoteEventRef.current) {
              sendPartyPlay(curTime);
            }
          }}
          onPause={() => {
            setIsBuffering(false);
            setIsPlaying(false);
            syncDiscordPresence(false);
            const curTime = videoRef.current?.currentTime || 0;
            console.log(`[VIDEO-EVENT-PAUSE] curTime=${curTime} partyId=${partyId} isPartyHost=${isPartyHost} isRemote=${partyRemoteEventRef.current}`);
            // Only send pause to party if Host triggered it (not a remote sync)
            if (partyId && isPartyHost && !partyRemoteEventRef.current) {
              sendPartyPause(curTime);
            }
            if (videoRef.current && !fromBeginning) {
              const t = videoRef.current.currentTime;
              const d = videoRef.current.duration;
              if (t > 2) {
                if (progressKey) safeSetStorage(progressKey, t);
                syncServerProgress(t, d);
              }
            }
          }}
          onEnded={() => {
            if (videoRef.current) {
              syncServerProgress(
                videoRef.current.duration,
                videoRef.current.duration
              );
            }
            if (autoNextTimerRef.current) {
              clearInterval(autoNextTimerRef.current);
              autoNextTimerRef.current = null;
            }
            setNextEpisodeCountdown(null);

            if (onNextEpisode && hasNextEpisode) {
              toast.info("Iniciando próximo episódio...");
              handleTriggerNextEpisode();
            }
          }}
        />
      ) : null}


      {/* Buffering Indicator: Only show if buffering/loading and frame is not already ready in pause state */}
      {((isBuffering || loading) && !(videoRef.current && videoRef.current.readyState >= 2 && !isPlaying)) && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none z-20">
          <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-[var(--t-accent)] animate-spin"></div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 text-white gap-4 z-20 px-4 text-center">
          <Play className="size-12 text-white/50" />
          <p className="text-sm font-bold tracking-widest uppercase text-white/60 max-w-md">
            {error}
          </p>
          <button
            onClick={handleRetryPlayback}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[var(--t-accent)] hover:opacity-90 active:scale-95 text-white text-xs font-bold tracking-wide uppercase transition-all shadow-lg shadow-[var(--t-accent)]/30 cursor-pointer pointer-events-auto"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {syncingParticipant && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-40 px-5 py-2.5 rounded-2xl bg-black/85 backdrop-blur-xl border border-[var(--t-accent)]/50 shadow-2xl shadow-[var(--t-accent)]/25 flex items-center gap-3 animate-in fade-in zoom-in-95 duration-300 pointer-events-none select-none">
          <div className="relative flex items-center justify-center size-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--t-accent)] opacity-75"></span>
            <span className="relative inline-flex rounded-full size-2 bg-[var(--t-accent)]"></span>
          </div>
          <span className="text-xs font-medium text-white tracking-wide">
            <strong className="text-[var(--t-accent)] font-bold">{syncingParticipant.name}</strong> entrou na sala. Sincronizando participantes ({syncingParticipant.countdown}s)...
          </span>
        </div>
      )}

      {screenCaptureBlocked && (
        <div className="absolute inset-0 z-50 bg-black/98 backdrop-blur-3xl flex flex-col items-center justify-center text-center p-6 space-y-4 animate-in fade-in duration-200 pointer-events-auto select-none">
          <div className="size-16 rounded-2xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center text-[var(--t-accent)] shadow-2xl shadow-[var(--t-accent)]/30 animate-bounce">
            <ShieldAlert size={32} />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Gravação de Tela Bloqueada
            </h2>
            <p className="text-xs sm:text-sm text-white/60 leading-relaxed">
              O conteúdo do WyzFlix é protegido contra capturas e gravações de tela para conformidade de direitos autorais.
            </p>
          </div>
          <button
            onClick={() => setScreenCaptureBlocked(false)}
            className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition-all cursor-pointer"
          >
            Continuar assistindo
          </button>
        </div>
      )}

      <div
        className={cn(
          "absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/85 flex flex-col justify-between p-4 sm:p-6 transition-opacity duration-300 z-10",
          isControlsVisible || episodesDrawerOpen
            ? "opacity-100"
            : "opacity-0 pointer-events-none",
        )}
      >
        {/* TOP BAR OVERLAY */}
        <div
          className="flex items-center justify-between pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button
              onClick={() => onOpenChange(false)}
              className="w-10 h-10 rounded-full bg-white/5 border border-white/10 hover:bg-white hover:text-black flex items-center justify-center text-white transition-all cursor-pointer shadow-lg shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft size={20} />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[var(--t-accent)]">
                  REPRODUZINDO
                </p>
                {partyId && (
                  <div
                    onClick={() => setPartyModalOpen(true)}
                    className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[10px] font-semibold cursor-pointer transition-all backdrop-blur-md shadow-sm"
                    title="Configurações da Watch Party"
                  >
                    <span className="size-1.5 rounded-full bg-[var(--t-accent)] animate-pulse" />
                    <span>{isPartyHost ? "👑 Host" : "👁️ Espectador"}</span>
                    <span className="text-white/30">·</span>
                    <span className="text-white/80 font-medium">
                      {partyMemberCount} {partyMemberCount === 1 ? "espectador" : "espectadores"}
                    </span>
                  </div>
                )}
              </div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight drop-shadow-md flex items-center gap-1.5 truncate">
                <span className="truncate">{title}</span>
                <span className="text-white/40 font-normal text-xs shrink-0">
                  · {activeStreamLabel}
                </span>
              </h1>
            </div>
          </div>

          {/* Quick Rotation Toggle Button for Mobile */}
          {viewportOrientation === "portrait" && (
            <button
              onClick={() => setIsForcedLandscape((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white text-xs font-semibold backdrop-blur-md transition-all active:scale-95 cursor-pointer shadow-lg shrink-0"
              title={isRotatedMode ? "Modo Retrato" : "Modo Paisagem"}
            >
              <RotateCw
                size={14}
                className={isRotatedMode ? "text-[var(--t-accent)]" : "text-white"}
              />
              <span className="text-xs">
                {isRotatedMode ? "Retrato" : "Virar Tela"}
              </span>
            </button>
          )}
        </div>

        {/* MIDDLE CLICK AREA (Click anywhere in center to Play/Pause, Double-Click for Fullscreen) */}
        <div
          className="flex-1 w-full flex items-center justify-center cursor-pointer pointer-events-auto"
          onClick={handlePlayPause}
          onDoubleClick={toggleFullscreen}
        >
          {/* Animated Center Ripple Feedback */}
          <AnimatePresence>
            {centerAnimation && (
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1.15, opacity: 1 }}
                exit={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-black/70 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white shadow-[0_0_40px_rgba(0,0,0,0.8)] pointer-events-none"
              >
                {centerAnimation === "play" ? (
                  <Play className="size-9 sm:size-11 fill-white translate-x-0.5" />
                ) : (
                  <Pause className="size-9 sm:size-11 fill-white" />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* BOTTOM CONTROLS */}
        <div
          className="space-y-3 sm:space-y-4 pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Draggable Progress Bar Container */}
          <div
            ref={progressBarRef}
            onPointerDown={handleProgressPointerDown}
            onPointerMove={handleProgressPointerMove}
            onPointerUp={handleProgressPointerUp}
            onPointerCancel={handleProgressPointerUp}
            onPointerLeave={handleProgressPointerLeave}
            className="w-full py-2.5 -my-2.5 relative cursor-pointer select-none group touch-none flex items-center"
          >
            {/* Tooltip Hover Preview */}
            {hoverSeekTime !== null && duration > 0 && (
              <div
                className="absolute bottom-full mb-3.5 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[var(--t-bg)]/95 border border-white/20 text-white text-xs font-mono font-bold shadow-[0_4px_20px_rgba(0,0,0,0.8)] pointer-events-none whitespace-nowrap z-30 flex items-center gap-1 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
                style={{
                  left: `${Math.max(5, Math.min(95, hoverSeekPercent))}%`,
                }}
              >
                <span>{formatTime(hoverSeekTime)}</span>
              </div>
            )}

            {/* Background Track */}
            <div className="w-full h-1.5 group-hover:h-2.5 rounded-full bg-white/20 relative transition-all overflow-visible flex items-center">
              {/* Progress Fill (Solid Brand Pink) */}
              <div
                className={cn(
                  "h-full bg-[var(--t-accent)] shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_90%,_transparent)] rounded-full",
                  !isDraggingSeek &&
                    "transition-[width] duration-100 ease-linear",
                )}
                style={{ width: `${progressPercent}%` }}
              />

              {/* Scrubber Knob */}
              <div
                className={cn(
                  "absolute top-1/2 -translate-y-1/2 size-4 rounded-full bg-[var(--t-accent)] border-2 border-white shadow-[0_0_12px_var(--t-accent)] pointer-events-none",
                  isDraggingSeek
                    ? "scale-125 opacity-100"
                    : "opacity-0 group-hover:opacity-100 scale-100 transition-transform",
                )}
                style={{ left: `calc(${progressPercent}% - 8px)` }}
              />
            </div>
          </div>

          {/* Control Buttons */}
          <div className="flex items-center justify-between">
            {/* Left Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Play / Pause */}
              <button
                onClick={handlePlayPause}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white bg-white/10 hover:bg-[var(--t-accent)] active:scale-90 transition-all cursor-pointer shadow-md shadow-black/40 select-none"
                aria-label={isPlaying ? "Pausar" : "Reproduzir"}
                title={isPlaying ? "Pausar (Espaço)" : "Reproduzir (Espaço)"}
              >
                {isPlaying ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play
                    size={18}
                    fill="currentColor"
                    className="translate-x-0.5"
                  />
                )}
              </button>

              {/* Skip Back 10s */}
              <button
                onClick={() => skipTime(-10)}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer select-none"
                aria-label="Voltar 10 segundos"
                title="Voltar 10s (←)"
              >
                <RotateCcw size={18} />
              </button>

              {/* Skip Forward 10s */}
              <button
                onClick={() => skipTime(10)}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer select-none"
                aria-label="Avançar 10 segundos"
                title="Avançar 10s (→)"
              >
                <RotateCw size={18} />
              </button>

              {/* Next Episode Button (Series only) */}
              {onNextEpisode && hasNextEpisode && (
                <button
                  onClick={handleTriggerNextEpisode}
                  className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer select-none"
                  title={nextEpisodeLabel ? `Próximo Episódio: ${nextEpisodeLabel} (N)` : "Próximo Episódio (N)"}
                  aria-label="Próximo Episódio"
                >
                  <SkipForward size={18} />
                </button>
              )}

              {/* Volume Group (Slider appears ONLY when hovering over this group) */}
              <div
                className="flex items-center group/volume relative py-1"
                onMouseEnter={() => showControls()}
              >
                <button
                  onClick={toggleMute}
                  className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                  aria-label={
                    isMuted || volume === 0 ? "Ativar som" : "Mudar para mudo"
                  }
                  title={isMuted ? "Desmutar (M)" : "Mutar (M)"}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX size={18} className="text-[var(--t-accent)]" />
                  ) : volume < 0.5 ? (
                    <Volume1 size={18} />
                  ) : (
                    <Volume2 size={18} />
                  )}
                </button>

                {/* Interactive Volume Bar - ONLY appears on hover */}
                <div className="w-0 opacity-0 pointer-events-none group-hover/volume:w-20 sm:group-hover/volume:w-24 group-hover/volume:opacity-100 group-hover/volume:pointer-events-auto group-hover/volume:ml-1.5 overflow-hidden transition-all duration-300 ease-out flex items-center">
                  <div className="relative w-20 sm:w-24 h-1.5 bg-white/20 hover:bg-white/30 rounded-full flex items-center cursor-pointer group/bar">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isMuted ? 0 : volume}
                      onChange={(e) =>
                        handleVolumeChange(parseFloat(e.target.value))
                      }
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      aria-label="Volume"
                    />
                    {/* Visual filled track (Solid Brand Pink) */}
                    <div
                      className="h-full bg-[var(--t-accent)] shadow-[0_0_8px_color-mix(in_srgb,_var(--t-accent)_70%,_transparent)] rounded-full transition-all"
                      style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                    />
                    {/* Thumb indicator */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 size-3 rounded-full bg-[var(--t-accent)] border border-white shadow-[0_0_8px_var(--t-accent)] transition-all scale-90 group-hover/bar:scale-110"
                      style={{
                        left: `calc(${(isMuted ? 0 : volume) * 100}% - 6px)`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Time Indicator */}
              <div className="flex items-center gap-1 text-[11px] sm:text-xs font-mono font-medium text-white/75 select-none pl-1">
                <span>{formatTime(displayTime)}</span>
                <span className="text-white/30">/</span>
                <span className="text-white/50">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Episodes & Seasons Drawer Toggle (Series only) */}
              {streamType === "series" && (
                <button
                  onClick={() => setEpisodesDrawerOpen((prev) => !prev)}
                  className={cn(
                    "size-9 sm:size-10 rounded-xl flex items-center justify-center transition-all cursor-pointer select-none",
                    episodesDrawerOpen
                      ? "text-white bg-[var(--t-accent)] shadow-md shadow-[var(--t-accent)]/40"
                      : "text-white/70 hover:text-white hover:bg-white/10 active:scale-95",
                  )}
                  aria-label="Episódios e Temporadas (E)"
                  title="Episódios e Temporadas (E)"
                >
                  <Layers size={18} />
                </button>
              )}

              {/* Config / Video Versions Popover */}
              <div className="relative group/settings flex items-center">
                <button
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  className={cn(
                    "size-9 sm:size-10 rounded-xl flex items-center justify-center transition-all cursor-pointer select-none relative",
                    settingsOpen
                      ? "text-white bg-[var(--t-accent)] shadow-md shadow-[var(--t-accent)]/40"
                      : "text-white/70 hover:text-white hover:bg-white/10 active:scale-95",
                  )}
                  title="Opções de Vídeo e Áudio"
                  aria-label="Opções de Vídeo"
                >
                  <Settings
                    size={18}
                    className={cn(
                      "transition-transform duration-300",
                      settingsOpen && "rotate-45",
                    )}
                  />
                  {streams.length > 1 && (
                    <span className="absolute -top-0.5 -right-0.5 px-1 py-0.2 min-w-[14px] text-[8px] font-black uppercase tracking-wider rounded-md bg-[var(--t-accent)] text-white border border-white/20 flex items-center justify-center shadow-sm">
                      {selectedQuality === "AUTO" ? "HD" : selectedQuality}
                    </span>
                  )}
                </button>

                <div
                  className={cn(
                    "absolute bottom-full right-0 pb-3 z-30 pointer-events-auto transition-all",
                    settingsOpen
                      ? "block"
                      : "hidden group-hover/settings:block",
                  )}
                >
                  <div className="w-[calc(100vw-32px)] sm:w-80 max-w-sm bg-[var(--t-bg)]/98 backdrop-blur-2xl border border-white/15 rounded-2xl p-4 shadow-[0_10px_40px_rgba(0,0,0,0.8)] space-y-3 select-none text-white max-h-[75vh] overflow-y-auto">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                      <div className="flex items-center gap-1.5">
                        <Sparkles size={13} className="text-[var(--t-accent)]" />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--t-accent)]">
                          OPÇÕES DE VÍDEO
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-white/40 uppercase">
                        {streams.length > 1
                          ? `${streams.length} Versões`
                          : "Disponível"}
                      </span>
                    </div>

                    {/* QUALIDADE PREFERIDA (6 OPÇÕES) */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-white/50 block">
                        Qualidade preferida
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { key: "AUTO", label: "Automático" },
                          { key: "CAM", label: "CAM" },
                          { key: "SD", label: "SD" },
                          { key: "HD", label: "HD" },
                          { key: "FHD", label: "FHD" },
                          { key: "UHD", label: "UHD (4K)" },
                        ].map((q) => {
                          const isSelected = selectedQuality === q.key;
                          return (
                            <button
                              key={q.key}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOption(
                                  `quality_${q.key.toLowerCase()}`,
                                );
                              }}
                              className={cn(
                                "px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border min-h-[38px]",
                                isSelected
                                  ? "bg-[var(--t-accent)] text-white border-[var(--t-accent)] shadow-md shadow-[var(--t-accent)]/40"
                                  : "bg-white/[0.04] hover:bg-white/[0.09] text-white/70 hover:text-white border-white/[0.06]",
                              )}
                            >
                              <span>{q.label}</span>
                              {isSelected && (
                                <Check
                                  size={11}
                                  strokeWidth={3}
                                  className="shrink-0"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* ÁUDIO PREFERIDO (4 OPÇÕES) */}
                    <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-white/50 block">
                        Áudio preferido
                      </label>
                      <div className="space-y-1">
                        {[
                          { key: "AUTO", label: "Automático" },
                          { key: "DUB", label: "Áudio Português" },
                          { key: "LEG", label: "Legenda Português" },
                          { key: "NONE", label: "Sem Diálogos" },
                        ].map((a) => {
                          const isSelected = selectedAudio === a.key;
                          return (
                            <button
                              key={a.key}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOption(
                                  `audio_${a.key.toLowerCase()}`,
                                );
                              }}
                              className={cn(
                                "w-full px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border text-left min-h-[40px]",
                                isSelected
                                  ? "bg-[var(--t-accent)]/20 text-white border-[var(--t-accent)]/70 shadow-sm"
                                  : "bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border-white/[0.06]",
                              )}
                            >
                              <span>{a.label}</span>
                              {isSelected && (
                                <div className="size-4 rounded-full bg-[var(--t-accent)] flex items-center justify-center text-white shrink-0">
                                  <Check size={10} strokeWidth={3} />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Watch Party Popover */}
              <div className="relative group/party flex items-center">
                <button
                  onClick={() => setPartyModalOpen((prev) => !prev)}
                  className={cn(
                    "size-9 sm:size-10 rounded-xl flex items-center justify-center transition-all cursor-pointer select-none relative",
                    partyModalOpen || partyId
                      ? "text-white bg-[var(--t-accent)] shadow-md shadow-[var(--t-accent)]/40"
                      : "text-white/70 hover:text-white hover:bg-white/10 active:scale-95",
                  )}
                  title={
                    partyId
                      ? `Assistir Juntos (${partyMemberCount} ${partyMemberCount === 1 ? "conectado" : "conectados"})`
                      : "Assistir Juntos (Watch Party)"
                  }
                  aria-label="Assistir Juntos"
                >
                  <Users size={18} />
                  {partyId && (
                    <span className="absolute -top-0.5 -right-0.5 px-1 py-0.2 min-w-[14px] text-[8px] font-black rounded-md bg-[var(--t-accent)] text-white border border-white/20 flex items-center justify-center shadow-sm">
                      {partyMemberCount}
                    </span>
                  )}
                </button>

                {/* Popover anchored above button */}
                <div
                  className={cn(
                    "absolute bottom-full right-0 pb-3 z-30 pointer-events-auto transition-all",
                    partyModalOpen ? "block" : "hidden group-hover/party:block",
                  )}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="w-[calc(100vw-32px)] sm:w-80 max-w-sm bg-[var(--t-bg)]/98 backdrop-blur-2xl border border-white/15 rounded-2xl p-4 shadow-[0_10px_40px_rgba(0,0,0,0.8)] space-y-3 select-none text-white max-h-[75vh] overflow-y-auto">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                      <div className="flex items-center gap-1.5">
                        <Users size={13} className="text-[var(--t-accent)]" />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--t-accent)]">
                          ASSISTIR JUNTOS
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-white/40 uppercase">
                        {partyId
                          ? `${partyMemberCount} ${partyMemberCount === 1 ? "Conectado" : "Conectados"}`
                          : "Watch Party"}
                      </span>
                    </div>

                    {!partyId ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1 text-left">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white/90">
                            <Crown size={13} className="text-amber-400" />
                            <span>Você será o Host</span>
                          </div>
                          <p className="text-[11px] text-white/50 leading-relaxed">
                            Crie uma sessão sincronizada em tempo real. Você controla a reprodução de todos.
                          </p>
                        </div>

                        <button
                          onClick={handleCreateParty}
                          disabled={isCreatingParty}
                          className="w-full h-10 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent)] active:scale-98 text-white text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[var(--t-accent)]/30 cursor-pointer disabled:opacity-50"
                        >
                          {isCreatingParty ? (
                            <>
                              <Loader2 size={14} className="animate-spin" />
                              <span>Criando sessão...</span>
                            </>
                          ) : (
                            <>
                              <Users size={14} />
                              <span>Criar Sessão e Copiar Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Status badge */}
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                          <div className="flex items-center gap-2">
                            {isPartyHost ? (
                              <div className="size-6 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                                <Crown size={12} />
                              </div>
                            ) : (
                              <div className="size-6 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                                <Eye size={12} />
                              </div>
                            )}
                            <div>
                              <div className="text-xs font-bold text-white">
                                {isPartyHost ? "Você é o Host" : "Você é Espectador"}
                              </div>
                              <div className="text-[10px] text-white/50">
                                {isPartyHost
                                  ? "Controle total da reprodução"
                                  : "Sincronizado com o Host"}
                              </div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 text-[var(--t-accent)] text-[10px] font-extrabold">
                            AO VIVO
                          </span>
                        </div>

                        {/* Link box */}
                        <div className="space-y-1">
                          <label className="text-[10px] font-extrabold uppercase tracking-wider text-white/50 block">
                            Link de convite
                          </label>
                          <div className="flex items-center gap-1.5 p-1 pl-2.5 rounded-xl bg-black/60 border border-white/15">
                            <span className="text-[11px] font-mono text-white/80 truncate select-all flex-1">
                              {typeof window !== "undefined"
                                ? `${window.location.origin}/party/${partyId}`
                                : `https://wyzflix.lat/party/${partyId}`}
                            </span>
                            <button
                              onClick={handleCopyPartyLink}
                              className={cn(
                                "h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shrink-0",
                                partyCopied
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  : "bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white",
                              )}
                            >
                              {partyCopied ? (
                                <>
                                  <Check size={11} strokeWidth={3} />
                                  <span>Copiado!</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={11} />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Members */}
                        {partyMembers && partyMembers.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-extrabold uppercase tracking-wider text-white/50 block">
                                Espectadores ({partyMembers.length})
                              </label>
                              <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-400">
                                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Online
                              </span>
                            </div>
                            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                              {partyMembers.map((m, idx) => {
                                const avatarSrc = m.avatarUrl || "/avatars/avatar-1.png";
                                return (
                                  <div
                                    key={m.profileId || idx}
                                    className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] transition-all"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="relative shrink-0">
                                        <img
                                          src={avatarSrc}
                                          alt={m.profileName}
                                          className="size-6 rounded-full object-cover border border-white/20 bg-white/5"
                                          onError={(e) => {
                                            (e.currentTarget as HTMLImageElement).src = "/avatars/avatar-1.png";
                                          }}
                                        />
                                        <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 border border-black" />
                                      </div>
                                      <span className="font-semibold text-white/90 truncate text-xs">
                                        {m.profileName}
                                      </span>
                                    </div>
                                    {m.isHost ? (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[9px] font-extrabold text-amber-400 shrink-0 flex items-center gap-1">
                                        <Crown size={9} />
                                        HOST
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[9px] font-bold text-white/40 shrink-0">
                                        ESPECTADOR
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Close/Leave */}
                        <div className="pt-1">
                          {isPartyHost ? (
                            <button
                              onClick={handleCloseParty}
                              className="w-full h-8 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <AlertTriangle size={12} />
                              <span>Encerrar Watch Party</span>
                            </button>
                          ) : (
                            <button
                              onClick={handleCloseParty}
                              className="w-full h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/70 hover:text-white text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <LogOut size={12} />
                              <span>Sair da Sala</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Transmitir no Discord */}
              {onDiscordStream && (
                <button
                  onClick={onDiscordStream}
                  className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                  title="Transmitir no Discord"
                  aria-label="Transmitir no Discord"
                >
                  <Radio size={18} />
                </button>
              )}

              {/* Transmitir na TV (WebOS / Chromecast / AirPlay) */}
              <button
                onClick={handleTvCast}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                title="Transmitir na TV (LG WebOS, Samsung, Chromecast, AirPlay)"
                aria-label="Transmitir na TV"
              >
                <Tv size={18} />
              </button>

              {/* Help/Info */}
              <button
                onClick={() => {
                  toast.info(
                    "Atalhos: Espaço (Play/Pause), ←/→ (±10s), ↑/↓ (Volume), M (Mudo), N (Próximo Ep), E (Menu Eps), F (Tela Cheia)",
                  );
                }}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                title="Atalhos de teclado"
                aria-label="Ajuda e atalhos"
              >
                <HelpCircle size={18} />
              </button>

              {/* Picture in Picture */}
              <button
                onClick={togglePiP}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                aria-label="Miniplayer"
                title="Miniplayer (PiP)"
              >
                <PictureInPicture size={18} />
              </button>

              {/* Fullscreen */}
              <button
                onClick={toggleFullscreen}
                className="size-9 sm:size-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer select-none"
                aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                title={
                  isFullscreen ? "Sair da tela cheia (F)" : "Tela cheia (F)"
                }
              >
                {isFullscreen ? (
                  <Minimize2 size={18} />
                ) : (
                  <Maximize2 size={18} />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {episodesDrawerOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEpisodesDrawerOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm z-30 pointer-events-auto"
            />

            {/* Drawer Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="absolute top-0 right-0 bottom-0 w-full max-w-sm sm:max-w-md bg-[var(--t-bg)] border-l border-white/[0.08] shadow-[0_0_60px_rgba(0,0,0,0.9)] flex flex-col z-40 pointer-events-auto overflow-hidden select-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
                <div className="min-w-0 flex-1 mr-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[var(--t-accent)] mb-0.5">
                    EPISÓDIOS & TEMPORADAS
                  </p>
                  <h3 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                    {seriesTitle || title}
                  </h3>
                </div>

                <button
                  onClick={() => setEpisodesDrawerOpen(false)}
                  className="size-8 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-white/60 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                  aria-label="Fechar Episódios"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Seasons Selector (Interactive Wheel, Drag & Chevron Arrows) */}
              {seasons && seasons.length > 0 && (
                <div className="relative border-b border-white/[0.06] bg-black/40 shrink-0 group/seasons">
                  {/* Left Arrow */}
                  {seasons.length > 3 && (
                    <button
                      onClick={() => scrollSeasons("left")}
                      className="absolute left-1 top-1/2 -translate-y-1/2 z-10 size-6 rounded-full bg-black/80 hover:bg-[var(--t-accent)] border border-white/15 hover:border-[var(--t-accent)] text-white flex items-center justify-center transition-all opacity-0 group-hover/seasons:opacity-100 shadow-md cursor-pointer"
                      aria-label="Temporadas anteriores"
                    >
                      <ChevronLeft size={14} />
                    </button>
                  )}

                  <div
                    ref={seasonsScrollRef}
                    onWheel={(e) => {
                      if (e.deltaY !== 0) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    onMouseDown={handleSeasonsMouseDown}
                    onMouseLeave={handleSeasonsMouseLeaveOrUp}
                    onMouseUp={handleSeasonsMouseLeaveOrUp}
                    onMouseMove={handleSeasonsMouseMove}
                    className="p-3 sm:p-3.5 flex items-center gap-2 overflow-x-auto no-scrollbar cursor-grab active:cursor-grabbing select-none"
                    style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                  >
                    {seasons.map((s) => {
                      const isSelected = currentSeason === s.seasonNumber;
                      return (
                        <button
                          key={s.seasonNumber}
                          data-active={isSelected}
                          onClick={() => onSelectSeason?.(s.seasonNumber)}
                          className={cn(
                            "px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0",
                            isSelected
                              ? "bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] text-white shadow-lg shadow-[var(--t-accent)]/30 border border-[var(--t-accent)]"
                              : "bg-white/[0.04] hover:bg-white/[0.08] text-white/60 hover:text-white border border-white/[0.06]",
                          )}
                        >
                          {s.name || `Temporada ${s.seasonNumber}`}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Arrow */}
                  {seasons.length > 3 && (
                    <button
                      onClick={() => scrollSeasons("right")}
                      className="absolute right-1 top-1/2 -translate-y-1/2 z-10 size-6 rounded-full bg-black/80 hover:bg-[var(--t-accent)] border border-white/15 hover:border-[var(--t-accent)] text-white flex items-center justify-center transition-all opacity-0 group-hover/seasons:opacity-100 shadow-md cursor-pointer"
                      aria-label="Próximas temporadas"
                    >
                      <ChevronRight size={14} />
                    </button>
                  )}
                </div>
              )}

              {/* Episodes List (Custom Sleek Scrollbar) */}
              <div
                className="flex-1 overflow-y-auto p-3 space-y-2 wyz-custom-scrollbar"
                style={{ scrollbarWidth: "thin" }}
              >
                {episodes && episodes.length > 0 ? (
                  episodes.map((ep) => {
                    const isCurrent = ep.id === currentEpisodeId;
                    return (
                      <div
                        key={ep.id}
                        onClick={() => {
                          handleSelectEpisodeInDrawer(ep);
                        }}
                        className={cn(
                          "w-full text-left p-3 sm:p-3.5 rounded-2xl transition-all flex items-center justify-between gap-3.5 group cursor-pointer border",
                          isCurrent
                            ? "bg-gradient-to-r from-[var(--t-accent)]/25 via-[var(--t-accent)]/10 to-transparent border-[var(--t-accent)]/60 shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_25%,_transparent)]"
                            : "bg-[var(--t-surface)]/70 hover:bg-[var(--t-surface)] border-white/[0.04] hover:border-white/[0.12] active:scale-[0.99]",
                        )}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Big Episode Number */}
                          <span
                            className={cn(
                              "text-lg sm:text-xl font-mono font-black shrink-0 w-8 text-center",
                              isCurrent
                                ? "text-[var(--t-accent)] drop-shadow-[0_0_10px_color-mix(in_srgb,_var(--t-accent)_60%,_transparent)]"
                                : "text-white/30 group-hover:text-white/70 transition-colors",
                            )}
                          >
                            {String(ep.episodeNumber).padStart(2, "0")}
                          </span>

                          {/* Title & Info */}
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "text-xs sm:text-sm font-bold tracking-tight truncate",
                                isCurrent
                                  ? "text-white"
                                  : "text-white/80 group-hover:text-white transition-colors",
                              )}
                            >
                              {ep.name
                                ? `${ep.name}`
                                : `Episódio ${ep.episodeNumber}`}
                            </p>
                            <span className="inline-block text-[10px] font-semibold text-white/40 uppercase tracking-widest mt-0.5">
                              ÁUDIO PORTUGUÊS · HD
                            </span>
                          </div>
                        </div>

                        {/* Playing indicator / Play icon */}
                        {isCurrent ? (
                          <div className="shrink-0 size-8 rounded-full bg-[var(--t-accent)] flex items-center justify-center text-white shadow-[0_0_12px_var(--t-accent)]">
                            <Volume2 size={14} className="animate-pulse" />
                          </div>
                        ) : (
                          <div className="shrink-0 size-8 rounded-full bg-white/5 group-hover:bg-[var(--t-accent)]/30 border border-transparent group-hover:border-[var(--t-accent)]/50 flex items-center justify-center text-white/30 group-hover:text-white transition-all opacity-0 group-hover:opacity-100">
                            <Play
                              size={12}
                              className="fill-current translate-x-0.5"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="p-12 text-center text-white/40 text-xs font-semibold">
                    Nenhum episódio encontrado para esta temporada.
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {nextEpisodeCountdown !== null && nextEpisodeCountdown > 0 && hasNextEpisode && onNextEpisode && !nextEpisodeDismissed && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="absolute bottom-24 sm:bottom-28 right-4 sm:right-8 z-40 max-w-sm w-[calc(100vw-2rem)] sm:w-80 bg-[var(--t-surface)]/95 border border-white/20 rounded-3xl p-4 sm:p-5 shadow-2xl shadow-black/90 backdrop-blur-2xl text-white select-none pointer-events-auto overflow-hidden"
          >
            {/* Top countdown progress bar */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-white/10">
              <motion.div
                className="h-full bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)]"
                initial={{ width: "100%" }}
                animate={{ width: "0%" }}
                transition={{ duration: nextEpisodeCountdown, ease: "linear" }}
              />
            </div>

            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="relative flex size-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--t-accent)] opacity-75"></span>
                  <span className="relative inline-flex rounded-full size-2 bg-[var(--t-accent)]"></span>
                </span>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--t-accent)]">
                  Próximo em {nextEpisodeCountdown}s
                </span>
              </div>
              <button
                onClick={() => {
                  setNextEpisodeDismissed(true);
                  setNextEpisodeCountdown(null);
                  if (autoNextTimerRef.current) {
                    clearInterval(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                }}
                className="size-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/60 hover:text-white transition-all cursor-pointer"
                title="Cancelar transição automática"
              >
                <X size={13} />
              </button>
            </div>

            <div className="flex items-center gap-3.5 mb-4">
              <div className="size-11 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center shrink-0 text-[var(--t-accent)] shadow-inner">
                <Play size={18} className="fill-current ml-0.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] text-white/50 font-extrabold uppercase tracking-wider">
                  {nextEpisodeLabel || "Próximo Episódio"}
                </p>
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {nextEpisodeObj?.name || seriesTitle || title}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => {
                  if (autoNextTimerRef.current) {
                    clearInterval(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                  setNextEpisodeCountdown(null);
                  handleTriggerNextEpisode();
                }}
                className="flex-1 h-9 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white text-xs font-bold transition-all shadow-lg shadow-[var(--t-accent)]/30 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <Play size={13} className="fill-current" />
                <span>Assistir Agora</span>
              </button>
              <button
                onClick={() => {
                  setNextEpisodeDismissed(true);
                  setNextEpisodeCountdown(null);
                  if (autoNextTimerRef.current) {
                    clearInterval(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                }}
                className="px-3 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-xs font-semibold transition-all cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {castModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none pointer-events-auto"
            onClick={() => setCastModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[var(--t-surface)] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5 text-white text-left"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center text-[var(--t-accent)]">
                    <Tv size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white tracking-tight">
                      Transmitir na TV / WebOS
                    </h3>
                    <p className="text-xs text-white/50">
                      Assista na tela grande da sua TV LG, Samsung ou Chromecast
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setCastModalOpen(false)}
                  className="size-8 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/70 hover:text-white transition-all cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="space-y-3 text-xs text-white/80">
                {/* Opção 1: Transmissão Direta */}
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Sparkles size={14} className="text-[var(--t-accent)]" />
                      Opção 1: Transmissão Direta (Wi-Fi)
                    </span>
                    <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                      Recomendado
                    </span>
                  </div>
                  <p className="text-[11px] text-white/60 leading-relaxed">
                    Certifique-se de que seu celular e a Smart TV (LG WebOS / Samsung) estejam no mesmo Wi-Fi.
                  </p>
                  <button
                    onClick={() => {
                      if (videoRef.current && (videoRef.current as any).webkitShowPlaybackTargetPicker) {
                        try {
                          (videoRef.current as any).webkitShowPlaybackTargetPicker();
                          setCastModalOpen(false);
                          return;
                        } catch {}
                      }
                      if (videoRef.current && (videoRef.current as any).remote?.prompt) {
                        try {
                          (videoRef.current as any).remote.prompt();
                          setCastModalOpen(false);
                          return;
                        } catch {}
                      }
                      toast.info("Abra o menu de compartilhamento do seu navegador para transmitir à TV.");
                    }}
                    className="w-full h-9 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent)] active:scale-98 text-white font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[var(--t-accent)]/25"
                  >
                    <Tv size={14} />
                    <span>Conectar Dispositivo de TV</span>
                  </button>
                </div>

                {/* Opção 2: WebOS Browser / App TV */}
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Tv size={14} className="text-blue-400" />
                    Opção 2: Navegador WebOS (TV LG / Samsung)
                  </span>
                  <p className="text-[11px] text-white/60 leading-relaxed">
                    Abra o navegador da sua Smart TV LG e acesse <strong>wyzflix.lat/tv</strong> para parear com código instantaneamente.
                  </p>
                  <button
                    onClick={() => {
                      window.open("/tv", "_blank");
                    }}
                    className="w-full h-8 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer text-[11px]"
                  >
                    <span>Abrir Central de Conexão de TV (/tv)</span>
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Watch Party Termination Lock Overlay */}
      {isPartyTerminated && (
        <div
          className="absolute inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-300 pointer-events-auto select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="max-w-md w-full p-8 rounded-3xl bg-[var(--t-surface)]/95 border border-white/15 shadow-2xl flex flex-col items-center gap-5">
            <div className="size-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 shadow-lg shadow-red-500/10">
              <AlertTriangle size={32} />
            </div>

            <div className="space-y-2 text-center">
              <h2 className="text-xl font-black text-white tracking-tight">
                Watch Party Encerrada
              </h2>
              <p className="text-xs text-white/60 leading-relaxed max-w-xs mx-auto">
                {partyTerminatedReason || "O anfitrião encerrou esta sessão. A reprodução foi bloqueada."}
              </p>
            </div>

            <button
              onClick={() => {
                setIsPartyTerminated(false);
                onOpenChange(false);
              }}
              className="w-full h-11 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-98"
            >
              <ArrowLeft size={16} />
              <span>Sair da Sessão e Voltar</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
