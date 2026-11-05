import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build, output } from '../scripts/build.js';
import { accountConfig, accountPolicy, offlinePolicy } from '../scripts/account-config.js';
import { choiceDefaults, canDelete, createAccountApi, saveReceipt, loadReceipt } from '../src/account/model.js';
const config = { enabled: true, apiOrigin: 'https://api.example.test' };
const preview = { request_id: 'request', preview_token: 'signed', status_receipt: 'a'.repeat(64), households: [{ id: 'one', delete_household: true }, { id: 'two', requires_successor: true, successors: [{ id: 'member' }] }] };
test('deletion requires independent household acknowledgement and a valid successor; handoff is opt-in', () => {
  const choices = choiceDefaults(preview);
  assert.ok(choices.every(row => !row.handoff));
  assert.equal(canDelete(preview, choices, true), false);
  choices[0].delete_household_acknowledged = true;
  choices[1].successor_membership_id = 'foreign-member';
  assert.equal(canDelete(preview, choices, true), false);
  choices[1].successor_membership_id = 'member';
  assert.equal(canDelete(preview, choices, false), false);
  assert.equal(canDelete(preview, choices, true), true);
});
test('request authority stays in bearer memory, status is receipt-only and secrets never enter URLs', async () => {
  const calls = [];
  const api = createAccountApi(config.apiOrigin, async () => 'memory-token', async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ state: 'pending' }) }; });
  await api.confirm(preview, choiceDefaults(preview)); await api.status(preview.status_receipt);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer memory-token');
  assert.equal(calls[1].options.headers.Authorization, undefined);
  assert.equal(calls[1].url, 'https://api.example.test/v1/account/deletion/status');
  assert.equal(calls[0].options.credentials, 'omit'); assert.equal(calls[1].options.cache, 'no-store');
  assert.equal(JSON.parse(calls[0].options.body).acknowledged, true);
});
test('recovery storage contains no token or household content and rejects other API origins', () => {
  let stored; const storage = { setItem: (_, value) => { stored = value; }, getItem: () => stored };
  saveReceipt(storage, config, { ...preview, email: 'private@example.test' }, 'user');
  assert.ok(!stored.includes('private@') && !stored.includes('households') && !stored.includes('signed'));
  assert.equal(loadReceipt(storage, config).receipt, preview.status_receipt);
  assert.equal(loadReceipt(storage, { apiOrigin: 'https://other.example.test' }), null);
});
test('web account configuration rejects secret keys, unencrypted remote APIs and wildcard injection', () => {
  assert.deepEqual(accountConfig({}), { enabled: false });
  assert.throws(() => accountConfig({ WEB_PUBLIC_CLERK_PUBLISHABLE_KEY: 'sk_test_secret' }));
  const pk = 'pk_test_' + Buffer.from('example.clerk.accounts.dev$').toString('base64');
  assert.throws(() => accountConfig({ WEB_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, WEB_PUBLIC_API_BASE_URL: 'http://remote.test' }));
  const ready = accountConfig({ WEB_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, WEB_PUBLIC_API_BASE_URL: config.apiOrigin });
  assert.ok(accountPolicy(ready).includes(config.apiOrigin)); assert.ok(!accountPolicy(ready).includes('*'));
  assert.equal(accountPolicy({ enabled: false }), offlinePolicy);
});
test('account is a real separate route and demo keeps strict offline policy', async () => {
  await build({});
  const account = await readFile(path.join(output, 'delete-account/index.html'), 'utf8');
  const demo = await readFile(path.join(output, 'demo/index.html'), 'utf8');
  assert.match(account, /assets\/account\/app.js/u); assert.ok(!account.includes('assets/demo/app.js'));
  assert.match(demo, /connect-src 'none'/u); assert.ok(!demo.includes('assets/account/app.js'));
  const headers = await readFile(path.join(output, '_headers'), 'utf8');
  assert.match(headers, /\/delete-account\/\*/u); assert.match(headers, /X-Frame-Options: DENY/u);
  const initialBlock = headers.split(/\n(?=\/)/u)[0];
  assert.ok(!initialBlock.includes('Content-Security-Policy'), 'Global policy must not intersect with account exceptions');
});

test('configured account build keeps its network policy and SDK configuration off the demo', async () => {
  const pk = 'pk_test_' + Buffer.from('example.clerk.accounts.dev$').toString('base64');
  await build({ WEB_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, WEB_PUBLIC_API_BASE_URL: config.apiOrigin });
  const account = await readFile(path.join(output, 'delete-account/index.html'), 'utf8');
  const demo = await readFile(path.join(output, 'demo/index.html'), 'utf8');
  assert.match(account, /connect-src 'self' https:\/\/example\.clerk\.accounts\.dev https:\/\/api\.example\.test/u);
  assert.match(demo, /connect-src 'none'/u); assert.ok(!demo.includes(pk));
  const publicConfig = await readFile(path.join(output, 'assets/account/config.js'), 'utf8');
  assert.ok(publicConfig.includes('6.42.2') && publicConfig.includes('1.42.3'));
  const app = await readFile(path.join(output, 'assets/account/app.js'), 'utf8');
  assert.ok(app.includes("node('dialog'") && !app.includes('window.confirm('));
  assert.ok(app.includes("footerAction: { display: 'none' }") && app.includes('transferable: false'), 'The deletion sign-in stays focused on existing accounts');
  await build({});
});
