import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';

// Explicit opt-in, loopback only, and a fresh disposable database for every run.
const uri = process.env.TEST_MONGODB_URI;
assert.ok(uri, 'TEST_MONGODB_URI must point to an authorized local MongoDB');
const target = new URL(uri);
assert.equal(target.protocol, 'mongodb:');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
const databaseName = 'wyzflix_security_audit_' + randomUUID().replaceAll('-', '');
const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 3000 });
const db = client.db(databaseName);
const previousDatabase = process.env.MONGODB_DB;
process.env.MONGODB_DB = databaseName;
globalThis._mongoClientInstance = client;
const { startPlayback, stopPlayback } = await import('../lib/playback/sessions.ts');
const { createWatchParty } = await import('../lib/party/party-db.ts');
after(async () => {
  assert.match(databaseName, /^wyzflix_security_audit_[a-f0-9]{32}$/);
  await db.dropDatabase();
  await client.close();
  delete globalThis._mongoClientInstance;
  if (previousDatabase === undefined) delete process.env.MONGODB_DB;
  else process.env.MONGODB_DB = previousDatabase;
});

test('MongoDB unique screen slots enforce the quota during concurrent starts and allow slot reuse', async () => {
  const userId = new ObjectId();
  await db.collection('users').insertOne({ _id: userId, role: 'user',
    subscription: { status: 'active', screens: 2, expiresAt: new Date(Date.now() + 3600000) } });
  const input = { userId: String(userId), profileId: randomUUID(), streamId: '42', mediaType: 'movie' };
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => startPlayback({ ...input, deviceId: `device-${i}` })));
  assert.equal(results.filter(value => value.success).length, 2);
  const sessions = await db.collection('active_playback').find({ userId: String(userId), status: 'active' }).toArray();
  assert.equal(sessions.length, 2);
  await stopPlayback({ userId: String(userId), deviceId: sessions[0].deviceId, playbackSessionId: sessions[0].sessionId });
  assert.equal((await startPlayback({ ...input, deviceId: 'replacement' })).success, true);
});

test('Legacy playback records still consume a screen until stopped', async () => {
  const userId = new ObjectId();
  await db.collection('users').insertOne({ _id: userId, role: 'user',
    subscription: { status: 'active', screens: 2, expiresAt: new Date(Date.now() + 3600000) } });
  await db.collection('active_playback').insertOne({ userId: String(userId), sessionId: randomUUID(), deviceId: 'legacy',
    status: 'active', lastHeartbeatAt: new Date(), expiresAt: new Date(Date.now() + 60000) });
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => startPlayback({ userId: String(userId),
    profileId: 'profile', streamId: '42', mediaType: 'movie', deviceId: `new-${i}` })));
  assert.equal(results.filter(value => value.success).length, 1);
});

test('MongoDB unique party slots enforce the two-party limit during concurrent creation', async () => {
  const profileId = randomUUID();
  const input = { userId: String(new ObjectId()), profileId, profileName: 'Fixture', contentType: 'movie',
    contentId: '42', streamId: '42', title: 'Local test' };
  const results = await Promise.all(Array.from({ length: 12 }, () => createWatchParty(input)));
  assert.equal(results.filter(value => value.success).length, 2);
  assert.equal(await db.collection('watch_parties').countDocuments({ hostProfileId: profileId, status: 'active' }), 2);
});
