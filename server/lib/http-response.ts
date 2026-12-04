import type { CookieSetOptions } from "../middleware/request-context";

function serializeCookie(name: string, value: string, options: CookieSetOptions = {}): string {
  const parts = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || "/"}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite && typeof options.sameSite === "string") {
    const label = options.sameSite.charAt(0).toUpperCase() + options.sameSite.slice(1).toLowerCase();
    parts.push(`SameSite=${label}`);
  }
  return parts.join("; ");
}

export class AppResponse extends Response {
  readonly cookies: {
    set: (name: string, value: string, options?: CookieSetOptions) => void;
    delete: (name: string) => void;
  };

  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init);
    this.cookies = {
      set: (name: string, value: string, options: CookieSetOptions = {}) => {
        this.headers.append("Set-Cookie", serializeCookie(name, value, options));
      },
      delete: (name: string) => {
        this.headers.append("Set-Cookie", serializeCookie(name, "", { path: "/", maxAge: 0, expires: new Date(0) }));
      },
    };
  }

  static json(data: any, init?: ResponseInit): AppResponse {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json; charset=utf-8");
    }
    return new AppResponse(JSON.stringify(data), { ...init, headers });
  }

  static redirect(url: string | URL, status = 307): AppResponse {
    const headers = new Headers();
    headers.set("Location", typeof url === "string" ? url : url.toString());
    return new AppResponse(null, { status, headers });
  }
}
