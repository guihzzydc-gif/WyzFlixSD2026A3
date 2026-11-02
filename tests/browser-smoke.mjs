import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import WebSocket from 'ws';

const base = 'http://127.0.0.1:3000';
assert.match(process.env.MONGODB_URI || '', /^mongodb:\/\/127\.0\.0\.1:27028\/wyzflix_security_test(?:\?|$)/);
const client = await MongoClient.connect(process.env.MONGODB_URI);
const db = client.db();
const id = new ObjectId(), marker = randomUUID();
const email = `browser-${marker}@example.invalid`, password = 'Browser-Test!-' + marker;

const page = await (await fetch('http://127.0.0.1:9229/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
let sequence = 0; const pending = new Map();
const errors = [], localFailures = [], externalFailures = [], checks = [];
const requests = new Map();
ws.on('message', raw => {
  const message = JSON.parse(raw.toString());
  if (message.id && pending.has(message.id)) {
    const { resolve, reject, timer } = pending.get(message.id); clearTimeout(timer); pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text + ': ' + (message.params.exceptionDetails.exception?.description || ''));
  if (message.method === 'Network.requestWillBeSent') requests.set(message.params.requestId, message.params.request.url);
  if (message.method === 'Network.responseReceived' && message.params.response.url.startsWith(base) && message.params.response.status >= 400) localFailures.push({ url: message.params.response.url, status: message.params.response.status });
  if (message.method === 'Network.loadingFailed') {
    const url = requests.get(message.params.requestId) || '';
    (url.startsWith(base) ? localFailures : externalFailures).push({ url, error: message.params.errorText });
  }
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 30000);
    pending.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
}
async function until(expression, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evaluate(expression)) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('Browser condition timed out: ' + expression);
}
try {
  await db.collection('users').insertOne({ _id: id, email, password: await bcrypt.hash(password, 10), name: 'Browser fixture', role: 'user', profiles: [{ id: marker, name: 'Browser fixture', avatarUrl: '/icon.svg' }] });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Page.navigate', { url: base + '/auth' });
  await until('document.querySelector("#email") && document.querySelector("#password") && document.readyState === "complete"');
  checks.push('Login page renders and hydrates');
  // Use native setters so React receives the same input events as user interaction.
  await evaluate(`(() => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [id, value] of ${JSON.stringify([['email', email], ['password', password]])}) {
      const input = document.getElementById(id); setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true }));
    } return true; })()`);
  await evaluate('document.querySelector("form").requestSubmit()');
  await until('location.pathname === "/profiles" && document.body.innerText.includes("Browser fixture")');
  checks.push('Login form authenticates and opens real profile selection');
  const auth = await evaluate('fetch("/api/auth/me").then(r => r.json())');
  assert.equal(auth.user.id, String(id));
  for (const route of ['/planos', '/configuracoes']) {
    await send('Page.navigate', { url: base + route });
    await until(`location.pathname === ${JSON.stringify(route)} && document.readyState === "complete"`);
    await until('document.querySelector("main") || document.querySelector("h1")');
    checks.push(route + ' renders in authenticated browser');
  }
  await send('Page.navigate', { url: base + '/profiles' });
  await until('document.body.innerText.includes("Browser fixture")');
  const screenshot = await send('Page.captureScreenshot', { format: 'png' });
  mkdirSync('.audit', { recursive: true });
  writeFileSync('.audit/browser-profiles.png', Buffer.from(screenshot.data, 'base64'));
  const logoutStatus = await evaluate('fetch("/api/auth/logout", { method: "POST" }).then(r => r.status)');
  assert.equal(logoutStatus, 200);
  await send('Page.navigate', { url: base + '/profiles' });
  await until('location.pathname === "/auth" && document.querySelector("#email")');
  checks.push('Logout clears authentication and protected navigation redirects');
  assert.equal(errors.length, 0, JSON.stringify(errors));
  assert.equal(localFailures.length, 0, JSON.stringify(localFailures));
  console.log(JSON.stringify({ checks, runtimeErrors: errors.length, localFailures, externalUnavailableResources: externalFailures.length }, null, 2));
} catch (error) {
  console.error(error.message); process.exitCode = 1;
} finally {
  writeFileSync('.audit/browser-results.json', JSON.stringify({ status: process.exitCode ? "failed-or-blocked" : "passed", checks, errors, localFailures, externalFailures }, null, 2));
  await db.collection('users').deleteOne({ _id: id }); await client.close();
  try { await send('Page.close'); } catch {}
  ws.close();
}
