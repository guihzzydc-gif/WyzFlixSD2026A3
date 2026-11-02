export async function register() {
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    if (process.env["NEXT_PHASE"] !== "phase-production-build") {
      try {
        const { getDiscordClient } = await import("@/lib/discord-stream");
        if (process.env["DISCORD_USER_TOKEN"]) {
          getDiscordClient().catch((err: any) => {
            console.warn("[Discord Selfbot Auto-Connect Warning]", err.message);
          });
        }
      } catch (e: any) {
        console.warn("[Discord Selfbot Boot Warning]", e?.message || e);
      }

      try {
        const { getOfficialBotClient } = await import("@/lib/discord-controller");
        if (process.env["DISCORD_BOT_TOKEN"]) {
          getOfficialBotClient().catch((err: any) => {
            console.warn("[Official Bot Auto-Connect Warning]", err.message);
          });
        }
      } catch (e: any) {
        console.warn("[Official Bot Boot Warning]", e?.message || e);
      }

      try {
        const { initWatchPartyServer } = await import("@/lib/party/party-server");
        initWatchPartyServer();
      } catch (e: any) {
        console.warn("[Watch Party Server Boot Warning]", e?.message || e);
      }
    }
  }
}
