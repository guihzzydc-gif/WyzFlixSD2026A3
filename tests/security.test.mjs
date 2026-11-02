import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { createHash, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { transpileModule, ModuleKind, JsxEmit } from 'typescript';
import { NextRequest, NextResponse } from 'next/server.js';

const projectRoot = new URL('../', import.meta.url);

async function load(path, replace = s => s) {
  const code = stripTypeScriptTypes(replace(readFileSync(new URL(path, projectRoot), 'utf8')), { mode: 'transform' });
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const proxy = await load('./lib/safe-fetch.ts');
const segment = await load('./lib/video/segment-token.ts', s => s.replace(
  'import { jwtKey } from "@/lib/jwt-key";', 'const jwtKey = new TextEncoder().encode("test-secret-only-with-at-least-32-characters");'
));

test('Reject internal IPv4, IPv6, mapped IPv4 and metadata addresses', () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1',
    '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1']) {
    assert.equal(proxy.isPublicAddress(ip), false, ip);
  }
  assert.equal(proxy.isPublicAddress('8.8.8.8'), true);
  assert.equal(proxy.isPublicAddress('2606:4700:4700::1111'), true);
});
test('Exact host allowlist rejects credentials, deceptive hosts and alternate ports', () => {
  const allowed = ['image.tmdb.org'];
  for (const url of ['file:///etc/passwd', 'http://127.1/', 'https://image.tmdb.org.evil.test/',
    'https://user:pass@image.tmdb.org/', 'https://image.tmdb.org:8080/', 'https://image.tmdb.org@evil.test/']) {
    assert.throws(() => proxy.validateProxyUrl(url, allowed), url);
  }
  assert.equal(proxy.validateProxyUrl('https://IMAGE.TMDB.ORG/a', allowed).hostname, 'image.tmdb.org');
});
test('Wildcard allowlist permits authentic subdomains and base domain while rejecting deceptive hosts', () => {
  const allowed = ['*.kingplustv.com'];
  assert.equal(proxy.validateProxyUrl('https://stream.kingplustv.com/video.mp4', allowed).hostname, 'stream.kingplustv.com');
  assert.equal(proxy.validateProxyUrl('https://kingplustv.com/api', allowed).hostname, 'kingplustv.com');
  for (const url of ['https://evilkingplustv.com/', 'https://stream.kingplustv.com.evil.test/', 'https://stream.kingplustv.com:8080/']) {
    assert.throws(() => proxy.validateProxyUrl(url, allowed), url);
  }
});
test('Even an allowlisted loopback destination is blocked before connecting', async () => {
  await assert.rejects(proxy.safeFetch('http://127.0.0.1:9/', ['127.0.0.1:9']), /Forbidden IP/);
});
test('Streaming byte limit works without Content-Length and cancels upstream', async () => {
  let canceled = false;
  const body = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(8)); }, cancel() { canceled = true; } });
  await assert.rejects(proxy.readLimitedBody(new Response(body), 10), /Body too large/);
  assert.equal(canceled, true);
  assert.equal(new TextDecoder().decode(await proxy.readLimitedBody(new Response('ok'), 2)), 'ok');
});
test('Segment URLs are opaque, authenticated and bound to their playback session', () => {
  const url = 'https://provider.test/user/secret/video.ts';
  const token = segment.sealSegmentUrl(url, 'session-a');
  assert.equal(segment.openSegmentUrl(token, 'session-a'), url);
  assert.equal(Buffer.from(token, 'base64url').includes(Buffer.from('secret')), false);
  assert.throws(() => segment.openSegmentUrl(token, 'session-b'));
  const modified = Buffer.from(token, 'base64url'); modified[30] ^= 1;
  assert.throws(() => segment.openSegmentUrl(modified.toString('base64url'), 'session-a'));
  assert.throws(() => segment.openSegmentUrl(url, 'session-a'));
});
test('Session policy rejects playback/device tokens, suspended accounts and sessions predating a password change', async () => {
  const state = { payload: {}, user: { isSuspended: false } };
  globalThis.__securityTestAuth = state;
  const auth = await load('./lib/auth.ts', s => `
    const key = new Uint8Array(32);
    const jwtVerify = async () => ({ payload: globalThis.__securityTestAuth.payload });
    const getDb = async () => ({ collection: name => ({ findOne: async () => name === "users" ? globalThis.__securityTestAuth.user : null }) });
    class ObjectId { constructor(id) {} static isValid(id) { return /^[a-f0-9]{24}$/.test(id); } }
  ` + s.replace(/^import .*;\r?\n/gm, ''));
  const valid = { id: '0123456789abcdef01234567', typ: 'session', exp: 9999999999, iat: 100 };
  for (const typ of ['playback', 'access', undefined]) {
    state.payload = { ...valid, typ };
    await assert.rejects(auth.decrypt('stub'), /INVALID_SESSION_TOKEN/);
  }
  state.payload = valid;
  assert.equal((await auth.decrypt('stub')).id, valid.id);
  state.user = { isSuspended: true };
  await assert.rejects(auth.decrypt('stub'), /REVOKED_SESSION/);
  state.user = { passwordChangedAt: new Date(101000) };
  await assert.rejects(auth.decrypt('stub'), /REVOKED_SESSION/);
  state.user = null;
  await assert.rejects(auth.decrypt('stub'), /REVOKED_SESSION/);
  delete globalThis.__securityTestAuth;
});
test('All supplied .ts source files transpile', () => {
  let count = 0;
  function walk(path) {
    for (const entry of readdirSync(new URL(path, projectRoot), { withFileTypes: true })) {
      const child = path + '/' + entry.name;
      if (entry.isDirectory()) walk(child);
      else if (child.endsWith('.ts') && !child.endsWith('.d.ts')) {
        stripTypeScriptTypes(readFileSync(new URL(child, projectRoot), 'utf8'), { mode: 'transform' }); count++;
      }
    }
  }
  for (const dir of ['./lib', './app', './integrations', './hooks']) walk(dir);
  for (const path of ['./middleware.ts', './instrumentation.ts']) stripTypeScriptTypes(readFileSync(new URL(path, projectRoot), 'utf8'), { mode: 'transform' });
  assert.ok(count > 80);
});

test('Catalog server actions reject access before reading providers or cached data', async () => {
  const catalog = await load('./lib/kingplus.functions.ts', source =>
    'const requireProfileAccess = async () => { throw new Error("PROFILE_LOCKED"); };\n' +
    source.replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, ''));
  for (const [name, action] of Object.entries(catalog)) {
    assert.equal(typeof action, 'function', name);
    await assert.rejects(action({ data: { query: 'test', mediaType: 'movie', id: 1, seasonNumber: 1 } }), /PROFILE_LOCKED/, name);
  }
});

test('PIN protection covers content pages, settings and APIs', async t => {
  const userId = '0123456789abcdef01234567';
  const profile = { id: 'locked-profile', pinHash: await bcrypt.hash('4937', 4) };
  const otherProfile = { id: 'other-profile', pinHash: await bcrypt.hash('4937', 4) };
  const state = { selectedId: null, proof: null, session: { id: userId }, reads: 0 };
  const dependencies = {
    createHash, timingSafeEqual, bcrypt, SignJWT, jwtVerify, ObjectId,
    jwtKey: new TextEncoder().encode('profile-test-secret-with-at-least-32-characters'),
    cookies: async () => ({ get: name => ({ value: name === 'wyz_profile_id' ? state.selectedId : state.proof }) }),
    getDb: async () => ({ collection: () => ({ findOne: async () => ({ profiles: [profile, otherProfile] }) }) }),
  };
  globalThis.__profileSecurityTest = dependencies;
  const profiles = await load('./lib/profile-security.ts', source =>
    'const { createHash, timingSafeEqual, bcrypt, SignJWT, jwtVerify, ObjectId, jwtKey, cookies, getDb } = globalThis.__profileSecurityTest;\n' +
    source.replace(/^import .*;\r?\n/gm, ''));
  dependencies.getSelectedProfileId = profiles.getSelectedProfileId;
  dependencies.getSession = async () => state.session;
  dependencies.redirect = path => { throw new Error('REDIRECT:' + path); };
  dependencies.NextResponse = { json: (body, options) => Response.json(body, options) };
  dependencies.isValidPassword = () => true;
  dependencies.verifyProfileProof = profiles.verifyProfileProof;
  dependencies.decrypt = async token => {
    if (token !== 'valid-session') throw new Error('INVALID_SESSION');
    return { id: userId };
  };
  dependencies.NextResponse = NextResponse;
  const middleware = await load('./middleware.ts', source =>
    'const { NextResponse, decrypt, getDb, verifyProfileProof, ObjectId } = globalThis.__profileSecurityTest;\n' +
    source.replace(/^import .*;\r?\n/gm, ''));
  dependencies.headers = async () => new Headers();
  dependencies.verifyDeviceAccessToken = async () => { throw new Error('INVALID_TOKEN'); };
  dependencies.isDeviceActive = async () => false;
  const apiAuth = await load('./lib/api-auth.ts', source =>
    'const { verifyProfileProof, getDb, ObjectId, cookies, headers, decrypt, getSession, verifyDeviceAccessToken, isDeviceActive } = globalThis.__profileSecurityTest;\n' +
    source.replace(/^import .*;\r?\n/gm, ''));
  const pageSource = readFileSync(new URL('./app/configuracoes/page.tsx', projectRoot), 'utf8').replace(/^import .*;\r?\n/gm, '');
  const pageCode = transpileModule(
    'const { getSession, getSelectedProfileId, redirect } = globalThis.__profileSecurityTest;\n' +
    'const SettingsContent = () => null; const React = { createElement: () => "settings" };\n' + pageSource,
    { compilerOptions: { module: ModuleKind.ESNext, jsx: JsxEmit.React } }
  ).outputText;
  const page = await import('data:text/javascript;base64,' + Buffer.from(pageCode).toString('base64'));

  await t.test('No profile, forged selection or missing PIN proof redirects to profiles', async () => {
    for (const selectedId of [null, 'missing-profile', profile.id]) {
      state.selectedId = selectedId;
      state.proof = null;
      await assert.rejects(page.default(), /REDIRECT:\/profiles/);
    }
  });
  await t.test('Forged proof, another profile or another account cannot unlock settings', async () => {
    state.selectedId = profile.id;
    for (const proof of ['forged', await profiles.createProfileProof(userId, otherProfile),
      await profiles.createProfileProof('1123456789abcdef01234567', profile)]) {
      state.proof = proof;
      await assert.rejects(page.default(), /REDIRECT:\/profiles/);
    }
  });
  await t.test('Valid PIN proof allows settings and a changed PIN revokes it', async () => {
    state.selectedId = profile.id;
    state.proof = await profiles.createProfileProof(userId, profile);
    assert.equal(await page.default(), 'settings');
    profile.pinHash = await bcrypt.hash('8152', 4);
    await assert.rejects(page.default(), /REDIRECT:\/profiles/);
  });
  await t.test('A profile without PIN can open settings after selection', async () => {
    delete otherProfile.pinHash;
    state.selectedId = otherProfile.id;
    state.proof = null;
    assert.equal(await page.default(), 'settings');
  });
  await t.test('All content URLs reject missing, forged and stale profile unlocks', async () => {
    const validProof = await profiles.createProfileProof(userId, profile);
    const otherProof = await profiles.createProfileProof(userId, otherProfile);
    const paths = ['/', '/filmes', '/series', '/animes', '/buscar', '/generos', '/minha-lista', '/titulo/movie/1', '/party/test', '/configuracoes'];
    for (const path of paths) {
      for (const suffix of ['', `; wyz_profile_id=${profile.id}`, `; wyz_profile_id=${profile.id}; wyz_profile_unlock=forged`,
        `; wyz_profile_id=${profile.id}; wyz_profile_unlock=${otherProof}`]) {
        const response = await middleware.middleware(new NextRequest('http://localhost' + path, {
          headers: { cookie: 'wyz_session=valid-session' + suffix, rsc: '1', 'next-router-prefetch': '1' },
        }));
        assert.equal(response.status, 307, path);
        assert.equal(new URL(response.headers.get('location')).pathname, '/profiles', path);
      }
      const response = await middleware.middleware(new NextRequest('http://localhost' + path, {
        headers: { cookie: `wyz_session=valid-session; wyz_profile_id=${profile.id}; wyz_profile_unlock=${validProof}` },
      }));
      assert.equal(response.headers.get('x-middleware-next'), '1', path);
    }
    profile.pinHash = await bcrypt.hash('9273', 4);
    const stale = await middleware.middleware(new NextRequest('http://localhost/filmes', {
      headers: { cookie: `wyz_session=valid-session; wyz_profile_id=${profile.id}; wyz_profile_unlock=${validProof}` },
    }));
    assert.equal(new URL(stale.headers.get('location')).pathname, '/profiles');
  });
  await t.test('Returning to login or profile selection clears the previous unlock', async () => {
    for (const path of ['/auth', '/profiles']) {
      const response = await middleware.middleware(new NextRequest('http://localhost' + path, {
        headers: { cookie: `wyz_session=valid-session; wyz_profile_id=${profile.id}; wyz_profile_unlock=previous-proof` },
      }));
      const cleared = response.headers.get('set-cookie');
      assert.match(cleared, /wyz_profile_id=;/);
      assert.match(cleared, /wyz_profile_unlock=;/);
    }
  });
  await t.test('Public images and background requests cannot clear a newly selected profile', async () => {
    for (const path of ['/icon.svg', '/opengraph-image.png', '/favicon.ico']) {
      const response = await middleware.middleware(new NextRequest('http://localhost' + path));
      assert.equal(response.headers.get('x-middleware-next'), '1', path);
      assert.equal(response.headers.get('set-cookie'), null, path);
    }
    for (const path of ['/auth', '/profiles']) {
      for (const headers of [
        { 'sec-fetch-dest': 'image' },
        { 'sec-fetch-dest': 'empty', rsc: '1', 'next-router-prefetch': '1' },
        { 'sec-fetch-dest': 'empty', rsc: '1', 'next-router-state-tree': '[]', 'next-router-segment-prefetch': '/_tree' },
      ]) {
        const response = await middleware.middleware(new NextRequest('http://localhost' + path, {
          headers: { cookie: `wyz_session=valid-session; wyz_profile_id=${profile.id}; wyz_profile_unlock=previous-proof`, ...headers },
        }));
        assert.equal(response.headers.get('set-cookie'), null, path);
      }
    }
  });
  await t.test('Content API access requires a profile and a valid PIN proof', async () => {
    state.proof = null;
    for (const selectedId of [null, profile.id, 'forged']) {
      state.selectedId = selectedId;
      assert.equal(await apiAuth.getApiAuth(), null);
      await assert.rejects(apiAuth.requireProfileAccess(), /PROFILE_LOCKED/);
    }
    state.selectedId = profile.id;
    state.proof = await profiles.createProfileProof(userId, profile);
    assert.equal((await apiAuth.requireProfileAccess()).profileId, profile.id);
    state.selectedId = null;
    assert.ok(await apiAuth.getApiAuth(undefined, { allowLockedProfile: true }));
  });
  await t.test('Direct settings API calls reject missing or locked profile before reading data', async () => {
    dependencies.getDb = async () => { state.reads++; throw new Error('UNEXPECTED_DATABASE_ACCESS'); };
    const routes = [
      ['./app/api/auth/change-password/route.ts', 'POST'],
      ['./app/api/auth/discord/disconnect/route.ts', 'POST'],
      ['./app/api/discord/guilds/route.ts', 'GET'],
      ['./app/api/payments/invoices/route.ts', 'GET'],
    ];
    for (const [path, method] of routes) {
      const route = await load(path, source =>
        'const { getSession, getSelectedProfileId, NextResponse, ObjectId, getDb, bcrypt, isValidPassword } = globalThis.__profileSecurityTest;\n' +
        source.replace(/^import .*;\r?\n/gm, ''));
      for (const selectedId of [null, profile.id, 'forged']) {
        state.selectedId = selectedId;
        state.proof = null;
        const response = await route[method](new Request('http://localhost/api/test', {
          method, ...(method === 'POST' ? { body: '{}' } : {}),
        }));
        assert.equal(response.status, 403, path);
      }
    }
    assert.equal(state.reads, 0);
  });
  await t.test('Unauthenticated access redirects to login', async () => {
    state.session = null;
    await assert.rejects(page.default(), /REDIRECT:\/auth/);
  });
  delete globalThis.__profileSecurityTest;
});
