import fs from "fs";
import path from "path";

export interface PlaybackProgress {
  streamId: string;
  mediaId?: string | number | undefined;
  title?: string | undefined;
  currentTime: number; // em segundos
  duration?: number | undefined; // em segundos
  formattedTime: string;
  updatedAt: number;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const PROGRESS_FILE = path.join(DATA_DIR, "playback-progress.json");

// Garantir que a pasta .data exista
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// Ler todo o progresso do arquivo JSON
export function getAllPlaybackProgress(): Record<string, PlaybackProgress> {
  try {
    ensureDataDir();
    if (fs.existsSync(PROGRESS_FILE)) {
      const data = fs.readFileSync(PROGRESS_FILE, "utf-8");
      return JSON.parse(data) || {};
    }
  } catch (err) {
    console.error("[PlaybackProgress] Erro ao ler progresso:", err);
  }
  return {};
}

// Formatar segundos em HH:MM:SS ou MM:SS
export function formatSeconds(seconds: number): string {
  const sec = Math.floor(Math.max(0, seconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);

  if (h > 0) {
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

// Salvar a minutagem atual de uma mídia
export function savePlaybackProgress(
  streamId: string | number,
  currentTime: number,
  duration?: number,
  title?: string
): PlaybackProgress {
  const key = String(streamId);
  const progressMap = getAllPlaybackProgress();

  const formattedTime = formatSeconds(currentTime);
  const entry: PlaybackProgress = {
    streamId: key,
    title: title || progressMap[key]?.title || "Transmissão",
    currentTime: Math.floor(currentTime),
    duration: duration || progressMap[key]?.duration,
    formattedTime,
    updatedAt: Date.now(),
  };

  progressMap[key] = entry;

  try {
    ensureDataDir();
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progressMap, null, 2), "utf-8");
  } catch (err) {
    console.error("[PlaybackProgress] Erro ao salvar progresso:", err);
  }

  return entry;
}

// Obter minutagem salva para um streamId
export function getPlaybackProgress(streamId: string | number): PlaybackProgress | null {
  const key = String(streamId);
  const progressMap = getAllPlaybackProgress();
  return progressMap[key] || null;
}

// Limpar minutagem salva para um streamId
export function clearPlaybackProgress(streamId: string | number): void {
  const key = String(streamId);
  const progressMap = getAllPlaybackProgress();
  if (progressMap[key]) {
    delete progressMap[key];
    try {
      ensureDataDir();
      fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progressMap, null, 2), "utf-8");
    } catch (err) {
      console.error("[PlaybackProgress] Erro ao limpar progresso:", err);
    }
  }
}
