import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build, output } from '../scripts/build.js';
import { supportConfig, supportPolicy } from '../scripts/support-config.js';
import { offlinePolicy } from '../scripts/account-config.js';
import { validateMessage, createSupportSender, createSupportController, supportEndpoint } from '../src/support/model.js';

const config = { enabled: true, formId: 'abcdefgh', captchaSiteKey: '6L' + 'x'.repeat(38) };
const values = { name: ' Test visitor ', email: ' visitor@example.test ', topic: 'privacy', message: 'Please explain the data stored for my account.' };

test('support configuration accepts only public IDs and requires a matching spam-check key', () => {
  assert.deepEqual(supportConfig({}), { enabled: false });
  assert.deepEqual(supportConfig({ WEB_PUBLIC_SUPPORT_FORM_ID: config.formId, WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY: config.captchaSiteKey }), config);
  for (const formId of ['visitor@example.test', 'https://elsewhere.test/f/id', 'abcdefg"', '../abcdefgh', 'abcdefgh\n']) {
    assert.throws(() => supportConfig({ WEB_PUBLIC_SUPPORT_FORM_ID: formId, WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY: config.captchaSiteKey }));
    assert.throws(() => supportEndpoint({ ...config, formId }));
  }
  assert.throws(() => supportConfig({ WEB_PUBLIC_SUPPORT_FORM_ID: config.formId }));
  assert.throws(() => supportConfig({ WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY: config.captchaSiteKey }));
  assert.throws(() => supportConfig({ WEB_PUBLIC_SUPPORT_FORM_ID: config.formId, WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY: '<script>something unsafe</script>' }));
});

test('only configured Support receives exact form/CAPTCHA permissions; Privacy/demo stay offline', async () => {
  const env = { WEB_PUBLIC_SUPPORT_FORM_ID: config.formId, WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY: config.captchaSiteKey,
    SUPPORT_RECIPIENT_EMAIL: 'private-recipient@example.test', FORMSPREE_SECRET: 'PRIVATE-CANARY-NEVER-PUBLISH' };
  await build(env);
  const support = await readFile(path.join(output, 'support/index.html'), 'utf8');
  const privacy = await readFile(path.join(output, 'privacy/index.html'), 'utf8');
  const demo = await readFile(path.join(output, 'demo/index.html'), 'utf8');
  const publicConfig = await readFile(path.join(output, 'assets/support/config.js'), 'utf8');
  assert.match(support, /assets\/support\/app.js/u);
  assert.ok(support.includes(supportPolicy(config)));
  assert.ok(!support.includes('assets/account/app.js'));
  assert.match(privacy, /connect-src 'none'/u);
  assert.match(demo, /connect-src 'none'/u);
  for (const text of [support, privacy, demo, publicConfig]) assert.ok(!/private-recipient|PRIVATE-CANARY|mailto:/u.test(text));
  const headers = await readFile(path.join(output, '_headers'), 'utf8');
  assert.ok(headers.includes(`/support/*\n  Content-Security-Policy: ${supportPolicy(config)}`));
  assert.ok(headers.includes(`/privacy/*\n  Content-Security-Policy: ${offlinePolicy}`));
  assert.match(supportPolicy(config), /form-action 'none'/u);
  assert.ok(!supportPolicy(config).includes('*'));
  assert.equal(supportPolicy({ enabled: false }), offlinePolicy);
  for (const [, id] of privacy.matchAll(/href="#([^"]+)"/gu)) assert.ok(privacy.includes(`id="${id}"`), `Missing section ${id}`);
  assert.match(privacy, /Felipe Herrera/u);
  assert.match(privacy, /does not currently enforce a fixed maximum age/u);
  assert.match(support, /aria-live="polite"/u);
  assert.match(support, /<noscript>/u);
  assert.ok(!/type="file"/u.test(support));
  await build({});
  const disabled = await readFile(path.join(output, 'support/index.html'), 'utf8');
  assert.match(disabled, /type="submit" class="mp-button" disabled/u);
  assert.match(disabled, /not accepting messages during this private preview/u);
  assert.match(disabled, /connect-src 'none'/u);
});

test('invalid fields, unknown topics and spam-check absence do not transmit messages', async () => {
  let calls = 0;
  const controller = createSupportController({ config, send: async () => { calls++; } });
  assert.equal(await controller.submit({ ...values, email: 'no email', message: 'tiny', topic: 'route-to-stranger' }, ''), false);
  assert.equal(calls, 0);
  assert.deepEqual(Object.keys(controller.state.errors).sort(), ['captcha', 'email', 'message', 'topic']);
  assert.equal(validateMessage({ ...values, _gotcha: 'bot filled this' }).errors.form.length > 0, true);
  assert.ok(validateMessage({ ...values, name: 'x'.repeat(81) }).errors.name);
  assert.ok(validateMessage({ ...values, message: 'x'.repeat(5001) }).errors.message);
});

test('unconfigured form cannot send, even if a submit is triggered directly', async () => {
  let calls = 0;
  const controller = createSupportController({ config: { enabled: false }, send: async () => { calls++; } });
  assert.equal(await controller.submit(values, 'token'), false);
  assert.equal(calls, 0);
  assert.equal(controller.state.phase, 'unavailable');
});

test('sender uses only reviewed fields and the fixed endpoint, never a visitor-selected recipient', async () => {
  let request;
  const sender = createSupportSender(config, async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ ok: true }), { status: 200 }); });
  const normalized = validateMessage({ ...values, _to: 'stranger@example.test', subject: 'injected subject' }).fields;
  assert.equal((await sender(normalized, 'captcha-token')).ok, true);
  assert.equal(request.url, 'https://formspree.io/f/abcdefgh');
  assert.equal(request.options.credentials, 'omit');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.referrerPolicy, 'no-referrer');
  assert.deepEqual([...request.options.body.keys()].sort(), ['_gotcha', 'email', 'g-recaptcha-response', 'message', 'name', 'subject', 'topic']);
  assert.equal(request.options.body.get('subject'), 'Meal Planner — Privacy or data request');
  assert.equal(request.options.body.get('email'), 'visitor@example.test');
  assert.equal(request.options.body.get('g-recaptcha-response'), 'captcha-token');
});

test('pending sends suppress duplicate submits and report acceptance without claiming email delivery', async () => {
  let finish;
  let calls = 0;
  const phases = [];
  const controller = createSupportController({ config, send: () => { calls++; return new Promise(resolve => { finish = resolve; }); }, onChange: state => phases.push(state.phase) });
  const first = controller.submit(values, 'token');
  assert.equal(controller.state.phase, 'sending');
  assert.equal(await controller.submit(values, 'token'), false);
  assert.equal(calls, 1);
  finish({ ok: true });
  assert.equal(await first, true);
  assert.deepEqual(phases, ['sending', 'submitted']);
  assert.ok(!/delivered|emailed|inbox|within \d/u.test(controller.state.message));
});

test('network and quota failures keep the caller draft, allow explicit retry and never auto-resend', async () => {
  const draft = structuredClone(values);
  let calls = 0;
  const controller = createSupportController({ config, send: async () => {
    calls++;
    if (calls === 1) throw new Error('private provider error');
    if (calls === 2) return { ok: false, status: 429 };
    return { ok: true };
  } });
  assert.equal(await controller.submit(draft, 'token'), false);
  assert.match(controller.state.message, /may have reached us/u);
  assert.ok(!controller.state.message.includes('private provider error'));
  assert.equal(calls, 1);
  assert.equal(await controller.submit(draft, 'new-token'), false);
  assert.match(controller.state.message, /temporarily limited/u);
  assert.deepEqual(draft, values);
  assert.equal(await controller.submit(draft, 'another-token'), true);
  assert.equal(calls, 3);
});

test('malformed success and provider validation responses are not mistaken for acceptance', async () => {
  const badSuccess = createSupportSender(config, async () => new Response('not JSON', { status: 200 }));
  assert.equal((await badSuccess(validateMessage(values).fields, 'token')).ok, false);
  const sender = createSupportSender(config, async () => new Response(JSON.stringify({ errors: [{ field: 'email', message: '<script>private raw error</script>' }, { field: 'g-recaptcha-response' }, { field: 'untrusted-routing' }] }), { status: 400 }));
  const controller = createSupportController({ config, send: sender });
  assert.equal(await controller.submit(values, 'token'), false);
  assert.deepEqual(Object.keys(controller.state.errors).sort(), ['captcha', 'email']);
  assert.ok(!JSON.stringify(controller.state).includes('script'));
});

test('sender aborts a stalled request instead of hanging indefinitely', async () => {
  const sender = createSupportSender(config, async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }), 10);
  await assert.rejects(sender(validateMessage(values).fields, 'token'), /aborted/u);
});
