import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decrypt } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { verifyProfileProof } from "@/lib/profile-security";
import { ObjectId } from "mongodb";
function getRedirectBase(request: NextRequest): string {
  const configured = process.env["NEXT_PUBLIC_APP_URL"];
  if (configured) {
    try {
      const url = new URL(configured);
      if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) {
        return url.origin;
      }
    } catch {}
  }
  return request.url;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/icon.svg" || pathname === "/opengraph-image.png" || pathname === "/favicon.ico" ||
      pathname.startsWith("/_next/") || pathname.startsWith("/static/")) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && pathname !== "/api/payments/webhook") {
      const origin = request.headers.get("origin");
      const allowed = [request.nextUrl.origin,
        ...(process.env["TRUSTED_APP_ORIGINS"] || "").split(",").map(v => v.trim()).filter(Boolean)];
      const bearerOnly = request.headers.get("authorization")?.startsWith("Bearer ") && !request.cookies.has("wyz_session") && !request.cookies.has("wyz_signup");
      let sourceOrigin = origin;
      if (!sourceOrigin && request.headers.get("referer")) {
        try { sourceOrigin = new URL(request.headers.get("referer")!).origin; }
        catch { sourceOrigin = "null"; }
      }
      const hasSessionCookie = request.cookies.has("wyz_session") || request.cookies.has("wyz_signup");
      // Cookie-authenticated mutations need positive origin evidence, including legacy browsers.
      if (!bearerOnly && ((sourceOrigin && !allowed.includes(sourceOrigin)) ||
          (!sourceOrigin && (request.headers.get("sec-fetch-site") === "cross-site" ||
            (hasSessionCookie && request.headers.get("sec-fetch-site") !== "same-origin"))))) {
        return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
      }
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && request.body && pathname !== "/api/payments/webhook") {
      const reader = request.clone().body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 3 * 1024 * 1024) {
              void reader.cancel().catch(() => {});
              return NextResponse.json({ error: "Request body too large" }, { status: 413 });
            }
            chunks.push(value);
          }
          if (size) {
            if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
              return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
            }
            const bytes = new Uint8Array(size);
            let offset = 0;
            for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
            const json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
            if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("INVALID_JSON_OBJECT");
          }
        } catch {
          return NextResponse.json({ error: "Invalid JSON object" }, { status: 400 });
        } finally { reader.releaseLock(); }
      }
    }
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  }

  const sessionCookie = request.cookies.get("wyz_session")?.value;
  const profileCookie = request.cookies.get("wyz_profile_id")?.value;

  const isAuthRoute = pathname === "/auth" || pathname === "/auth/confirm-email";
  const isProfilesRoute = pathname === "/profiles";
  const isPrefetch = request.headers.has("next-router-prefetch") || request.headers.has("next-router-segment-prefetch") ||
    request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch");
  const destination = request.headers.get("sec-fetch-dest");
  const isPageNavigation = request.method === "GET" && !isPrefetch &&
    (destination === "document" || (!destination && request.headers.get("rsc") !== "1") ||
      (request.headers.get("rsc") === "1" && request.headers.has("next-router-state-tree")));
  let session: { id: string } | null = null;
  if (sessionCookie) {
    try {
      session = await decrypt(sessionCookie);
    } catch {
      const response = isAuthRoute || pathname === "/discord-activity"
        ? NextResponse.next() : NextResponse.redirect(new URL("/auth", getRedirectBase(request)));
      for (const name of ["wyz_session", "wyz_profile_id", "wyz_profile_unlock"]) response.cookies.delete(name);
      return response;
    }
  }

  // Rotas públicas estáticas, APIs e Discord Activity
  const isDiscordActivity =
    pathname === "/discord-activity" ||
    (pathname === "/" && (request.nextUrl.searchParams.has("frame_id") ||
    request.nextUrl.searchParams.has("instance_id")));

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/static") ||
    isDiscordActivity
  ) {
    // Se a Activity do Discord iniciar pela rota raiz "/", redireciona para a tela dedicada
    if (
      pathname === "/" &&
      (request.nextUrl.searchParams.has("frame_id") ||
       request.nextUrl.searchParams.has("instance_id"))
    ) {
      return NextResponse.redirect(new URL("/discord-activity", getRedirectBase(request)));
    }
    return NextResponse.next();
  }

  // 1. Se NÃO estiver logado
  if (!sessionCookie) {
    if (!isAuthRoute) {
      const redirectUrl = pathname === "/tv" ? `${pathname}${request.nextUrl.search}` : undefined;
      const targetPath = redirectUrl ? `/auth?redirect=${encodeURIComponent(redirectUrl)}` : "/auth";
      const url = new URL(targetPath, getRedirectBase(request));
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // 2. Se ESTIVER logado
  if (isAuthRoute) {
    // Já logado acessando /auth -> redireciona para /profiles
    const url = new URL("/profiles", getRedirectBase(request));
    const response = NextResponse.redirect(url);
    if (isPageNavigation) {
      response.cookies.delete("wyz_profile_id");
      response.cookies.delete("wyz_profile_unlock");
    }
    return response;
  }

  if (isProfilesRoute) {
    const response = NextResponse.next();
    if (isPageNavigation) {
      response.cookies.delete("wyz_profile_id");
      response.cookies.delete("wyz_profile_unlock");
    }
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  // Se acessar a raiz "/" ou outras páginas de conteúdo sem perfil selecionado
  if (
    !isProfilesRoute &&
    pathname !== "/planos" &&
    pathname !== "/admin" &&
    pathname !== "/tv"
  ) {
    if (!profileCookie || !session) return NextResponse.redirect(new URL("/profiles", getRedirectBase(request)));
    try {
      const db = await getDb();
      const user = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
      const profile = user?.["profiles"]?.find((profile: any) => profile.id === profileCookie);
      if (!profile || !await verifyProfileProof(request.cookies.get("wyz_profile_unlock")?.value, session.id, profile)) {
        return NextResponse.redirect(new URL("/profiles", getRedirectBase(request)));
      }
    } catch {
      return NextResponse.json({ error: "Não foi possível validar o perfil. Tente novamente." }, { status: 503 });
    }
  }

  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
