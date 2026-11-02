import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { createHmac, randomUUID, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const key = new TextEncoder().encode('signup-test-secret-with-at-least-32-characters');

function matches(row, filter) {
  return Object.entries(filter).every(([field, value]) => {
    if (value && typeof value === 'object') {
      if ('$gt' in value) return row[field] > value.$gt;
      if ('$lt' in value) return row[field] < value.$lt;
      if ('$regex' in value) return value.$regex.test(row[field]);
    }
    return row[field] === value;
  });
}

async function setup() {
  const rows = new Map();
  const state = { cookie: randomUUID(), sessions: 0, deliveries: [], allow: true, delivery: true };
  function collection(name) {
    if (!rows.has(name)) rows.set(name, []);
    const list = rows.get(name);
    return {
      async createIndex() {},
      async findOne(filter) { return structuredClone(list.find(row => matches(row, filter)) || null); },
      async insertOne(row) {
        if (name === 'users' && list.some(user => user.email === row.email)) throw { code: 11000 };
        const saved = { ...structuredClone(row), _id: randomUUID() };
        list.push(saved);
        return { insertedId: saved._id };
      },
      async findOneAndUpdate(filter, update) {
        const row = list.find(row => matches(row, filter));
        if (!row) return null;
        for (const [field, value] of Object.entries(update.$inc || {})) row[field] += value;
        return structuredClone(row);
      },
      async updateOne(filter, update) {
        const row = list.find(row => matches(row, filter));
        if (!row) return { modifiedCount: 0 };
        Object.assign(row, structuredClone(update.$set));
        return { modifiedCount: 1 };
      },
      async deleteOne(filter) {
        const index = list.findIndex(row => matches(row, filter));
        if (index < 0) return { deletedCount: 0 };
        list.splice(index, 1);
        return { deletedCount: 1 };
      },
    };
  }
  const deps = {
    NextResponse: { json(body, options) {
      const response = Response.json(body, options);
      response.cookies = { set() {} };
      return response;
    } },
    cookies: async () => ({ get: () => state.cookie ? { value: state.cookie } : undefined }),
    getDb: async () => ({ collection }),
    createSession: async () => { state.sessions++; },
    consumeRateLimit: async () => state.allow,
    ensureUserEmailIndex: async () => {},
    sendSignupEmail: async message => { state.deliveries.push(message); return { success: state.delivery }; },
    jwtKey: key, z, createHmac, randomInt, timingSafeEqual, randomUUID, bcrypt,
    isValidPassword: password => password.length >= 8 && Buffer.byteLength(password) <= 72,
  };
  globalThis.__signupSecurityDeps = deps;
  async function load(file) {
    let source = readFileSync(new URL(file, import.meta.url), 'utf8');
    source = source.replace(/import\s+\{([^}]+)\}\s+from\s+"[^"]+";/g, (_, names) => `const {${names}} = globalThis.__signupSecurityDeps;`);
    source = source.replace('import bcrypt from "bcryptjs";', 'const { bcrypt } = globalThis.__signupSecurityDeps;');
    return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source, { mode: 'transform' }) + `\nvoid "${randomUUID()}";`).toString('base64')}`);
  }
  const confirm = await load('../app/api/auth/confirm-email/route.ts');
  const signup = await load('../app/api/auth/signup/route.ts');
  function seed(overrides = {}) {
    const challenge = {
      challengeId: state.cookie, email: 'signup@example.com', name: 'Teste', password: 'hashed-password',
      codeHash: createHmac('sha256', key).update(`${state.cookie}:123456`).digest('hex'),
      attempts: 0, expiresAt: new Date(Date.now() + 60000), resendAfter: new Date(0), ...overrides,
    };
    return collection('signup_verifications').insertOne(challenge);
  }
  const request = body => new Request('http://localhost/api/auth/confirm-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { state, rows, seed, confirm, signup, request };
}

test('Missing and forged cookies cannot confirm or expose an email', async () => {
  const { state, seed, confirm, request } = await setup();
  await seed();
  for (const cookie of [undefined, '', 'forged', randomUUID()]) {
    state.cookie = cookie;
    assert.equal((await confirm.GET()).status, 400);
    assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
  }
  assert.equal(state.sessions, 0);
});

test('Malformed bodies, NoSQL operators and extra account fields are rejected', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed();
  for (const body of [null, [], {}, { code: { $ne: null } }, { code: 123456 }, { code: '12345' },
    { code: '123456', role: 'admin' }, { code: '123456', email: 'other@example.com' }, { action: 'other' }]) {
    assert.equal((await confirm.POST(request(body))).status, 400);
  }
  assert.equal(state.sessions, 0);
});

test('Expired codes cannot create accounts', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed({ expiresAt: new Date(0) });
  assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
  assert.equal(state.sessions, 0);
});

test('Confirmation details do not expose password hashes or verification secrets', async () => {
  const { seed, confirm } = await setup();
  await seed();
  const response = await confirm.GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { email: 'signup@example.com' });
});

test('Concurrent resends send only one replacement code', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed();
  const results = await Promise.all(Array.from({ length: 8 }, () => confirm.POST(request({ action: 'resend' }))));
  assert.equal(results.filter(response => response.status === 200).length, 1);
  assert.equal(state.deliveries.length, 1);
});

test('Concurrent guesses stop at five attempts, including a later correct code', async () => {
  const { seed, confirm, request, rows, state } = await setup();
  await seed();
  const results = await Promise.all(Array.from({ length: 20 }, () => confirm.POST(request({ code: '999999' }))));
  assert.ok(results.every(response => response.status === 400));
  assert.equal(rows.get('signup_verifications')[0].attempts, 5);
  assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
  assert.equal(state.sessions, 0);
});

test('Concurrent successful submissions consume a code once', async () => {
  const { seed, confirm, request, rows, state } = await setup();
  await seed();
  const results = await Promise.all(Array.from({ length: 10 }, () => confirm.POST(request({ code: '123456' }))));
  assert.equal(results.filter(response => response.status === 200).length, 1);
  assert.equal(rows.get('users').length, 1);
  assert.equal(rows.get('users')[0].role, 'user');
  assert.equal(state.sessions, 1);
  assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
});

test('A code hash copied from another registration cannot authorize this one', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed({ codeHash: createHmac('sha256', key).update(`${randomUUID()}:123456`).digest('hex') });
  assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
  assert.equal(state.sessions, 0);
});

test('Resending invalidates the old code and enforces the server cooldown', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed();
  assert.equal((await confirm.POST(request({ action: 'resend' }))).status, 200);
  assert.equal((await confirm.POST(request({ action: 'resend' }))).status, 429);
  assert.equal(state.deliveries.length, 1);
  if (state.deliveries[0].code !== '123456') assert.equal((await confirm.POST(request({ code: '123456' }))).status, 400);
  assert.equal((await confirm.POST(request({ code: state.deliveries[0].code }))).status, 200);
});

test('Rate limits block correct codes and resends', async () => {
  const { seed, confirm, request, state } = await setup();
  await seed();
  state.allow = false;
  assert.equal((await confirm.POST(request({ code: '123456' }))).status, 429);
  assert.equal((await confirm.POST(request({ action: 'resend' }))).status, 429);
  assert.equal(state.sessions, 0);
  assert.equal(state.deliveries.length, 0);
});

test('Signup stores a password hash without creating a user or session', async () => {
  const { signup, request, rows, state } = await setup();
  const password = 'A-strong-password-123';
  assert.equal((await signup.POST(request({ name: 'Teste', email: 'Signup@Example.com', password }))).status, 200);
  const pending = rows.get('signup_verifications')[0];
  assert.equal(pending.email, 'signup@example.com');
  assert.notEqual(pending.password, password);
  assert.equal(await bcrypt.compare(password, pending.password), true);
  assert.equal(rows.get('users').length, 0);
  assert.equal(state.sessions, 0);
});

test('Signup rejects injected roles and confirmation flags', async () => {
  const { signup, request, state } = await setup();
  for (const extra of [{ role: 'admin' }, { emailVerifiedAt: new Date().toISOString() }, { code: '123456' }]) {
    assert.equal((await signup.POST(request({ name: 'Teste', email: 'signup@example.com', password: 'password123', ...extra }))).status, 400);
  }
  assert.equal(state.sessions, 0);
  assert.equal(state.deliveries.length, 0);
});

test('SMTP failure removes the pending registration and never authenticates', async () => {
  const { signup, request, rows, state } = await setup();
  state.delivery = false;
  assert.equal((await signup.POST(request({ name: 'Teste', email: 'signup@example.com', password: 'password123' }))).status, 503);
  assert.equal(rows.get('signup_verifications').length, 0);
  assert.equal(state.sessions, 0);
});
