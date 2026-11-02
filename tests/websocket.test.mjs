import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import { SignJWT } from 'jose';
import WebSocket from 'ws';

assert.match(process.env.MONGODB_URI || '', /^mongodb:\/\/127\.0\.0\.1:27028\/wyzflix_security_test(?:\?|$)/);
const client = await MongoClient.connect(process.env.MONGODB_URI), db = client.db();
const marker = randomUUID(), hostId = new ObjectId(), guestId = new ObjectId();
const hostProfile = randomUUID(), guestProfile = randomUUID(), sockets = [];
const key = new TextEncoder().encode(process.env.JWT_SECRET);
for (const [id, profile, name] of [[hostId, hostProfile, 'Host'], [guestId, guestProfile, 'Guest']]) {
  await db.collection('users').insertOne({ _id: id, name, role: 'user', profiles: [{ id: profile, name }], testMarker: marker,
    subscription: { status: 'active', screens: 2, expiresAt: new Date(Date.now() + 3600000) } });
}
async function token(id) {
  return new SignJWT({ id: String(id), typ: 'session', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setJti(randomUUID()).setIssuedAt().setExpirationTime('10m').sign(key);
}
const hostToken = await token(hostId), guestToken = await token(guestId);
const created = await fetch('http://127.0.0.1:3000/api/party/create', { method: 'POST', headers: {
  authorization: 'Bearer ' + hostToken, 'x-profile-id': hostProfile, 'content-type': 'application/json',
}, body: JSON.stringify({ contentId: '1', streamId: '1', title: 'Local security party' }), signal: AbortSignal.timeout(60000) });
assert.equal(created.status, 201, await created.clone().text());
const partyId = (await created.json()).party.partyId;
after(async () => {
  for (const socket of sockets) socket.terminate();
  await db.collection('users').deleteMany({ testMarker: marker });
  await db.collection('watch_parties').deleteMany({ hostUserId: String(hostId) });
  await client.close();
});
async function connect(origin = 'http://127.0.0.1:3000') {
  const socket = new WebSocket('ws://127.0.0.1:6063', { origin });
  sockets.push(socket); socket.messages = []; socket.closed = null;
  socket.on('message', raw => { try { socket.messages.push(JSON.parse(raw.toString())); } catch {} });
  socket.on('close', code => { socket.closed = code; });
  socket.on('error', () => {});
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  return socket;
}
async function waitFor(predicate, message) {
  const end = Date.now() + 10000;
  while (Date.now() < end) { const result = predicate(); if (result) return result; await new Promise(resolve => setTimeout(resolve, 30)); }
  throw new Error(message);
}
function join(socket, profileId, sessionToken) {
  socket.send(JSON.stringify({ type: 'party:join', partyId, profileId, profileName: 'Client supplied', userId: String(hostId), token: sessionToken }));
}

test('WebSocket rejects untrusted Origin and anonymous host impersonation', async () => {
  const wrongOrigin = await connect('https://attacker.invalid');
  assert.equal(await waitFor(() => wrongOrigin.closed, 'Untrusted origin was not rejected'), 1008);
  const anonymous = await connect(); join(anonymous, hostProfile);
  assert.equal(await waitFor(() => anonymous.closed, 'Anonymous client was not rejected'), 1008);
});
test('WebSocket verifies profile ownership instead of trusting supplied host IDs', async () => {
  const attacker = await connect(); join(attacker, hostProfile, guestToken);
  assert.equal(await waitFor(() => attacker.closed, 'Cross-account profile was not rejected'), 1008);
});
test('Authenticated guests can join but cannot close or control the host party', async () => {
  const host = await connect(); join(host, hostProfile, hostToken);
  await waitFor(() => host.messages.find(m => m.type === 'party:sync'), 'Host did not receive sync');
  const guest = await connect(); join(guest, guestProfile, guestToken);
  const sync = await waitFor(() => guest.messages.find(m => m.type === 'party:sync'), 'Guest did not receive sync');
  assert.equal(sync.data.isHost, false);
  guest.send(JSON.stringify({ type: 'player:play', partyId, currentTime: 900, version: 999 }));
  await waitFor(() => guest.messages.find(m => m.type === 'party:error'), 'Guest playback command was not denied');
  guest.send(JSON.stringify({ type: 'party:close', partyId, reason: 'Malicious guest' }));
  await waitFor(() => guest.messages.filter(m => m.type === 'party:error').length >= 2, 'Guest close command was not denied');
  const party = await db.collection('watch_parties').findOne({ partyId });
  assert.equal(party.status, 'active'); assert.notEqual(party.currentTime, 900);
  host.send(JSON.stringify({ type: 'party:close', partyId, reason: 'Completed local test' }));
  await waitFor(() => guest.messages.find(m => m.type === 'party:close'), 'Host could not close party');
});
test('Oversized WebSocket payload is rejected with 1009', async () => {
  const socket = await connect(); socket.send('x'.repeat(20000));
  assert.equal(await waitFor(() => socket.closed, 'Payload limit not enforced'), 1009);
});
