import assert from "node:assert/strict";
import test from "node:test";
import { createExpressApp } from "../server/app";

let server;
let baseUrl;

test.before(async () => {
  const app = createExpressApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("GET /api/health returns Express status", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.framework, "express");
});

test("GET /api/plans returns available plans", async () => {
  const res = await fetch(`${baseUrl}/api/plans`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.ok(Array.isArray(body.data) && body.data.length === 3);
});

test("Protected routes reject unauthenticated requests with 401", async () => {
  for (const path of ["/api/auth/me", "/api/profiles", "/api/progress", "/api/devices", "/api/admin/users"]) {
    const res = await fetch(`${baseUrl}${path}`);
    assert.equal(res.status, 401, `Expected 401 on ${path}`);
  }
});

test("POST /api/auth/signup validates input with 400", async () => {
  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "invalid", password: "123" }),
  });
  assert.equal(res.status, 400);
});

test("GET /api/auth/discord/login redirects to Discord OAuth2 with CSRF state cookie", async () => {
  const res = await fetch(`${baseUrl}/api/auth/discord/login`, { redirect: "manual" });
  assert.equal(res.status, 302);
  const location = res.headers.get("location") || "";
  assert.ok(location.startsWith("https://discord.com/oauth2/authorize"));
  const setCookie = res.headers.get("set-cookie") || "";
  assert.ok(setCookie.includes("discord_oauth_state="));
});
