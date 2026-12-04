import type { NextFunction, Request, Response } from "express";

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://discord.com https://*.discord.com https://*.discordsays.com"
  );
  next();
}

export function apiSecurityMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  const pathname = req.originalUrl.split("?")[0] || req.path;
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && pathname !== "/api/payments/webhook") {
    const origin = req.headers.origin;
    const host = req.get("host");
    const requestOrigin = host ? `${req.protocol}://${host}` : "";
    const allowed = [
      requestOrigin,
      process.env["NEXT_PUBLIC_APP_URL"] || "",
      ...(process.env["TRUSTED_APP_ORIGINS"] || "").split(",").map((v) => v.trim()),
    ].filter(Boolean);

    const authHeader = req.headers.authorization;
    const bearerOnly =
      typeof authHeader === "string" &&
      authHeader.startsWith("Bearer ") &&
      !req.cookies?.["wyz_session"] &&
      !req.cookies?.["wyz_signup"];

    let sourceOrigin = typeof origin === "string" ? origin : "";
    if (!sourceOrigin && typeof req.headers.referer === "string") {
      try {
        sourceOrigin = new URL(req.headers.referer).origin;
      } catch {
        sourceOrigin = "null";
      }
    }

    const hasSessionCookie = Boolean(req.cookies?.["wyz_session"] || req.cookies?.["wyz_signup"]);
    if (
      !bearerOnly &&
      ((sourceOrigin && !allowed.includes(sourceOrigin)) ||
        (!sourceOrigin &&
          (req.headers["sec-fetch-site"] === "cross-site" ||
            (hasSessionCookie && req.headers["sec-fetch-site"] !== "same-origin"))))
    ) {
      return res.status(403).json({ error: "Forbidden origin" });
    }
  }

  return next();
}

