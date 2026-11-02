import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server.js';
import { z } from 'zod';
import { EventEmitter } from 'node:events';

// All I/O dependencies are explicit fakes; no .env.local, database or external provider is used.
let moduleId = 0;
async function load(file, dependencies = {}) {
  const id = `__audit_${moduleId++}`;
  globalThis[id] = dependencies;
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\r?\n/gm, '')
    .replace(/^export \{[^}]+\} from [^;]+;\r?\n/gm, '');
  const injected = `const { ${Object.keys(dependencies).join(', ')} } = globalThis.${id};\n`;
  try {
    return await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(injected + source, { mode: 'transform' })).toString('base64'));
  } finally { delete globalThis[id]; }
}
const userId = '0123456789abcdef01234567';
const guildId = '123456789012345678';
const key = new TextEncoder().encode('isolated-security-audit-key-32-bytes-minimum');

test('CSRF rejects missing origin evidence, null origins and untrusted referers for session mutations', async () => {
  const { middleware } = await load('middleware.ts', { NextResponse });
  const call = headers => middleware(new NextRequest('http://localhost/api/auth/logout', { method: 'POST', headers }));
  for (const headers of [
    { cookie: 'wyz_session=test' },
    { cookie: 'wyz_signup=test' },
    { cookie: 'wyz_session=test', origin: 'null' },
    { cookie: 'wyz_session=test', referer: 'https://attacker.invalid/form' },
    { cookie: 'wyz_session=test', 'sec-fetch-site': 'same-site' },
    { cookie: 'wyz_session=test', authorization: 'Bearer test' },
    { 'sec-fetch-site': 'cross-site' },
  ]) assert.equal((await call(headers)).status, 403);
  for (const headers of [
    { cookie: 'wyz_session=test', origin: 'http://localhost' },
    { cookie: 'wyz_session=test', referer: 'http://localhost/settings' },
    { cookie: 'wyz_session=test', 'sec-fetch-site': 'same-origin' },
    { authorization: 'Bearer test' },
  ]) assert.equal((await call(headers)).headers.get('x-middleware-next'), '1');
});

test('Discord Activity responses never expose PINs, hashes, nested access tokens or refresh tokens', async () => {
  const { publicDiscord, publicProfile } = await load('lib/public-user.ts', { hasProfilePin: p => Boolean(p.pinHash || p.pin) });
  const profile = { id: 'profile', name: 'Name', pin: '4937', pinHash: 'private-hash',
    discord: { id: guildId, accessToken: 'other-profile-access', refreshToken: 'private-refresh' } };
  let user = { _id: new ObjectId(userId), email: 'local@example.invalid', name: 'Fixture', profiles: [profile] };
  let sessions = 0;
  const collection = { findOne: async () => user, updateOne: async () => {} };
  const route = await load('app/api/discord/activity/token/route.ts', {
    NextResponse, ObjectId, crypto, publicDiscord, publicProfile,
    ensureUserEmailIndex: async () => {}, consumeRateLimit: async () => true,
    getDb: async () => ({ collection: () => collection }),
    createSession: async () => { sessions++; return 'test-session'; },
    cookies: async () => ({ set() {} }), isUserDev: () => false,
    getSubscriptionInfo: () => ({ hasActiveSubscription: false }),
    process: { env: { DISCORD_CLIENT_SECRET: 'fake-client-secret' } },
    fetch: async url => Response.json(url.endsWith('/oauth2/token')
      ? { access_token: 'sdk-access', refresh_token: 'private-refresh', expires_in: 600 }
      : { id: guildId, username: 'Fixture' }),
  });
  const request = () => new Request('http://localhost/api/discord/activity/token', { method: 'POST', body: JSON.stringify({ code: 'fake-code' }) });
  const response = await route.POST(request());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.access_token, 'sdk-access'); // Required by the embedded SDK, only for this user.
  assert.equal(data.profile.hasPin, true);
  for (const secret of ['private-hash', '4937', 'private-refresh', 'other-profile-access']) {
    assert.equal(JSON.stringify(data).includes(secret), false);
  }
  user = { ...user, isSuspended: true };
  assert.equal((await route.POST(request())).status, 403);
  assert.equal(sessions, 1);
});

test('Current guild authorization ignores stale lists, other profiles and provider failures', async () => {
  let guilds = [];
  let failed = false;
  let calls = 0;
  const { canManageDiscordGuild } = await load('lib/discord-permissions.ts', {
    isUserDev: () => false,
    fetch: async (url, options) => {
      calls++;
      assert.equal(options.headers.Authorization, 'Bearer selected-token');
      assert.equal(options.redirect, 'error');
      if (failed) throw Error('Offline');
      return Response.json(guilds);
    },
  });
  const user = { profiles: [
    { id: 'selected', discord: { accessToken: 'selected-token', guilds: [{ id: guildId, owner: true }] } },
    { id: 'locked-other', discord: { accessToken: 'other-token' } },
  ] };
  assert.equal(await canManageDiscordGuild(user, 'selected', guildId), false);
  guilds = [{ id: guildId, permissions: '32' }];
  assert.equal(await canManageDiscordGuild(user, 'selected', guildId), true);
  guilds = [{ id: guildId, permissions: '0' }];
  assert.equal(await canManageDiscordGuild(user, 'selected', guildId), false);
  failed = true;
  assert.equal(await canManageDiscordGuild(user, 'selected', guildId), false);
  assert.equal(await canManageDiscordGuild(user, null, guildId), false);
  assert.equal(await canManageDiscordGuild(user, 'selected', '../channels'), false);
  assert.equal(calls, 4);
});

test('Discord endpoints deny unauthorized guilds before bot actions or database writes', async () => {
  for (const [file, method] of [
    ['channels', 'GET'], ['guild-config', 'POST'], ['guild-status', 'GET'], ['request-access', 'POST'],
  ]) {
    let sideEffects = 0;
    const route = await load(`app/api/discord/${file}/route.ts`, {
      NextResponse, ObjectId, getSession: async () => ({ id: userId }),
      getSelectedProfileId: async () => 'profile', consumeRateLimit: async () => true,
      canManageDiscordGuild: async () => false, isDiscordId: v => /^\d{17,20}$/.test(v),
      getDb: async () => ({ collection: () => ({ findOne: async () => ({ profiles: [] }), updateOne: async () => { sideEffects++; } }) }),
      getVoiceChannels: async () => { sideEffects++; return []; },
      fetch: async () => { sideEffects++; throw Error('Unexpected request'); },
    });
    const response = await route[method](new Request(`http://localhost/api/discord/${file}?guildId=${guildId}`, {
      method, ...(method === 'POST' ? { body: JSON.stringify({ guildId }) } : {}),
    }));
    assert.equal(response.status, 403, file);
    assert.equal(sideEffects, 0, file);
  }
});

test('Device JWTs reject absent expiration and incorrectly typed claims with valid signatures', async () => {
  const { verifyDeviceAccessToken } = await load('lib/device-tokens.ts', { crypto, jwtVerify, SignJWT, key });
  const sign = (claims, expires = true) => {
    let token = new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setIssuedAt();
    if (expires) token = token.setExpirationTime('1h');
    return token.sign(key);
  };
  const valid = { sub: userId, did: 'device', typ: 'access' };
  assert.ok(await verifyDeviceAccessToken(await sign(valid)));
  assert.equal(await verifyDeviceAccessToken(await sign(valid, false)), null);
  assert.equal(await verifyDeviceAccessToken(await sign({ ...valid, did: { $ne: null } })), null);
  assert.equal(await verifyDeviceAccessToken(await sign({ ...valid, typ: 'session' })), null);
});

test('Logout revokes both cookie and Activity bearer sessions', async () => {
  const revoked = new Map();
  const makeToken = jti => new SignJWT({ id: userId, typ: 'session', sv: 0 }).setProtectedHeader({ alg: 'HS256' })
    .setJti(jti).setIssuedAt().setExpirationTime('1h').sign(key);
  const cookieToken = await makeToken('cookie');
  const bearerToken = await makeToken('activity');
  const cleared = [];
  const auth = await load('lib/auth.ts', {
    key, jwtVerify, SignJWT, ObjectId, randomUUID: crypto.randomUUID,
    cookies: async () => ({ get: () => ({ value: cookieToken }), delete: name => cleared.push(name) }),
    getDb: async () => ({ collection: name => ({
      findOne: async query => name === 'users' ? { sessionVersion: 0 } : revoked.get(query._id),
      createIndex: async () => {}, updateOne: async (query, update) => revoked.set(query._id, update.$set),
    }) }),
  });
  assert.ok(await auth.decrypt(bearerToken));
  await auth.deleteSession(bearerToken);
  assert.equal(revoked.size, 2);
  await assert.rejects(auth.decrypt(bearerToken), /REVOKED_SESSION/);
  await assert.rejects(auth.decrypt(cookieToken), /REVOKED_SESSION/);
  assert.ok(cleared.includes('wyz_session'));
});

test('History Server Action rejects MongoDB operators before obtaining a database', async () => {
  const filters = [];
  let reads = 0;
  const actions = await load('lib/watchlist.functions.ts', {
    z, getSession: async () => ({ id: userId }), getSelectedProfileId: async () => 'profile',
    getDb: async () => { reads++; return { collection: () => ({ deleteOne: async filter => filters.push(filter) }) }; },
  });
  for (const tmdbId of [{ $ne: null }, { $gt: '' }, [], '../1', null]) {
    await assert.rejects(actions.removeFromWatchHistory({ data: { tmdbId } }));
  }
  assert.equal(reads, 0);
  await actions.removeFromWatchHistory({ data: { tmdbId: 123 } });
  assert.equal(filters[1].tmdb_id, 123);
  assert.equal(filters[1].user_id, userId);
  assert.equal(filters[1].profile_id, 'profile');
});

test('Password reset email encodes attacker-controlled HTML', async () => {
  let message;
  const email = await load('lib/email.ts', {
    nodemailer: { createTransport: () => ({ sendMail: async value => { message = value; } }) },
    process: { env: { SMTP_HOST: 'local.invalid', SMTP_USER: 'test', SMTP_PASS: 'fake' } },
  });
  await email.sendPasswordResetEmail({ to: 'test@example.invalid', code: '123456', userName: '<img src=x onerror=alert(1)>' });
  assert.equal(message.html.includes('<img src=x'), false);
  assert.ok(message.html.includes('&lt;img'));
});

test('Stream construction rejects path/query injection and arbitrary direct FFmpeg destinations', async () => {
  const { buildStreamUrl } = await load('lib/kingplus.ts', { process: { env: {
    KINGPLUS_XTREAM_URL: 'https://provider.invalid', KINGPLUS_USERNAME: 'test', KINGPLUS_PASSWORD: 'fake',
  } } });
  for (const id of ['../admin', '1?url=http://127.0.0.1', 'https://attacker.invalid', '__proto__', 'constructor']) {
    assert.throws(() => buildStreamUrl(id, 'vod'));
  }
  let started = 0;
  const route = await load('app/api/discord/stream/route.ts', {
    NextResponse, ObjectId, buildStreamUrl, getSession: async () => ({ id: userId }),
    getDb: async () => ({ collection: () => ({ findOne: async () => ({}) }) }),
    hasActiveSubscription: () => true, isUserDev: () => true,
    startStream: async () => { started++; return {}; },
  });
  const request = body => new Request('http://localhost/api/discord/stream', { method: 'POST', body: JSON.stringify(body) });
  const base = { action: 'start', guildId, channelId: guildId, streamId: 42 };
  assert.equal((await route.POST(request({ ...base, directStreamUrl: 'https://attacker.invalid/rebind' }))).status, 400);
  assert.equal(started, 0);
  assert.equal((await route.POST(request(base))).status, 200);
  assert.equal(started, 1);
});

test('OAuth redirect origin ignores forwarded headers and requires a configured public origin', async () => {
  const env = {};
  const { getAppOrigin } = await load('lib/app-origin.ts', { process: { env } });
  const request = new Request('http://localhost:6060/callback', { headers: { 'x-forwarded-host': 'attacker.invalid', 'x-forwarded-proto': 'https' } });
  assert.equal(getAppOrigin(request), 'http://localhost:6060');
  env.NODE_ENV = 'production';
  assert.throws(() => getAppOrigin(request));
  env.NEXT_PUBLIC_APP_URL = 'https://app.example.invalid';
  assert.equal(getAppOrigin(request), 'https://app.example.invalid');
});

test('Example environment contains no reusable credentials', () => {
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  for (const line of example.split(/\r?\n/)) {
    const match = /^(\w*(?:SECRET|TOKEN|PASS|PASSWORD|KEY|URI))=(.*)$/.exec(line);
    if (match) assert.equal(match[2].replaceAll('"', '').trim(), '', match[1]);
  }
});

test('Watch Party creation requires a subscription, and guest playback requires an entitled active host', async () => {
  class PlaybackEntitlementError extends Error {}
  let allowed = false;
  let created = 0;
  const create = await load('app/api/party/create/route.ts', {
    NextResponse, z, PlaybackEntitlementError,
    getApiAuth: async () => ({ userId, profileId: 'profile' }),
    getPlaybackEntitlement: async () => { if (!allowed) throw new PlaybackEntitlementError(); },
    createWatchParty: async () => { created++; return { success: true, party: { partyId: 'fixture' } }; },
  });
  const request = () => new Request('http://localhost/api/party/create', { method: 'POST',
    body: JSON.stringify({ contentId: 10, streamId: 20, title: 'Fixture' }) });
  assert.equal((await create.POST(request())).status, 403);
  assert.equal(created, 0);
  allowed = true;
  assert.equal((await create.POST(request())).status, 201);
  const hostId = '1123456789abcdef01234567';
  let host = { entitled: false };
  let party = { hostUserId: hostId, streamId: 20, contentId: 10, contentType: 'series' };
  let streamed = 0;
  const video = await load('app/api/video/[id]/route.ts', {
    ObjectId, HOST_GRACE_PERIOD_MS: 45000,
    getApiAuth: async () => ({ userId, profileId: 'profile' }),
    getDb: async () => ({ collection: name => ({ findOne: async filter => {
      if (name === 'watch_parties') {
        assert.ok(filter.lastHostHeartbeat.$gte instanceof Date);
        assert.ok(filter.expiresAt.$gt instanceof Date);
        return party;
      }
      return String(filter._id) === hostId ? host : { entitled: false };
    } }) }),
    hasActiveSubscription: user => user.entitled,
    proxyStream: async () => { streamed++; return new Response('fixture-video'); },
  });
  const play = (id = '20', type = 'series') => video.GET(new Request(`http://localhost/api/video/${id}?partyId=fixture&type=${type}`), { params: Promise.resolve({ id }) });
  assert.equal((await play()).status, 403);
  host = { entitled: true, isSuspended: true };
  assert.equal((await play()).status, 403);
  host = { entitled: true };
  assert.equal((await play('10')).status, 403);
  assert.equal((await play('20', 'vod')).status, 403);
  assert.equal((await play()).status, 200);
  party = null;
  assert.equal((await play()).status, 403);
  assert.equal(streamed, 1);
});

test('Global cache Server Actions enforce administrative authorization before deleting or warming', async () => {
  let writes = 0;
  const catalog = await load('lib/kingplus.functions.ts', {
    ObjectId, isUserDev: () => false,
    requireProfileAccess: async () => ({ userId, profileId: 'profile' }),
    getDb: async () => ({ collection: () => ({ findOne: async () => ({ role: 'user' }) }) }),
    clearCachePattern: async () => { writes++; },
  });
  await assert.rejects(catalog.clearMoviesCache(), /FORBIDDEN/);
  await assert.rejects(catalog.rebuildMoviesCache(), /FORBIDDEN/);
  assert.equal(writes, 0);
});

test('Refresh-token renewal rejects deleted and suspended accounts before generating credentials', async () => {
  let user = null;
  let issued = 0;
  const devices = await load('lib/devices.ts', {
    ObjectId, sha256: value => crypto.createHash('sha256').update(value).digest('hex'),
    getDb: async () => ({ collection: name => ({
      createIndex: async () => {},
      findOne: async () => name === 'users' ? user : { userId, deviceId: 'device', refreshTokenExpiresAt: new Date(Date.now() + 60000) },
      updateOne: async () => ({ modifiedCount: 1 }),
    }) }),
    generateOpaqueRefreshToken: () => 'fake-refresh',
    createDeviceAccessToken: async () => { issued++; return 'fake-access'; },
  });
  assert.equal(await devices.rotateRefreshToken('fake-old-refresh'), null);
  user = { isSuspended: true };
  assert.equal(await devices.rotateRefreshToken('fake-old-refresh'), null);
  assert.equal(issued, 0);
  user = {};
  assert.ok(await devices.rotateRefreshToken('fake-old-refresh'));
  assert.equal(issued, 1);
});

test('An already joined WebSocket loses authority after session revocation', async () => {
  class FakeServer extends EventEmitter { listen() {} }
  class FakeWsServer extends EventEmitter {}
  let revoked = false;
  let joined = false;
  let played = false;
  const server = await load('lib/party/party-server.ts', {
    http: { createServer: () => new FakeServer() }, WebSocketServer: FakeWsServer,
    WebSocket: { OPEN: 1 }, ObjectId,
    decrypt: async () => { if (revoked) throw Error('REVOKED_SESSION'); return { id: userId }; },
    verifyProfileProof: async () => true,
    getDb: async () => ({ collection: () => ({ findOne: async () => ({ profiles: [{ id: 'profile', name: 'Fixture' }] }) }) }),
    WatchPartyManager: { join: async () => { joined = true; }, handlePlay: async () => { played = true; }, leave() {} },
  });
  const ws = new EventEmitter();
  ws.readyState = 1;
  ws.close = code => { ws.closedCode = code; ws.readyState = 3; };
  const wss = server.initWatchPartyServer();
  try {
    wss.emit('connection', ws, { headers: {}, socket: { remoteAddress: '127.0.0.1' } });
    ws.emit('message', Buffer.from(JSON.stringify({ type: 'party:join', partyId: 'fixture', profileId: 'profile', token: 'fake-session' })));
    for (let i = 0; i < 10 && !joined; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(joined, true);
    revoked = true;
    ws.emit('message', Buffer.from(JSON.stringify({ type: 'player:play', partyId: 'fixture', currentTime: 0 })));
    for (let i = 0; i < 10 && !ws.closedCode; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(ws.closedCode, 1008);
    assert.equal(played, false);
  } finally {
    delete globalThis._watchPartyWsServer;
    delete globalThis._watchPartyHttpServer;
  }
});
