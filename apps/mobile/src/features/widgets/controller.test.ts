import { WidgetController } from './controller';
import { parseWidgetStatus, widgetScopeKey, widgetSessionKey, type NativeWidgetModule, type WidgetSettings } from './native-adapter';
import { ThemePalettes } from '@/constants/theme';

const nativeState = (extra: Record<string, unknown> = {}) => JSON.stringify({ available: true, enabled: true, pending_count: 0, ...extra });
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
const flush = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
function setup() {
  const session = widgetSessionKey('https://fixture.invalid', 'test-user', 'test-session');
  const scope = widgetScopeKey(session, 'local-test-user', 'test-home');
  const settings: WidgetSettings = { scope, api_origin: 'https://fixture.invalid', user_id: 'local-test-user', household_id: 'test-home', week_start: 1, theme: ThemePalettes.apricot };
  const bridge: NativeWidgetModule = { verifySession: jest.fn(), activateScope: jest.fn(), status: jest.fn(() => nativeState()), connect: jest.fn(async () => nativeState()), refresh: jest.fn(async () => nativeState()), disable: jest.fn(async () => nativeState({ enabled: false })) };
  const token = jest.fn(async (): Promise<string | null> => 'fictional-clerk-authority');
  const controller = new WidgetController(scope, bridge, token); controller.updateSettings(settings);
  return { controller, bridge, token, settings, scope };
}
test('secure scope keys distinguish session, user, household and API', () => {
  const a = widgetSessionKey('https://one.invalid', 'user', 'session');
  expect(a).not.toEqual(widgetSessionKey('https://two.invalid', 'user', 'session'));
  expect(widgetScopeKey(a, 'local-user', 'one')).not.toEqual(widgetScopeKey(a, 'local-user', 'two'));
  expect(widgetSessionKey('https://one.invalid', 'user', 'new-session')).not.toEqual(a);
});
test('app authority is not serialized in native metadata', async () => {
  const d = setup(); d.controller.start(); await flush();
  expect(d.bridge.activateScope).toHaveBeenCalledWith(d.scope);
  expect(d.bridge.connect).toHaveBeenCalled();
  const [metadata, authority] = (d.bridge.connect as jest.Mock).mock.calls[0];
  expect(metadata).not.toContain(authority);
  expect(JSON.parse(metadata).theme).toEqual(ThemePalettes.apricot);
  expect(d.bridge.connect).toHaveBeenCalledTimes(1);
  expect((d.bridge.connect as jest.Mock).mock.calls[0][2]).toBe(false);
  expect(d.bridge.disable).not.toHaveBeenCalled();
  d.controller.stop();
});
test('sign-out during app authority acquisition prevents the native request', async () => {
  const d = setup(); const token = deferred<string>(); d.token.mockReturnValue(token.promise);
  d.controller.start(); await flush(); d.controller.stop();
  token.resolve('fictional-late-authority'); await flush();
  expect(d.bridge.connect).not.toHaveBeenCalled();
});
test('a late result cannot republish after scope disposal', async () => {
  const d = setup(); const result = deferred<string>(); (d.bridge.connect as jest.Mock).mockReturnValue(result.promise);
  d.controller.start(); await flush();
  const before = d.controller.snapshot(); d.controller.stop();
  result.resolve(nativeState({ pending_count: 19 })); await flush();
  expect(d.controller.snapshot()).toBe(before);
});
test('rapid app refreshes coalesce while preserving the final refresh', async () => {
  const d = setup(); const result = deferred<string>(); (d.bridge.connect as jest.Mock).mockReturnValueOnce(result.promise);
  d.controller.start(); await flush();
  void d.controller.request(); void d.controller.request(); void d.controller.request();
  result.resolve(nativeState()); await flush();
  expect(d.bridge.connect).toHaveBeenCalledTimes(2);
  d.controller.stop();
});
test('automatic startup and restart preserve the native binding and pending checkoffs', async () => {
  const d = setup(); (d.bridge.status as jest.Mock).mockReturnValue(nativeState({ pending_count: 3 }));
  (d.bridge.connect as jest.Mock).mockResolvedValue(nativeState({ pending_count: 3 }));
  d.controller.start(); await flush(); d.controller.stop(); d.controller.start(); await flush();
  expect(d.bridge.connect).toHaveBeenCalledTimes(2);
  for (const call of (d.bridge.connect as jest.Mock).mock.calls) expect(call[2]).toBe(false);
  expect(d.bridge.disable).not.toHaveBeenCalled(); expect(d.controller.snapshot().native.pending).toBe(3);
  d.controller.stop();
});
test('first-use registration failure remains retryable without native reset or loss of state', async () => {
  const d = setup(); (d.bridge.status as jest.Mock).mockReturnValue(nativeState({ enabled: false }));
  (d.bridge.connect as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  d.controller.start(); await flush();
  expect(d.controller.snapshot().error).toBeTruthy();
  await d.controller.request(); expect(d.controller.snapshot().native.enabled).toBe(true);
  expect(d.controller.snapshot().error).toBeNull(); expect(d.bridge.disable).not.toHaveBeenCalled(); d.controller.stop();
});
test('a native offline result retains pending checkoffs and publishes status distinctly from errors', async () => {
  const d = setup(); (d.bridge.connect as jest.Mock).mockResolvedValue(nativeState({ state: 'offline', pending_count: 2 }));
  d.controller.start(); await flush();
  expect(d.controller.snapshot().native).toMatchObject({ pending: 2, state: 'offline' });
  expect(d.controller.snapshot().error).toBeNull(); expect(d.bridge.disable).not.toHaveBeenCalled(); d.controller.stop();
});
test('development effect replay starts only one native request', async () => {
  const d = setup(); d.controller.start(); d.controller.stop(); d.controller.start(); await flush();
  expect(d.bridge.connect).toHaveBeenCalledTimes(1); d.controller.stop();
});
test('uses the latest committed token on a stable controller and refreshes changed settings', async () => {
  const d = setup(); d.controller.start(); await flush();
  d.controller.updateTokenGetter(async () => 'renewed'); await d.controller.request();
  expect(d.bridge.connect).toHaveBeenLastCalledWith(expect.any(String), 'renewed', false);
  const calls = (d.bridge.connect as jest.Mock).mock.calls.length;
  d.controller.updateSettings({ ...d.settings }); await flush(); expect(d.bridge.connect).toHaveBeenCalledTimes(calls);
  d.controller.updateSettings({ ...d.settings, week_start: 3, theme: ThemePalettes.green }); await flush();
  expect(JSON.parse((d.bridge.connect as jest.Mock).mock.calls.at(-1)[0])).toMatchObject({ week_start: 3, theme: ThemePalettes.green });
  d.controller.stop();
});
test('missing auth or mismatched scope cannot send native authority', async () => {
  const d = setup(); d.token.mockResolvedValue(null); d.controller.start(); await flush();
  expect(d.bridge.connect).not.toHaveBeenCalled(); expect(d.controller.snapshot().error).toMatch(/Sign in/);
  d.token.mockResolvedValue('restored'); d.controller.updateSettings({ ...d.settings, scope: 'stale' }); await flush();
  expect(d.bridge.connect).not.toHaveBeenCalled(); d.controller.stop();
});

test('reconnect waits for explicit action rather than repeated refreshes', async () => {
  const d = setup(); (d.bridge.status as jest.Mock).mockReturnValue(nativeState({ needs_reconnect: true }));
  d.controller.start(); await flush(); await d.controller.request();
  expect(d.bridge.connect).not.toHaveBeenCalled();
  await d.controller.request(true);
  expect(d.bridge.connect).toHaveBeenCalledTimes(1);
  d.controller.stop();
});
test('no configured native module is an available app fallback', async () => {
  const d = setup(); const controller = new WidgetController(d.scope, null, d.token);
  controller.updateSettings(d.settings); controller.start(); await flush(); await controller.request();
  expect(controller.snapshot().native.available).toBe(false);
  expect(d.token).not.toHaveBeenCalled(); controller.stop();
});
test('native status exposes only whitelisted page fields', () => {
  const parsed = parseWidgetStatus(nativeState({ config: { generation: 'not-page-data' }, pending_count: 2, snapshot: { generated_at: '2026-11-02T00:00:00Z' } }));
  expect(parsed.pending).toBe(2); expect(parsed.lastSync).toBe('2026-11-02T00:00:00Z');
  expect(parsed).not.toHaveProperty('config'); expect(parseWidgetStatus('{}').available).toBe(false);
});
