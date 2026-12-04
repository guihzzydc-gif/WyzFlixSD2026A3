import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { Readable } from "node:stream";

export type WebRouteHandler = (
  request: Request,
  context: { params: Promise<any> }
) => Promise<Response> | Response;

export function adaptWebHandler(handler: WebRouteHandler) {
  return async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const protocol = req.protocol || "http";
      const host = req.get("host") || "127.0.0.1";
      const fullUrl = new URL(req.originalUrl || req.url, `${protocol}://${host}`);

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item);
        } else {
          headers.set(key, value);
        }
      }

      const method = req.method.toUpperCase();
      let body: BodyInit | undefined;
      if (!["GET", "HEAD"].includes(method)) {
        if (typeof (req as any).rawBody === "string" || Buffer.isBuffer((req as any).rawBody)) {
          body = (req as any).rawBody;
        } else if (req.body !== undefined && Object.keys(req.body || {}).length > 0) {
          body = JSON.stringify(req.body);
          if (!headers.has("content-type")) headers.set("content-type", "application/json");
        }
      }

      const webRequest = new Request(fullUrl.toString(), { method, headers, body });
      const paramsPromise = Promise.resolve({ ...(req.params || {}) });
      const webResponse = await handler(webRequest, { params: paramsPromise });

      res.status(webResponse.status);

      const getSetCookie = (webResponse.headers as any).getSetCookie;
      const setCookies: string[] = typeof getSetCookie === "function" ? getSetCookie.call(webResponse.headers) : [];
      if (setCookies.length > 0) {
        for (const cookie of setCookies) {
          res.append("Set-Cookie", cookie);
        }
      }

      webResponse.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") return;
        res.setHeader(key, value);
      });

      if (!webResponse.body) {
        return res.end();
      }

      const nodeStream = Readable.fromWeb(webResponse.body as any);
      nodeStream.on("error", () => {
        if (!res.headersSent) res.status(500);
        res.end();
      });
      return nodeStream.pipe(res);
    } catch (error) {
      console.error("[Express Route Adapter Error]", error);
      if (!res.headersSent) {
        return res.status(500).json({ success: false, error: "Erro interno do servidor" });
      }
      return res.end();
    }
  };
}
