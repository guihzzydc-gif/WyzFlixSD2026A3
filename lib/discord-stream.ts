import { createRequire } from "module";
if (typeof globalThis.require === "undefined") {
  (globalThis as any).require = createRequire(import.meta.url);
}

if (typeof (Promise as any).withResolvers === "undefined") {
  (Promise as any).withResolvers = function () {
    let resolve: any;
    let reject: any;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface MediaInfo {
  fps: number;
  width: number;
  height: number;
}

async function detectMediaInfo(url: string): Promise<MediaInfo> {
  if (url.includes("://0.0.0.0")) {
    url = url.replace("://0.0.0.0", "://127.0.0.1");
  }
  const fallback: MediaInfo = { fps: 30, width: 1280, height: 720 };
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error",
      "-rw_timeout", "5000000",
      "-timeout", "5000000",
      "-user_agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/107.0.0.0 Safari/537.36",
      "-probesize", "5242880",
      "-analyzeduration", "5000000",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height,r_frame_rate",
      "-of", "json",
      url,
    ], { timeout: 6000 });
    const parsed = JSON.parse(stdout);
    const stream = parsed?.streams?.[0];
    if (!stream) return fallback;

    let width = parseInt(stream.width, 10);
    let height = parseInt(stream.height, 10);
    if (!width || isNaN(width) || width <= 0) width = 1280;
    if (!height || isNaN(height) || height <= 0) height = 720;

    // Se for maior que 1080p (ex: 4K), limitar a 1080p para garantir estabilidade de encode na VPS
    if (width > 1920 || height > 1080) {
      const ratio = Math.min(1920 / width, 1080 / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    // Garantir dimensões pares para H.264
    width = width % 2 === 0 ? width : width - 1;
    height = height % 2 === 0 ? height : height - 1;

    let fps = 30;
    const rFrameRate = stream.r_frame_rate;
    if (rFrameRate && typeof rFrameRate === "string") {
      const parts = rFrameRate.split("/");
      if (parts.length === 2) {
        const num = Number(parts[0]);
        const den = Number(parts[1]);
        if (den > 0) fps = num / den;
      } else if (parts.length === 1) {
        fps = Number(parts[0]);
      }
    }
    if (!fps || !isFinite(fps) || fps <= 0) fps = 30;
    fps = Math.min(Math.max(Math.round(fps), 15), 30);

    return { fps, width, height };
  } catch (err) {
    console.log("[Discord Stream] FFprobe timeout ou erro, usando fallback 720p/30fps");
    return fallback;
  }
}

if (typeof (globalThis as any).File === "undefined" && typeof globalThis.Blob !== "undefined") {
  (globalThis as any).File = class File extends Blob {
    name: string;
    lastModified: number;
    constructor(fileBits: BlobPart[], fileName: string, options?: FilePropertyBag) {
      super(fileBits, options);
      this.name = fileName;
      this.lastModified = options?.lastModified || Date.now();
    }
  };
}

import { savePlaybackProgress, formatSeconds } from "./playback-progress";

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
}


export interface DiscordVoiceChannel {
  id: string;
  name: string;
}

export interface StreamState {
  isStreaming: boolean;
  guildId?: string | undefined;
  guildName?: string | undefined;
  channelId?: string | undefined;
  channelName?: string | undefined;
  title?: string | undefined;
  coverUrl?: string | undefined;
  streamUrl?: string | undefined;
  streamId?: string | number | undefined;
  currentTime?: number | undefined;
  formattedCurrentTime?: string | undefined;
  error?: string | undefined;
  mediaInfo?: MediaInfo | undefined;
}

// Singletons para manter a conexão WebSocket e o estado do player no servidor Node.js
declare global {
  var __discordClient: any | undefined;
  var __discordStreamer: any | undefined;
  var __discordState: StreamState | undefined;
  var __discordCancelController: AbortController | undefined;
  var __discordFfmpegCommand: any | undefined;
  var __discordInitPromise: Promise<any> | undefined;
  var __discordModulesPromise: Promise<any> | undefined;
}

async function getDiscordModules() {
  if (!globalThis.__discordModulesPromise) {
    globalThis.__discordModulesPromise = Promise.all([
      import("discord.js-selfbot-v13"),
      import("@dank074/discord-video-stream"),
    ]).then(([selfbot, videoStream]) => ({
      Client: selfbot.Client || (selfbot as any).default?.Client || (selfbot as any).default,
      Streamer: videoStream.Streamer || (videoStream as any).default?.Streamer,
      prepareStream: videoStream.prepareStream,
      playStream: videoStream.playStream,
    }));
  }
  return globalThis.__discordModulesPromise;
}

function getGlobalState(): StreamState {
  if (!globalThis.__discordState) {
    globalThis.__discordState = { isStreaming: false };
  }
  return globalThis.__discordState;
}

/**
 * Obtém ou inicializa a instância do Client do Discord Self-bot via WebSocket.
 */
export async function getDiscordClient(): Promise<any> {
  const token = process.env["DISCORD_USER_TOKEN"];

  if (!token) {
    throw new Error("DISCORD_USER_TOKEN não foi configurado no arquivo .env.local");
  }

  if (globalThis.__discordClient && globalThis.__discordClient.isReady()) {
    return globalThis.__discordClient;
  }

  if (globalThis.__discordInitPromise) {
    return globalThis.__discordInitPromise;
  }

  globalThis.__discordInitPromise = (async () => {
    const { Client, Streamer } = await getDiscordModules();

    return new Promise<any>((resolve, reject) => {
      try {
        const client = new Client();

        client.once("ready", () => {
          console.log(`[Discord Selfbot] Logado com sucesso via WebSocket como ${client.user?.tag}`);
          globalThis.__discordClient = client;
          globalThis.__discordStreamer = new Streamer(client);
          resolve(client);
        });

        client.on("error", (err: any) => {
          console.error("[Discord Selfbot Error]", err);
        });

        client.login(token).catch((err: any) => {
          globalThis.__discordInitPromise = undefined;
          reject(new Error(`Falha ao logar no Discord: ${err.message}`));
        });
      } catch (err: any) {
        globalThis.__discordInitPromise = undefined;
        reject(err);
      }
    });
  })();

  return globalThis.__discordInitPromise;
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  role?: string;
  owner?: boolean;
}

/**
 * Puxa todos os servidores (Guilds) da conta via WebSocket
 */
export async function getGuilds(): Promise<DiscordGuild[]> {
  const client = await getDiscordClient();
  const guilds = client.guilds.cache.map((guild: any) => {
    const isOwner = guild.ownerId === client.user?.id;
    const member = guild.members?.cache?.get(client.user?.id);
    const isAdmin = isOwner || member?.permissions?.has?.("ADMINISTRATOR") || false;
    const role = isOwner ? "OWNER" : isAdmin ? "ADMIN" : "MEMBRO";
    return {
      id: guild.id,
      name: guild.name,
      icon: typeof guild.iconURL === "function" ? guild.iconURL({ dynamic: true, size: 128 }) : null,
      owner: isOwner,
      role,
    };
  });

  return guilds.sort((a: any, b: any) => a.name.localeCompare(b.name));
}

/**
 * Puxa os canais de voz de um servidor específico
 */
export async function getVoiceChannels(guildId: string): Promise<DiscordVoiceChannel[]> {
  const client = await getDiscordClient();
  const guild = client.guilds.cache.get(guildId);

  if (!guild) {
    throw new Error(`Servidor ${guildId} não foi encontrado ou a conta não tem acesso.`);
  }

  // Filtrar apenas canais de voz
  const channels = guild.channels.cache
    .filter((channel: any) => (typeof channel.isVoice === "function" && channel.isVoice()) || channel.type === "GUILD_VOICE" || channel.type === "GUILD_STAGE_VOICE")
    .map((channel: any) => ({
      id: channel.id,
      name: channel.name,
    }));

  return channels.sort((a: any, b: any) => a.name.localeCompare(b.name));
}

/**
 * Inicia a transmissão do vídeo/áudio no canal de voz selecionado
 */
export async function startStream(params: {
  guildId: string;
  channelId: string;
  streamUrl: string;
  title: string;
  coverUrl?: string | undefined;
  streamId?: string | number | undefined;
  startTime?: number | undefined;
}): Promise<StreamState> {
  const { guildId, channelId, streamUrl, title, coverUrl, streamId, startTime } = params;
  const client = await getDiscordClient();
  const { Streamer, prepareStream, playStream } = await getDiscordModules();

  if (!globalThis.__discordStreamer) {
    globalThis.__discordStreamer = new Streamer(client);
  }

  const streamer = globalThis.__discordStreamer;

  // Se já estiver transmitindo, para a transmissão atual antes de iniciar a nova
  await stopStream();
  await new Promise((r) => setTimeout(r, 400));

  let guild = client.guilds.cache.get(guildId);
  if (!guild) {
    guild = await client.guilds.fetch(guildId).catch(() => null);
  }
  let channel = guild?.channels?.cache?.get(channelId);
  if (!channel && guild) {
    channel = await guild.channels.fetch(channelId).catch(() => null);
  }
  if (!channel) {
    channel = await client.channels.fetch(channelId).catch(() => null);
  }

  if (!channel) {
    throw new Error(`Canal de voz ${channelId} não encontrado.`);
  }

  try {
    // Ingressar no canal de voz
    await streamer.joinVoiceChannel(channel as any);
    await new Promise((r) => setTimeout(r, 300));

    const cancelController = new AbortController();
    globalThis.__discordCancelController = cancelController;

    // Se a URL contiver 0.0.0.0 (endereço de escuta do Next), substituir por 127.0.0.1 para que o FFmpeg possa conectar localmente
    let internalStreamUrl = streamUrl;
    if (internalStreamUrl.includes("://0.0.0.0")) {
      internalStreamUrl = internalStreamUrl.replace("://0.0.0.0", "://127.0.0.1");
    }

    // Mascarar dados sensíveis na URL para log limpo
    const safeUrl = internalStreamUrl.replace(/(\/(vod|series|live)\/[^\/]+\/)[^\/]+/, "$1***");
    console.log(`[Discord Stream] URL do Stream: ${safeUrl}`);

    const mediaInfo = await detectMediaInfo(internalStreamUrl);
    console.log(`[Discord Stream] Mídia detectada: ${mediaInfo.width}x${mediaInfo.height} @ ${mediaInfo.fps} FPS`);

    const state = getGlobalState();
    state.mediaInfo = mediaInfo;

    const customInputOptions: string[] = [
      "-reconnect", "1",
      "-reconnect_at_eof", "1",
      "-reconnect_streamed", "1",
      "-reconnect_delay_max", "5",
      "-rw_timeout", "15000000",
      "-probesize", "10000000",
      "-analyzeduration", "10000000",
    ];
    if (typeof startTime === "number" && startTime > 0) {
      customInputOptions.push("-ss", String(startTime));
      console.log(`[Discord Stream] Retomando stream a partir de ${formatSeconds(startTime)} (segundo ${startTime})`);
    }

    const keyframeInterval = Math.max(15, Math.floor(mediaInfo.fps / 2));
    const customFfmpegFlags = [
      "-preset", "ultrafast",
      "-tune", "zerolatency",
      "-threads", "4",
      "-g", String(keyframeInterval),
      "-keyint_min", String(keyframeInterval),
      "-sc_threshold", "0",
      "-force_key_frames", `expr:gte(t,n_forced*${(keyframeInterval / mediaInfo.fps).toFixed(2)})`,
      "-x264-params", `repeat-headers=1:keyint=${keyframeInterval}:min-keyint=${keyframeInterval}:scenecut=0:bframes=0:b-adapt=0`,
      "-bf", "0",
      "-pix_fmt", "yuv420p",
      "-bsf:v", "dump_extra",
      "-max_muxing_queue_size", "2048",
      "-fps_mode", "cfr"
    ];

    const isHighRes = mediaInfo.width > 1280 || mediaInfo.height > 720;

    const { command, output, promise } = prepareStream(
      internalStreamUrl,
      {
        width: mediaInfo.width,
        height: mediaInfo.height,
        frameRate: mediaInfo.fps,
        bitrateVideo: isHighRes ? 2500 : 2000,
        bitrateVideoMax: isHighRes ? 3500 : 2500,
        includeAudio: true,
        minimizeLatency: true,
        customInputOptions,
        customFfmpegFlags,
      },
      cancelController.signal
    );
    globalThis.__discordFfmpegCommand = command;

    let lastSaveTime = 0;
    command.on("stderr", (line: string) => {
      console.log(`[FFmpeg Log] ${line}`);

      const match = line.match(/time=(\d{2}):(\d{2}):(\d{2}\.\d+)/);
      if (match && match[1] && match[2] && match[3]) {
        const h = parseInt(match[1], 10);
        const m = parseInt(match[2], 10);
        const s = parseFloat(match[3]);
        const streamTimeSec = h * 3600 + m * 60 + s;
        const currentSecs = Math.floor((startTime || 0) + streamTimeSec);

        const st = getGlobalState();
        st.currentTime = currentSecs;
        st.formattedCurrentTime = formatSeconds(currentSecs);

        if (streamId && Date.now() - lastSaveTime > 3000) {
          lastSaveTime = Date.now();
          savePlaybackProgress(streamId, currentSecs, undefined, title);
        }
      }
    });

    command.on("error", (err: any) => {
      console.error("[FFmpeg ERROR]", err);
    });

    command.on("exit", (code: number, signal: string) => {
      console.log(`[FFmpeg EXIT] code=${code} signal=${signal}`);
    });

    promise.catch((err: any) => {
      if (cancelController.signal.aborted) return;
      console.error("[FFmpeg Process Error]", err);
    });

    // 4. Iniciar o Go Live com rajada inicial de pacotes (readrateInitialBurst: 3)
    console.log(`[Discord Stream] Iniciando Go Live para ${title}...`);
    playStream(
      output,
      streamer,
      {
        type: "go-live",
        width: mediaInfo.width,
        height: mediaInfo.height,
        frameRate: mediaInfo.fps,
        readrateInitialBurst: 3,
      },
      cancelController.signal
    )
      .then(() => {
        if (cancelController.signal.aborted) return;
        console.log(`[Discord Stream] Transmissão concluída: ${title}`);
        stopStream();
      })
      .catch((err: any) => {
        if (cancelController.signal.aborted) return;
        console.error("[Discord Stream Play Error]", err);
        const st = getGlobalState();
        st.error = err.message || "Erro na transmissão";
      });

    state.isStreaming = true;
    state.guildId = guildId;
    state.guildName = guild?.name || guildId;
    state.channelId = channelId;
    state.channelName = channel?.name || channelId;
    state.title = title;
    state.coverUrl = coverUrl;
    state.streamUrl = streamUrl;
    state.streamId = streamId;
    state.currentTime = startTime || 0;
    state.formattedCurrentTime = formatSeconds(startTime || 0);
    state.error = undefined;

    // Enviar painel de controle interativo no chat do canal de voz via bot oficial
    import("./discord-controller").then(({ sendStreamController }) => {
      sendStreamController(channelId, title, coverUrl).catch((e) => {
        console.warn("[Discord Stream] Aviso ao enviar controller:", e.message);
      });
    }).catch(() => {});

    return state;

  } catch (err: any) {
    console.error("[Discord Stream Start Failed]", err);
    await stopStream();
    throw new Error(`Erro ao ingressar no canal de voz ou iniciar transmissão: ${err.message}`);
  }
}

/**
 * Interrompe a transmissão ativa e sai do canal de voz
 */
export async function stopStream(): Promise<StreamState> {
  const state = getGlobalState();

  if (state.streamId && typeof state.currentTime === "number" && state.currentTime > 5) {
    try {
      savePlaybackProgress(state.streamId, state.currentTime, undefined, state.title);
      console.log(`[Discord Stream] Progresso salvo ao encerrar: ${state.formattedCurrentTime}`);
    } catch (e) {}
  }

  // Deletar o container do chat do canal de voz
  try {
    const { deleteStreamController } = await import("./discord-controller");
    await deleteStreamController();
  } catch (e) {}

  try {
    if (globalThis.__discordCancelController) {
      try {
        globalThis.__discordCancelController.abort();
      } catch (e) {}
      globalThis.__discordCancelController = undefined;
    }

    if (globalThis.__discordFfmpegCommand) {
      try {
        globalThis.__discordFfmpegCommand.kill("SIGKILL");
      } catch (e) {}
      globalThis.__discordFfmpegCommand = undefined;
    }

    if (globalThis.__discordStreamer) {
      try {
        globalThis.__discordStreamer.stopStream();
        globalThis.__discordStreamer.leaveVoice();
      } catch (e) {}
    }
  } catch (err) {
    console.error("[Discord Stream Stop Error]", err);
  }

  state.isStreaming = false;
  state.guildId = undefined;
  state.guildName = undefined;
  state.channelId = undefined;
  state.channelName = undefined;
  state.title = undefined;
  state.coverUrl = undefined;
  state.streamUrl = undefined;
  state.streamId = undefined;
  state.currentTime = undefined;
  state.formattedCurrentTime = undefined;
  state.error = undefined;
  state.mediaInfo = undefined;

  return state;
}

/**
 * Avança ou retrocede N segundos na transmissão sem sair da call
 */
export async function seekRelative(offsetSeconds: number): Promise<void> {
  const state = getGlobalState();
  if (!state.isStreaming || !state.streamUrl) return;

  const streamer = globalThis.__discordStreamer;
  if (!streamer) return;

  const current = state.currentTime || 0;
  const newTime = Math.max(0, current + offsetSeconds);
  console.log(`[Discord Stream] Seek de ${offsetSeconds}s: ${current}s -> ${newTime}s`);

  // 1. Cancelar o processo do FFmpeg e a stream anterior (mantendo a janela do Discord aberta/congelada no frame atual)
  if (globalThis.__discordCancelController) {
    try {
      globalThis.__discordCancelController.abort();
    } catch (e) {}
  }
  if (globalThis.__discordFfmpegCommand) {
    try {
      globalThis.__discordFfmpegCommand.kill("SIGKILL");
    } catch (e) {}
  }

  const { prepareStream, playStream } = await getDiscordModules();
  const cancelController = new AbortController();
  globalThis.__discordCancelController = cancelController;

  let internalStreamUrl = state.streamUrl;
  if (internalStreamUrl.includes("://0.0.0.0")) {
    internalStreamUrl = internalStreamUrl.replace("://0.0.0.0", "://127.0.0.1");
  }

  // Reutilizar mediaInfo salvo para evitar delay/timeout de ffprobe
  const mediaInfo = state.mediaInfo || (await detectMediaInfo(internalStreamUrl));
  state.mediaInfo = mediaInfo;

  const isHighRes = mediaInfo.width > 1280 || mediaInfo.height > 720;
  const customInputOptions = [
    "-reconnect", "1",
    "-reconnect_at_eof", "1",
    "-reconnect_streamed", "1",
    "-reconnect_delay_max", "5",
    "-rw_timeout", "15000000",
    "-probesize", "10000000",
    "-analyzeduration", "10000000",
    "-ss", String(newTime),
  ];

  const keyframeInterval = Math.max(15, Math.floor(mediaInfo.fps / 2));
  const customFfmpegFlags = [
    "-preset", "ultrafast",
    "-tune", "zerolatency",
    "-threads", "4",
    "-g", String(keyframeInterval),
    "-keyint_min", String(keyframeInterval),
    "-sc_threshold", "0",
    "-force_key_frames", `expr:gte(t,n_forced*${(keyframeInterval / mediaInfo.fps).toFixed(2)})`,
    "-x264-params", `repeat-headers=1:keyint=${keyframeInterval}:min-keyint=${keyframeInterval}:scenecut=0:bframes=0:b-adapt=0`,
    "-bf", "0",
    "-pix_fmt", "yuv420p",
    "-bsf:v", "dump_extra",
    "-max_muxing_queue_size", "2048",
    "-fps_mode", "cfr"
  ];

  // 3. Avançar o FFmpeg para a nova posição usando busca rápida no demuxer
  const { command, output, promise } = prepareStream(
    internalStreamUrl,
    {
      width: mediaInfo.width,
      height: mediaInfo.height,
      frameRate: mediaInfo.fps,
      bitrateVideo: isHighRes ? 2500 : 2000,
      bitrateVideoMax: isHighRes ? 3500 : 2500,
      includeAudio: true,
      minimizeLatency: true,
      customInputOptions,
      customFfmpegFlags,
    },
    cancelController.signal
  );
  globalThis.__discordFfmpegCommand = command;

  let lastSaveTime = 0;
  command.on("stderr", (line: string) => {
    console.log(`[FFmpeg Log] ${line}`);
    const match = line.match(/time=(\d{2}):(\d{2}):(\d{2}\.\d+)/);
    if (match && match[1] && match[2] && match[3]) {
      const h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const s = parseFloat(match[3]);
      const streamTimeSec = h * 3600 + m * 60 + s;
      const currentSecs = Math.floor(newTime + streamTimeSec);

      state.currentTime = currentSecs;
      state.formattedCurrentTime = formatSeconds(currentSecs);

      if (state.streamId && Date.now() - lastSaveTime > 3000) {
        lastSaveTime = Date.now();
        savePlaybackProgress(state.streamId, currentSecs, undefined, state.title);
      }
    }
  });

  command.on("error", (err: any) => {
    console.error("[FFmpeg ERROR]", err);
  });

  promise.catch((err: any) => {
    if (cancelController.signal.aborted) return;
    console.error("[FFmpeg Process Error]", err);
  });

  // 4. Abrir a tela novamente (Go Live) com rajada inicial de pacotes (readrateInitialBurst: 3)
  playStream(
    output,
    streamer,
    {
      type: "go-live",
      width: mediaInfo.width,
      height: mediaInfo.height,
      frameRate: mediaInfo.fps,
      readrateInitialBurst: 3,
    },
    cancelController.signal
  )
    .then(() => {
      if (cancelController.signal.aborted) return;
      console.log(`[Discord Stream] Transmissão concluída: ${state.title}`);
      stopStream();
    })
    .catch((err: any) => {
      if (cancelController.signal.aborted) return;
      console.error("[Discord Stream Seek Error]", err);
    });

  state.currentTime = newTime;
  state.formattedCurrentTime = formatSeconds(newTime);
}

/**
 * Pausa ou despausa a transmissão ativa
 */
export async function togglePause(): Promise<boolean> {
  const state = getGlobalState();
  if (!state.isStreaming || !state.streamUrl) return false;

  const streamer = globalThis.__discordStreamer;
  if (!streamer) return false;

  const isCurrentlyPaused = (globalThis as any).__isStreamPaused === true;

  if (!isCurrentlyPaused) {
    (globalThis as any).__isStreamPaused = true;
    if (globalThis.__discordCancelController) {
      try {
        globalThis.__discordCancelController.abort();
      } catch (e) {}
    }
    if (globalThis.__discordFfmpegCommand) {
      try {
        globalThis.__discordFfmpegCommand.kill("SIGKILL");
      } catch (e) {}
    }
    if (streamer.stopStream) {
      try {
        streamer.stopStream();
      } catch (e) {}
    }
    console.log(`[Discord Stream] Transmissão pausada em ${state.formattedCurrentTime}`);
    return true;
  } else {
    (globalThis as any).__isStreamPaused = false;
    await seekRelative(0);
    console.log(`[Discord Stream] Transmissão despausada em ${state.formattedCurrentTime}`);
    return false;
  }
}

/**
 * Retorna o status atual da transmissão
 */
export function getStreamStatus(): StreamState {
  return getGlobalState();
}

// Auto-conectar ao WebSocket do Discord é gerenciado via instrumentation.ts
/*
if (
  typeof window === "undefined" &&
  process.env["NEXT_PHASE"] !== "phase-production-build"
) {
  if (process.env["DISCORD_USER_TOKEN"]) {
    getDiscordClient().catch((err) => {
      console.warn("[Discord Selfbot Auto-Connect Warning]", err.message);
    });
  }

  if (process.env["DISCORD_BOT_TOKEN"]) {
    import("./discord-controller").then(({ getOfficialBotClient }) => {
      getOfficialBotClient().catch((err) => {
        console.warn("[Official Bot Auto-Connect Warning]", err.message);
      });
    }).catch(() => {});
  }
}
*/
