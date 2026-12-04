declare module "*.css";

interface RequestInit {
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}

interface UpdateStatusData {
  status: "checking" | "available" | "up-to-date" | "error" | "dev-mode";
  version?: string;
  releaseDate?: string;
  message?: string;
  error?: string;
}

interface UpdateProgressData {
  percent: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
}

interface UpdateDownloadedData {
  version: string;
  releaseNotes?: string | Array<{ version: string; note: string | null }>;
  releaseDate?: string;
  message?: string;
}

interface ElectronAPI {
  isElectron: boolean;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  toggleFullscreen?: (flag?: boolean) => void;
  isFullscreen?: () => Promise<boolean>;
  onMaximizedChange: (callback: (isMax: boolean) => void) => () => void;
  checkForUpdates: () => void;
  restartAndUpdate: () => void;
  onUpdateStatus: (callback: (data: UpdateStatusData) => void) => () => void;
  onUpdateProgress: (
    callback: (data: UpdateProgressData) => void,
  ) => () => void;
  onUpdateDownloaded: (
    callback: (data: UpdateDownloadedData) => void,
  ) => () => void;
  // Discord RPC
  setDiscordActivity?: (activity: any) => void;
  clearDiscordActivity?: () => void;
  setDiscordRpcEnabled?: (enabled: boolean) => void;
  getDiscordRpcStatus?: () => Promise<{
    connected: boolean;
    user: any;
    enabled: boolean;
    hasActivity: boolean;
  }>;
  onDiscordRpcStatus?: (callback: (status: any) => void) => () => void;
}

interface Window {
  electronAPI?: ElectronAPI;
}
