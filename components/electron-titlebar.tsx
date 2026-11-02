"use client";

import { useEffect } from "react";
import { toast } from "@/components/ui/sonner";

export function ElectronTitleBar() {
  useEffect(() => {
    // Check if running in Electron environment
    if (typeof window !== "undefined" && window.electronAPI?.isElectron) {
      // Auto-updater event subscriptions
      const unsubscribeStatus = window.electronAPI.onUpdateStatus?.((data) => {
        if (data.status === "available") {
          toast.info(`Nova versão ${data.version || ""} encontrada! Baixando atualização em segundo plano...`);
        }
      });

      const unsubscribeDownloaded = window.electronAPI.onUpdateDownloaded?.((info) => {
        toast.success(`🎉 Atualização v${info.version} baixada com sucesso!`, {
          duration: 20000,
          action: {
            label: "Reiniciar e Atualizar",
            onClick: () => {
              window.electronAPI?.restartAndUpdate();
            },
          },
        });
      });

      return () => {
        if (unsubscribeStatus) unsubscribeStatus();
        if (unsubscribeDownloaded) unsubscribeDownloaded();
      };
    }
    return undefined;
  }, []);

  // Return null so the web page header and layout render naturally at the very top
  return null;
}
