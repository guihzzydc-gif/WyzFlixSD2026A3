import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { safeFetch, readLimitedBody } from "@/lib/safe-fetch";
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("url");
  if (!raw || raw.length > 4096) return new NextResponse("Invalid URL", { status: 400 });
  const hosts = ["image.tmdb.org", "m.media-amazon.com", "ia.media-imdb.com",
    ...(process.env["IMAGE_PROXY_ALLOWED_HOSTS"] || "").split(",").map(v => v.trim()).filter(Boolean)];
  try {
    const response = await safeFetch(raw.startsWith("//") ? "https:" + raw : raw, hosts, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      headers: { Accept: "image/jpeg,image/png,image/webp,image/gif,image/avif" },
    });
    const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
    if (!response.ok || !["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"].includes(mime)) {
      await response.body?.cancel(); return new NextResponse("Invalid image", { status: 400 });
    }
    const bytes = await readLimitedBody(response, 10 * 1024 * 1024);
    return new NextResponse(bytes as BodyInit, { headers: {
      "Content-Type": mime, "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "public, max-age=86400",
    } });
  } catch { return new NextResponse("Image unavailable or destination forbidden", { status: 400 }); }
}
