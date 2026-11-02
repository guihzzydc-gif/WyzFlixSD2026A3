import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { randomUUID, createHmac, createHash } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { applyApprovedPayment } from '../lib/payments.ts';
import { hashProfilePin, checkProfilePin, createProfileProof, verifyProfileProof, migrateProfilePin } from '../lib/profile-security.ts';
import { getClientPromise } from '../lib/db.ts';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const mongoUri = process.env.MONGODB_URI;
assert.match(mongoUri, /^mongodb:\/\/127\.0\.0\.1:27028\/wyzflix_security_test(?:\?|$)/);
const client = await MongoClient.connect(mongoUri);
const db = client.db();
const key = new TextEncoder().encode(process.env.JWT_SECRET);
const marker = randomUUID();
const fixtureIp = `198.18.${Math.floor(Date.now()/1000)%256}.${Date.now()%254+1}`;
const password = 'Local-Test-Only!-' + marker;
const userId = new ObjectId();
const profileId = randomUUID();
const email = `security-${marker}@example.invalid`;
await db.collection('users').insertOne({ _id: userId, email, name: 'Local security fixture', password: await bcrypt.hash(password, 10), role: 'user', profiles: [{ id: profileId, name: 'Default' }], testMarker: marker });
after(async () => {
  await db.collection('users').deleteMany({ $or: [{ testMarker: marker }, { email: { $regex: marker } }] });
  for (const collection of ['devices', 'invoices', 'payments', 'password_resets', 'signup_verifications', 'watch_parties', 'watch_progress']) {
    await db.collection(collection).deleteMany({ $or: [{ testMarker: marker }, { userId: String(userId) }, { userId }, { email }] });
  }
  await client.close();
  const appClient = await getClientPromise();
  await appClient.close();
});
async function req(route, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(base + route, { method, redirect: 'manual', signal: AbortSignal.timeout(60000),
    headers: { origin: base, 'x-forwarded-for': fixtureIp, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json; try { json = JSON.parse(text); } catch {}
  return { status: response.status, headers: response.headers, json, text };
}
function cookiesFrom(response) {
  return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
}
let sessionCookie;

test('HTTP authentication, PIN isolation and authorization', { timeout: 240000 }, async t => {
  await t.test('Auth page renders with security headers and protected root redirects', async () => {
    const page = await req('/auth'); assert.equal(page.status, 200);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('x-powered-by'), null);
    assert.equal((await req('/')).status, 307);
  });
  await t.test('NoSQL operators and cross-site login are rejected', async () => {
    assert.equal((await req('/api/auth/login', { method: 'POST', body: { email: { $ne: null }, password: 'anything' } })).status, 400);
    assert.equal((await req('/api/auth/login', { method: 'POST', headers: { origin: 'https://attacker.invalid' }, body: { email, password } })).status, 403);
  });
  await t.test('Malformed, primitive and oversized JSON produce client errors instead of 500', async () => {
    for (const body of ['{', 'null', '[]', '42', '"text"']) {
      const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      assert.equal(response.status, 400, body);
    }
    const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ extra: 'x'.repeat(3 * 1024 * 1024 + 1) }) });
    assert.equal(response.status, 413);
    const forged = await req('/auth', { cookie: 'wyz_session=forged' });
    assert.equal(forged.status, 200);
    assert.match(forged.headers.get('set-cookie'), /wyz_session=;/);
    assert.equal((await req('/configuracoes?frame_id=fake')).status, 307);
  });
  await t.test('Real password login sets HttpOnly cookie and returns sanitized identity', async () => {
    const response = await req('/api/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(response.status, 200, response.text);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
    sessionCookie = cookiesFrom(response);
    const me = await req('/api/auth/me', { cookie: sessionCookie });
    assert.equal(me.json.user.id, String(userId));
    assert.equal(me.text.includes('password'), false);
    const selected = await req('/api/auth/select-profile', { method: 'POST', cookie: sessionCookie, body: { profileId } });
    assert.equal(selected.status, 200, selected.text);
    sessionCookie += '; ' + cookiesFrom(selected);
  });
  await t.test('Ordinary accounts cannot use administrative APIs', async () => {
    for (const route of ['/api/admin/users', '/api/admin/stats', '/api/discord/progress', '/api/discord/stream']) {
      const response = await req(route, { cookie: sessionCookie });
      assert.ok([401, 403].includes(response.status), route + ': ' + response.status);
    }
  });
  let lockedId;
  await t.test('PIN is hashed; spoofing profile ID does not bypass unlock', async () => {
    const add = await req('/api/auth/add-profile', { method: 'POST', cookie: sessionCookie, body: { name: 'Locked', pin: '4937' } });
    assert.equal(add.status, 200, add.text); lockedId = add.json.profile.id;
    const user = await db.collection('users').findOne({ _id: userId });
    const locked = user.profiles.find(p => p.id === lockedId);
    assert.ok(locked.pinHash); assert.equal(locked.pin, undefined);
    const accountCookie = sessionCookie.split(';').map(value => value.trim())
      .filter(value => !value.startsWith('wyz_profile_id=') && !value.startsWith('wyz_profile_unlock='))
      .join('; ');
    const lockedCookie = accountCookie + '; wyz_profile_id=' + lockedId;
    for (const cookie of [accountCookie, lockedCookie, lockedCookie + '; wyz_profile_unlock=forged']) {
      for (const path of ['/configuracoes', '/', '/filmes', '/series', '/animes', '/buscar', '/generos', '/minha-lista', '/titulo/movie/1', '/party/test']) {
        const page = await req(path, { cookie });
        assert.equal(page.status, 307, path);
        assert.equal(new URL(page.headers.get('location'), base).pathname, '/profiles', path);
      }
      for (const [route, method] of [
        ['/api/auth/change-password', 'POST'], ['/api/auth/discord/disconnect', 'POST'],
        ['/api/discord/guilds', 'GET'], ['/api/payments/invoices', 'GET'],
      ]) {
        assert.equal((await req(route, { method, cookie, ...(method === 'POST' ? { body: {} } : {}) })).status, 403, route);
      }
    }
    assert.equal((await req('/api/progress', { cookie: sessionCookie, headers: { 'x-profile-id': lockedId } })).status, 401);
    assert.equal((await req('/api/auth/select-profile', { method: 'POST', cookie: sessionCookie, body: { profileId: lockedId, pin: '0000' } })).status, 403);
    const unlock = await req('/api/auth/select-profile', { method: 'POST', cookie: sessionCookie, body: { profileId: lockedId, pin: '4937' } });
    assert.equal(unlock.status, 200, unlock.text);
    const proof = unlock.json.profileProof;
    assert.equal((await req('/api/progress', { cookie: sessionCookie, headers: { 'x-profile-id': lockedId, 'x-profile-unlock': proof } })).status, 200);
    assert.equal((await req('/api/progress', { cookie: sessionCookie, headers: { 'x-profile-id': lockedId, 'x-profile-unlock': proof + 'x' } })).status, 401);
    assert.equal((await req('/api/auth/update-profile', { method: 'POST', cookie: sessionCookie, body: { profileId: lockedId, name: 'Bypassed', pin: '' } })).status, 403);
  });
  await t.test('Another account profile and invalid bearer cannot fall back to cookies', async () => {
    assert.equal((await req('/api/profiles', { cookie: sessionCookie, headers: { 'x-profile-id': randomUUID() } })).status, 401);
    assert.equal((await req('/api/profiles', { cookie: sessionCookie, headers: { authorization: 'Bearer invalid' } })).status, 401);
    for (const typ of ['access', 'playback', 'profile']) {
      const token = await new SignJWT({ typ, did: 'test-device', id: String(userId) }).setProtectedHeader({ alg: 'HS256' }).setSubject(String(userId)).setIssuedAt().setExpirationTime('1h').sign(key);
      assert.equal((await req('/api/profiles', { headers: { authorization: 'Bearer ' + token } })).status, 401, typ);
    }
  });
  await t.test('Image proxy rejects loopback, metadata, IPv6 and deceptive hosts without contacting them', async () => {
    for (const url of ['http://127.0.0.1:27028/', 'http://169.254.169.254/', 'http://[::1]/', 'https://image.tmdb.org.evil.invalid/', 'file:///etc/passwd']) {
      assert.equal((await req('/api/image-proxy?url=' + encodeURIComponent(url))).status, 400, url);
    }
  });
  await t.test('Unsigned payment webhook and unauthenticated Discord room access are denied', async () => {
    assert.equal((await req('/api/payments/webhook?data.id=123', { method: 'POST', body: { type: 'payment', data: { id: '123' } } })).status, 401);
    assert.equal((await req('/api/discord/activity/sync?channelId=12345678901234567')).status, 401);
  });
  await t.test('TV device authorization, refresh rotation and revocation work end to end', async () => {
    const deviceId = randomUUID();
    const start = await req('/api/tv/device', { method: 'POST', body: { deviceId, deviceName: 'Local TV fixture', platform: 'web' } });
    assert.equal(start.status, 200, start.text);
    assert.match(start.json.verificationUri, /^http:\/\/(127\.0\.0\.1|localhost):3000\/tv$/);
    const deviceCode = start.json.deviceCode;
    const pending = await req('/api/tv/device/token', { method: 'POST', body: { deviceCode } });
    assert.equal(pending.json.error, 'authorization_pending');
    const authorized = await req('/api/tv/device/authorize', { method: 'POST', cookie: sessionCookie, body: { userCode: start.json.userCode, action: 'authorize' } });
    assert.equal(authorized.status, 200, authorized.text);
    const grant = await req('/api/tv/device/token', { method: 'POST', body: { deviceCode } });
    assert.equal(grant.status, 200, grant.text);
    assert.ok(grant.json.accessToken && grant.json.refreshToken);
    assert.equal((await req('/api/tv/device/token', { method: 'POST', body: { deviceCode } })).json.error, 'invalid_grant');
    const rotations = await Promise.all(Array.from({ length: 3 }, () => req('/api/auth/refresh', { method: 'POST', body: { refreshToken: grant.json.refreshToken } })));
    assert.equal(rotations.filter(r => r.status === 200).length, 1);
    const winner = rotations.find(r => r.status === 200);
    assert.equal((await req('/api/devices', { headers: { authorization: 'Bearer ' + winner.json.accessToken } })).status, 200);
    assert.equal((await req('/api/devices/' + deviceId, { method: 'DELETE', cookie: sessionCookie })).status, 200);
    assert.equal((await req('/api/devices', { headers: { authorization: 'Bearer ' + winner.json.accessToken } })).status, 401);
    await db.collection('tv_device_codes').deleteMany({ deviceId });
  });
  await t.test('Concurrent password reset is single use and invalidates the prior session', async () => {
    const codeHash = createHmac('sha256', key).update('578923').digest('hex');
    await db.collection('password_resets').insertOne({ email, codeHash, attempts: 0, expiresAt: new Date(Date.now() + 60000) });
    const results = await Promise.all(Array.from({ length: 3 }, () => req('/api/auth/forgot-password/verify-and-reset', { method: 'POST', body: { email, code: '578923', newPassword: password + '-reset' } })));
    assert.equal(results.filter(r => r.status === 200).length, 1, results.map(r => r.status).join(','));
    assert.equal((await req('/api/auth/me', { cookie: sessionCookie })).json.user, null);
    const login = await req('/api/auth/login', { method: 'POST', body: { email, password: password + '-reset' } });
    assert.equal(login.status, 200, login.text);
    const newCookie = cookiesFrom(login);
    assert.equal((await req('/api/auth/me', { cookie: newCookie })).json.user.id, String(userId));
    assert.equal((await req('/api/auth/logout', { method: 'POST', cookie: newCookie })).status, 200);
    assert.equal((await req('/api/auth/me', { cookie: newCookie })).json.user, null);
  });
});

test('Real JWT profile proof is bound to user, profile and current PIN hash', async () => {
  const profile = { id: 'locked', pinHash: await hashProfilePin('4937') };
  assert.equal(await checkProfilePin(profile, '4937'), true);
  assert.equal(await checkProfilePin(profile, '0000'), false);
  const proof = await createProfileProof(String(userId), profile);
  assert.equal(await verifyProfileProof(proof, String(userId), profile), true);
  assert.equal(await verifyProfileProof(proof, String(new ObjectId()), profile), false);
  assert.equal(await verifyProfileProof(proof, String(userId), { ...profile, id: 'other' }), false);
  assert.equal(await verifyProfileProof(proof, String(userId), { ...profile, pinHash: await hashProfilePin('1234') }), false);
});

test('Concurrent successful legacy PIN unlock migrates plaintext only once', async () => {
  const legacy = { id: randomUUID(), name: 'Legacy PIN fixture', pin: '6418' };
  await db.collection('users').updateOne({ _id: userId }, { $push: { profiles: legacy } });
  const copies = [structuredClone(legacy), structuredClone(legacy)];
  await Promise.all(copies.map(profile => migrateProfilePin(String(userId), profile, '6418')));
  const stored = (await db.collection('users').findOne({ _id: userId })).profiles.find(p => p.id === legacy.id);
  assert.equal(stored.pin, undefined);
  assert.ok(stored.pinHash);
  assert.equal(copies[0].pinHash, stored.pinHash);
  assert.equal(copies[1].pinHash, stored.pinHash);
});

test('MongoDB transactions make payment retries atomic and idempotent', { timeout: 120000 }, async () => {
  const paymentId = String(Date.now());
  const payment = { id: paymentId, status: 'approved', currency_id: 'BRL', transaction_amount: 9.90,
    date_approved: new Date().toISOString(), metadata: { user_id: String(userId), plan_id: 'plano_1_tela' } };
  await Promise.all(Array.from({ length: 6 }, () => applyApprovedPayment(payment)));
  assert.equal(await db.collection('invoices').countDocuments({ paymentId }), 1);
  assert.equal(await db.collection('payments').countDocuments({ paymentId }), 1);
  const before = (await db.collection('users').findOne({ _id: userId })).subscription.expiresAt.getTime();
  await applyApprovedPayment(payment);
  assert.equal((await db.collection('users').findOne({ _id: userId })).subscription.expiresAt.getTime(), before);
  await assert.rejects(applyApprovedPayment({ ...payment, transaction_amount: 0.01 }), /INVALID_PAYMENT/);
  await assert.rejects(applyApprovedPayment({ ...payment, currency_id: 'USD' }), /INVALID_PAYMENT/);
  await assert.rejects(applyApprovedPayment({ ...payment, metadata: { ...payment.metadata, plan_id: 'unknown' } }), /INVALID_PAYMENT/);
  await assert.rejects(applyApprovedPayment(payment, String(new ObjectId())), /INVALID_PAYMENT/);
});

test('Concurrent signup cannot create duplicate case-insensitive emails', { timeout: 120000 }, async () => {
  const signupEmail = `duplicate-${marker}@example.invalid`;
  const code = '123456';
  const challengeIds = Array.from({ length: 3 }, () => randomUUID());
  const signupPassword = await bcrypt.hash(password, 10);
  await db.collection('signup_verifications').insertMany(challengeIds.map(challengeId => ({
    challengeId, email: signupEmail, codeHash: createHmac('sha256', key).update(`${challengeId}:${code}`).digest('hex'),
    attempts: 0, expiresAt: new Date(Date.now() + 60000), testMarker: marker,
    name: 'Duplicate fixture', password: signupPassword,
  })));
  const results = await Promise.all(Array.from({ length: 3 }, (_, i) => req('/api/auth/confirm-email', { method: 'POST',
    cookie: `wyz_signup=${challengeIds[i]}`, body: { code } })));
  assert.equal(results.filter(r => r.status === 200).length, 1, results.map(r => r.status).join(','));
  assert.ok(results.every(r => [200, 400, 409].includes(r.status)), results.map(r => r.status).join(','));
  assert.equal(await db.collection('users').countDocuments({ email: signupEmail }), 1);
});

test('Password-reset attempts remain bounded under concurrent wrong codes', async () => {
  const resetEmail = `attempts-${marker}@example.invalid`;
  await db.collection('password_resets').insertOne({ email: resetEmail, codeHash: 'not-the-submitted-code', attempts: 0, expiresAt: new Date(Date.now() + 60000), testMarker: marker });
  const results = await Promise.all(Array.from({ length: 12 }, () => req('/api/auth/forgot-password/verify-and-reset', { method: 'POST', body: { email: resetEmail, code: '111111', newPassword: password } })));
  assert.ok(results.every(r => r.status === 400));
  assert.equal((await db.collection('password_resets').findOne({ email: resetEmail })).attempts, 5);
});
