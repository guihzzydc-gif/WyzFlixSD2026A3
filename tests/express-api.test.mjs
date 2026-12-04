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
  const mongo = globalThis._mongoClientInstance;
  if (mongo && typeof mongo.close === "function") {
    await mongo.close().catch(() => {});
  }
});

test("GET /api/health returns Express status and 71 migrated routes", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.framework, "express");
  assert.equal(body.routesMigrated, 71);
});

test("GET /api/plans returns available plans", async () => {
  const res = await fetch(`${baseUrl}/api/plans`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.ok(Array.isArray(body.data) && body.data.length === 3);
});

test("GET /api/auth/me returns unauthenticated state cleanly with 200", async () => {
  const res = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.user ?? null, null);
});

test("Protected routes across all domains reject unauthenticated requests with 401", async () => {
  const protectedPaths = [
    "/api/profiles",
    "/api/progress",
    "/api/devices",
    "/api/catalog",
    "/api/kingplus/vod",
    "/api/party/active",
    "/api/payments/invoices",
    "/api/tv/home",
    "/api/user/appearance",
    "/api/video/123",
  ];
  for (const path of protectedPaths) {
    const res = await fetch(`${baseUrl}${path}`);
    assert.equal(res.status, 401, `Expected 401 on ${path}, got ${res.status}`);
  }
  const ticketRes = await fetch(`${baseUrl}/api/video/ticket`);
  assert.equal(ticketRes.status, 400);
});

test("POST /api/auth/signup validates input with 400", async () => {
  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": `198.51.100.${(Date.now() % 250) + 1}`,
    },
    body: JSON.stringify({ email: "invalid", password: "123" }),
  });
  assert.equal(res.status, 400);
});

test("GET /api/auth/discord/login redirects unauthenticated user to /auth", async () => {
  const res = await fetch(`${baseUrl}/api/auth/discord/login`, { redirect: "manual" });
  assert.ok([302, 307].includes(res.status));
  const location = res.headers.get("location") || "";
  assert.ok(location.includes("/auth"));
});

test("API security middleware blocks cross-origin mutations with 403 and returns 404 for unknown API routes", async () => {
  const csrfRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
    body: JSON.stringify({ email: "a@b.com", password: "password123" }),
  });
  assert.equal(csrfRes.status, 403);

  const notFoundRes = await fetch(`${baseUrl}/api/non-existent-route`);
  assert.equal(notFoundRes.status, 404);
});

test("Express serves built SPA frontend on /", async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const contentType = res.headers.get("content-type") || "";
  assert.ok(contentType.includes("text/html"));
});
