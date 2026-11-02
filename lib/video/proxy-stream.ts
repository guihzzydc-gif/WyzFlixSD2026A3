import { sealSegmentUrl } from "@/lib/video/segment-token";
import { safeFetch, readLimitedBody } from "@/lib/safe-fetch";
import { buildStreamUrl } from "@/lib/kingplus";

function resolveUrl(baseUrl: string, relativeOrAbsolute: string): string {
  try {
    return new URL(relativeOrAbsolute, baseUrl).toString();
  } catch {
    return relativeOrAbsolute;
  }
}

/**
 * Reescreve manifests HLS (Master Playlists e Variant Playlists) para garantir que
 * todas as requisições de sub-playlists, áudios, legendas, chaves e segmentos de vídeo (.ts, .m4s)
 * sejam roteadas de forma transparente pelo proxy seguro do WyzFlix (/api/video/stream/[sessionId]),
 * sem vazar credenciais nem IPs dos provedores upstream.
 */
export function rewriteHlsPlaylist(
  playlistContent: string,
  playlistOriginUrl: string,
  sessionId: string,
  ticket?: string | null
): string {
  const ticketQuery = ticket ? `&ticket=${encodeURIComponent(ticket)}` : "";
  const lines = playlistContent.split("\n");
  const rewrittenLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]?.trim() || "";
    if (!line) {
      rewrittenLines.push("");
      continue;
    }

    // Processar tags com atributos URI (ex: EXT-X-MAP, EXT-X-KEY, EXT-X-MEDIA)
    if (line.startsWith("#")) {
      if (line.includes('URI="')) {
        line = line.replace(/URI="([^"]+)"/g, (_, uri) => {
          const resolved = resolveUrl(playlistOriginUrl, uri);
          return `URI="/api/video/stream/${sessionId}?segmentUrl=${encodeURIComponent(sealSegmentUrl(resolved, sessionId))}${ticketQuery}"`;
        });
      }
      rewrittenLines.push(line);
      continue;
    }

    // É uma URL de sub-playlist ou de segmento de vídeo
    const resolved = resolveUrl(playlistOriginUrl, line);
    const rewritten = `/api/video/stream/${sessionId}?segmentUrl=${encodeURIComponent(sealSegmentUrl(resolved, sessionId))}${ticketQuery}`;
    rewrittenLines.push(rewritten);
  }

  return rewrittenLines.join("\n");
}

/**
 * Empacota o ReadableStream upstream em um stream resiliente que gerencia com segurança
 * o cancelamento pelo cliente (seeking, pausa, fechamento de player) e o encerramento do socket upstream
 * (UND_ERR_SOCKET, SocketError: other side closed, TypeError: terminated).
 * Previne race conditions no ReadableStreamDefaultController e elimina erros de
 * [TypeError: Invalid state: Controller is already closed] e unhandledRejection no Next.js / Node.js.
 */
function createSafeStream(
  upstreamBody: ReadableStream<Uint8Array> | null,
  clientSignal?: AbortSignal
): ReadableStream<Uint8Array> {
  if (!upstreamBody) {
    return new ReadableStream({
      start(controller) {
        controller.close();
      },
    });
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let isDone = false;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      reader = upstreamBody.getReader();

      const safeClose = () => {
        if (!isDone) {
          isDone = true;
          try {
            controller.close();
          } catch {
            // Ignora se o controller já foi fechado ou cancelado
          }
        }
      };

      const pump = async () => {
        try {
          while (!isDone) {
            if (clientSignal?.aborted) {
              safeClose();
              break;
            }

            const { done, value } = await reader!.read();
            if (done) {
              safeClose();
              break;
            }

            if (value && !isDone) {
              try {
                controller.enqueue(value);
              } catch {
                // Pipe quebrado ou controller fechado pela desconexão do cliente
                isDone = true;
                break;
              }
            }
          }
        } catch {
          // Desconexões de socket ou aborts durante streaming de vídeo são esperados
          safeClose();
        } finally {
          isDone = true;
          try {
            await reader?.cancel().catch(() => {});
          } catch {}
          try {
            reader?.releaseLock();
          } catch {}
        }
      };

      // Inicia a leitura assíncrona
      pump();
    },
    cancel(reason) {
      isDone = true;
      try {
        reader?.cancel(reason).catch(() => {});
      } catch {}
    },
  });
}

/**
 * Função compartilhada de proxy de streaming com suporte completo a:
 * 1. Rewrite de manifests HLS/M3U8 para sessões seguras e contínuas;
 * 2. Range requests (HTTP 206 Partial Content) para seek rápido no ExoPlayer/AVPlay/HTML5;
 * 3. Repasse limpo de headers de mídia sem vazar credenciais upstream;
 * 4. Stream piping protegido contra desconexões prematuras de cliente e provedor.
 */
export async function proxyStream(
  request: Request,
  streamId: string | number,
  type: "vod" | "live" | "series" = "vod",
  sessionId?: string,
  customTargetUrl?: string | null
): Promise<Response> {
  const sourceUrl = buildStreamUrl(streamId, type);
  const targetUrl = customTargetUrl || sourceUrl;
  const sourceHost = new URL(sourceUrl).host;
  const customTargetHost = customTargetUrl ? (() => { try { return new URL(customTargetUrl).host; } catch { return null; } })() : null;
  const allowedHosts = [
    sourceHost,
    `*.${sourceHost.replace(/^www\./, "")}`,
    "stream.kingplustv.com",
    "kingplustv.com",
    "*.kingplustv.com",
    ...(customTargetHost ? [customTargetHost, `*.${customTargetHost.replace(/^www\./, "")}`] : []),
    ...(process.env["STREAM_PROXY_ALLOWED_HOSTS"] || "").split(",").map(v => v.trim()).filter(Boolean),
  ];

  // Repassar o header de Range para permitir avançar/voltar o vídeo
  const range = request.headers.get("range");
  const requestHeaders = new Headers({
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Referer": "https://www.tokyvideo.com/",
  });
  if (range) {
    requestHeaders.set("Range", range);
  }

  try {
    const fetchResponse = await safeFetch(targetUrl, allowedHosts, {
      headers: requestHeaders,
      signal: request.signal,
    });

    if (!fetchResponse.ok) {
      return new Response("Failed to fetch stream from provider", {
        status: fetchResponse.status,
      });
    }

    const contentType = (fetchResponse.headers.get("content-type") || "").toLowerCase();
    const isHlsManifest =
      contentType.includes("application/vnd.apple.mpegurl") ||
      contentType.includes("application/x-mpegurl") ||
      targetUrl.includes(".m3u8");

    // Se for um manifest HLS e temos o sessionId, realizar o rewrite transparente
    if (isHlsManifest && sessionId) {
      const originalText = new TextDecoder().decode(await readLimitedBody(fetchResponse, 2 * 1024 * 1024));
      // Verifica se é de fato um arquivo M3U8
      if (originalText.startsWith("#EXTM3U") || originalText.includes("#EXT-X-STREAM-INF") || originalText.includes("#EXTINF")) {
        const rewrittenText = rewriteHlsPlaylist(originalText, targetUrl, sessionId, new URL(request.url).searchParams.get("ticket"));
        return new Response(rewrittenText, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
          },
        });
      }
    }

    // Caso padrão: Streaming direto de binário/segmento (.ts, .m4s, .mp4) com repasse de Ranges
    const responseHeaders = new Headers();
    const headersToForward = [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
      "cache-control",
    ];

    for (const headerName of headersToForward) {
      const value = fetchResponse.headers.get(headerName);
      if (value) {
        responseHeaders.set(headerName, value);
      }
    }

    responseHeaders.set("Cache-Control", "private, no-store");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("Content-Security-Policy", "default-src 'none'; sandbox");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("Access-Control-Allow-Headers", "*");

    const safeBody = createSafeStream(fetchResponse.body, request.signal);

    return new Response(safeBody, {
      status: fetchResponse.status,
      headers: responseHeaders,
    });
  } catch (err: any) {
    if (
      err.name === "AbortError" ||
      err.code === "UND_ERR_SOCKET" ||
      err.code === "ECONNRESET" ||
      err.message?.includes("terminated") ||
      err.message?.includes("closed")
    ) {
      // Conexão encerrada pelo cliente ou timeout normal de streaming
      return new Response(null, { status: 499 });
    }
    console.warn("[ProxyStream Warning]:", err?.message || err);
    return new Response("Internal Proxy Error", { status: 500 });
  }
}
