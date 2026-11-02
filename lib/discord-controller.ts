import {
  Client as BotClient,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
} from "discord.js";
import { seekRelative, togglePause, stopStream, getStreamStatus } from "./discord-stream";
import { getHighResBannerUrl } from "./image-utils";

declare global {
  var __officialBotClient: BotClient | undefined;
  var __officialBotInitPromise: Promise<BotClient> | undefined;
  var __currentControllerMessage: any | undefined;
  var __controllerChannelId: string | undefined;
}

export function cleanMediaTitle(title: string): string {
  if (!title) return "WyzFlix Transmission";
  return title
    .replace(/\s*[\(\[](DUB|LEG|DUBLADO|LEGENDADO|4K|FHD|HD|DUAL)[\)\]]/gi, "")
    .trim();
}

export function buildControllerContainer(
  title: string,
  coverUrl?: string,
  isPaused: boolean = false,
  isDisabled: boolean = false
) {
  const cleanTitle = cleanMediaTitle(title);
  const bannerUrl = getHighResBannerUrl(coverUrl) || "https://image.tmdb.org/t/p/original/7WsyChQLEftFiDOVTGkv3hFpyyt.jpg";

  return new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`### ${cleanTitle}`),
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true),
    )
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(bannerUrl)
      ),
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true),
    )
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setEmoji({ id: "1538015220281253998", name: "retroceder10" })
          .setCustomId("0e59d400b58d4d50806b0b22f5fb84d6")
          .setDisabled(isDisabled),
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(
            isPaused
              ? { id: "1538015179856683068", name: "play" }
              : { id: "1538015112021942352", name: "pause" }
          )
          .setCustomId("3bbc3589bea94e86b458c71dd13f3cff")
          .setDisabled(isDisabled),
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setEmoji({ id: "1538015150232043540", name: "parar" })
          .setCustomId("f7f9cb483d094999bc3d37a6e77733ea")
          .setDisabled(isDisabled),
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setEmoji({ id: "1538015199171182712", name: "avancar10" })
          .setCustomId("7ba18844f2f94dd2b2b7d677d5275a83")
          .setDisabled(isDisabled),
      )
    );
}

export async function getOfficialBotClient(): Promise<BotClient> {
  const token = process.env["DISCORD_BOT_TOKEN"];
  if (!token) {
    throw new Error("DISCORD_BOT_TOKEN não foi configurado no arquivo .env.local");
  }

  if (globalThis.__officialBotClient && globalThis.__officialBotClient.isReady()) {
    return globalThis.__officialBotClient;
  }

  if (globalThis.__officialBotInitPromise) {
    return globalThis.__officialBotInitPromise;
  }

  globalThis.__officialBotInitPromise = new Promise<BotClient>((resolve, reject) => {
    try {
      const client = new BotClient({
        intents: [
          GatewayIntentBits.Guilds,
          GatewayIntentBits.GuildMessages,
          GatewayIntentBits.GuildVoiceStates,
        ],
      });

      client.once("ready", () => {
        console.log(`[Official Discord Bot] Conectado com sucesso via Gateway como ${client.user?.tag}`);
        globalThis.__officialBotClient = client;
        resolve(client);
      });

      client.on("interactionCreate", async (interaction) => {
        if (!interaction.isButton()) return;
        const customId = interaction.customId;

        try {
          if (customId === "0e59d400b58d4d50806b0b22f5fb84d6") {
            // ⏪ 1. Volta 10 segundos
            await interaction.deferUpdate().catch(() => {});
            await seekRelative(-10);
          } else if (customId === "3bbc3589bea94e86b458c71dd13f3cff") {
            // ⏯️ 2. Pausa e Despausa (reedita o container sem deletar)
            const isPaused = await togglePause();
            const status = getStreamStatus();
            const container = buildControllerContainer(status.title || "WyzFlix Transmission", status.coverUrl, isPaused);
            await interaction.update({
              components: [container],
              flags: MessageFlags.IsComponentsV2,
            }).catch(async () => {
              await interaction.deferUpdate().catch(() => {});
            });
          } else if (customId === "f7f9cb483d094999bc3d37a6e77733ea") {
            // ⏹️ 3. Parar de vez (reedita o container desativando botões sem deletar)
            const status = getStreamStatus();
            const container = buildControllerContainer(status.title || "WyzFlix Transmission", status.coverUrl, false, true);
            await interaction.update({
              components: [container],
              flags: MessageFlags.IsComponentsV2,
            }).catch(async () => {
              await interaction.deferUpdate().catch(() => {});
            });
            await stopStream();
          } else if (customId === "7ba18844f2f94dd2b2b7d677d5275a83") {
            // ⏩ 4. Avança 10 segundos
            await interaction.deferUpdate().catch(() => {});
            await seekRelative(10);
          }
        } catch (intErr) {
          console.error("[Official Bot Interaction Error]", intErr);
        }
      });

      client.on("error", (err) => {
        console.error("[Official Discord Bot Error]", err);
      });

      client.login(token).catch((err) => {
        globalThis.__officialBotInitPromise = undefined;
        reject(new Error(`Falha ao logar bot oficial: ${err.message}`));
      });
    } catch (err: any) {
      globalThis.__officialBotInitPromise = undefined;
      reject(err);
    }
  });

  return globalThis.__officialBotInitPromise;
}

export async function sendStreamController(
  channelId: string,
  title: string,
  coverUrl?: string
): Promise<any> {
  try {
    const client = await getOfficialBotClient();
    const channel: any = await client.channels.fetch(channelId).catch(() => null);

    if (!channel || !channel.isTextBased()) {
      console.warn(`[Discord Controller] Canal ${channelId} não encontrado ou não tem suporte a texto.`);
      return null;
    }

    const container = buildControllerContainer(title, coverUrl, false);

    // Se já existia um controller anterior, reedita a mensagem em vez de deletar
    if (globalThis.__currentControllerMessage) {
      try {
        const updated = await globalThis.__currentControllerMessage.edit({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
        });
        return updated;
      } catch (e) {
        globalThis.__currentControllerMessage = undefined;
      }
    }

    const message = await channel.send({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    });

    globalThis.__currentControllerMessage = message;
    globalThis.__controllerChannelId = channelId;
    return message;
  } catch (err) {
    console.error("[Discord Controller Error] Falha ao enviar painel de controle:", err);
    return null;
  }
}

export async function deleteStreamController(): Promise<void> {
  try {
    if (globalThis.__currentControllerMessage) {
      const status = getStreamStatus();
      if (status.title) {
        const container = buildControllerContainer(status.title, status.coverUrl, false, true);
        await globalThis.__currentControllerMessage.edit({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
        }).catch(() => {});
      }
      globalThis.__currentControllerMessage = undefined;
      globalThis.__controllerChannelId = undefined;
    }
  } catch (e) {}
}

// Auto-conectar o bot oficial é gerenciado via instrumentation.ts
/*
if (
  typeof window === "undefined" &&
  process.env["DISCORD_BOT_TOKEN"] &&
  process.env["NEXT_PHASE"] !== "phase-production-build"
) {
  getOfficialBotClient().catch((err) => {
    console.warn("[Official Bot Auto-Connect Warning]", err.message);
  });
}
*/
