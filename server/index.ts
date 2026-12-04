import { createExpressApp } from "./app";

async function bootBackgroundServices() {
  try {
    const { getDiscordClient } = await import("../lib/discord-stream");
    if (process.env["DISCORD_USER_TOKEN"]) {
      getDiscordClient().catch((err: any) => {
        console.warn("[Discord Selfbot Auto-Connect Warning]", err?.message || err);
      });
    }
  } catch (err: any) {
    console.warn("[Discord Selfbot Boot Warning]", err?.message || err);
  }

  try {
    const { getOfficialBotClient } = await import("../lib/discord-controller");
    if (process.env["DISCORD_BOT_TOKEN"]) {
      getOfficialBotClient().catch((err: any) => {
        console.warn("[Official Bot Auto-Connect Warning]", err?.message || err);
      });
    }
  } catch (err: any) {
    console.warn("[Official Bot Boot Warning]", err?.message || err);
  }

  try {
    const { initWatchPartyServer } = await import("../lib/party/party-server");
    initWatchPartyServer();
  } catch (err: any) {
    console.warn("[Watch Party Server Boot Warning]", err?.message || err);
  }
}

const port = Number(process.env["EXPRESS_PORT"] || process.env["PORT"] || 6060);
const host = process.env["HOST"] || "127.0.0.1";

const app = createExpressApp();

app.listen(port, host, () => {
  console.log(`[WyzFlix Express] Servidor completo rodando em http://${host}:${port}`);
  void bootBackgroundServices();
});
