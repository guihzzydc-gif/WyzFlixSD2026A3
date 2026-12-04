import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";

export interface CookieSetOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
  path?: string;
  maxAge?: number;
  expires?: Date;
}

interface RequestContextStore {
  req: Request;
  res: Response;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction) {
  storage.run({ req, res }, next);
}

export async function cookies() {
  const store = storage.getStore();
  if (!store) {
    throw new Error("cookies() must be called inside an Express request context");
  }
  const { req, res } = store;

  return {
    get(name: string): { name: string; value: string } | undefined {
      const value = req.cookies?.[name];
      return typeof value === "string" ? { name, value } : undefined;
    },
    has(name: string): boolean {
      return typeof req.cookies?.[name] === "string";
    },
    set(name: string, value: string, options: CookieSetOptions = {}) {
      res.cookie(name, value, {
        path: "/",
        ...options,
      });
    },
    delete(name: string) {
      res.clearCookie(name, { path: "/" });
    },
  };
}

export async function headers() {
  const store = storage.getStore();
  if (!store) {
    throw new Error("headers() must be called inside an Express request context");
  }
  const { req } = store;

  return {
    get(name: string): string | null {
      const val = req.headers[name.toLowerCase()];
      if (Array.isArray(val)) return val.join(", ");
      return typeof val === "string" ? val : null;
    },
  };
}

