import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a !== 0 && a !== 10 && a !== 127 && a !== 169 &&
      !(a === 172 && b! >= 16 && b! <= 31) && !(a === 192 && (b === 168 || b === 0)) &&
      !(a === 100 && b! >= 64 && b! <= 127) && !(a === 198 && (b === 18 || b === 19)) && a! < 224;
  }
  return isIP(address) === 6 && /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:(db8|0):/i.test(address);
}
export function validateProxyUrl(raw: string, allowedHosts: string[]): URL {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Forbidden destination");
  }
  const targetHost = url.host.toLowerCase();
  const isAllowed = allowedHosts.some(host => {
    const norm = host.toLowerCase().trim();
    if (!norm) return false;
    if (norm.startsWith("*.")) {
      const suffix = norm.slice(1);
      const root = norm.slice(2);
      return targetHost === root || targetHost.endsWith(suffix);
    }
    return targetHost === norm;
  });
  if (!isAllowed) throw new Error("Forbidden destination");
  return url;
}
export async function safeFetch(raw: string, allowedHosts: string[], options: {
  headers?: HeadersInit; signal?: AbortSignal;
} = {}, redirects = 3): Promise<Response> {
  const url = validateProxyUrl(raw, allowedHosts);
  const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!addresses.length || addresses.some(item => !isPublicAddress(item.address))) throw new Error("Forbidden IP");
  const address = addresses[0]!;
  const response = await new Promise<Response>((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(url, {
      method: "GET", agent: false, family: address.family, headers: Object.fromEntries(new Headers(options.headers).entries()),
      signal: options.signal,
      lookup: ((_host: string, _options: unknown, callback: Function) => {
        callback(null, address.address, address.family);
      }) as any,
    }, upstream => {
      const headers = new Headers();
      for (const [key, value] of Object.entries(upstream.headers)) {
        if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      const status = upstream.statusCode || 502;
      const body = [204, 205, 304].includes(status) ? null : Readable.toWeb(upstream);
      resolve(new Response(body as ReadableStream<Uint8Array> | null, { status, headers }));
    });
    req.setTimeout(15000, () => req.destroy(new Error("Upstream timeout")));
    req.on("error", reject); req.end();
  });
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    const location = response.headers.get("location");
    if (!location || redirects === 0) throw new Error("Invalid redirect");
    return safeFetch(new URL(location, url).href, allowedHosts, options, redirects - 1);
  }
  return response;
}
export async function readLimitedBody(response: Response, maxBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Body too large");
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
