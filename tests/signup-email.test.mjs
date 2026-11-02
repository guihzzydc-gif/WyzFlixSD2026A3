import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderSignupEmail } from '../lib/email.ts';

test('Signup email escapes untrusted fields and includes confirmation instructions', () => {
  const html = renderSignupEmail({ to: 'test@example.com', code: '123456', userName: '<img src=x onerror=alert(1)>' });
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('123456'));
  assert.ok(html.includes('15 minutos'));
  assert.ok(html.includes('lang="pt-BR"'));
});

test('Signup email supports missing name and a mobile viewport', () => {
  const html = renderSignupEmail({ to: 'test@example.com', code: '654321' });
  assert.ok(html.includes('visitante'));
  assert.ok(html.includes('width=device-width'));
  assert.ok(html.includes('654321'));
});
