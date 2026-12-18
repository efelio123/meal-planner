import { useLayoutEffect } from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetController } from './controller';
import { notifyCalendarRefresh } from '@/lib/calendar-refresh-events';
import { act, render } from '@testing-library/react-native';
import { useAuth } from '@clerk/expo';
import { useHouseholdState } from '@/hooks/use-household-state';
import { nativeWidgets, widgetSessionKey, widgetScopeKey } from './native-adapter';
import { WidgetSessionFence, WidgetSyncProvider, useWidgets } from './widget-provider';
import { apiOrigin } from '@/auth-config';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/auth-config', () => ({ apiOrigin: 'https://fixture.invalid' }));
let mockItems: unknown[] = []; let mockWeekday = 1;
jest.mock('@/features/shopping-list/shopping-list-provider', () => ({ useShoppingList: () => ({ items: mockItems }) }));
jest.mock('@/features/meal-plan/use-planning-weekday', () => ({ usePlanningWeekday: () => ({ weekday: mockWeekday }) }));
jest.mock('@clerk/expo', () => ({ useAuth: jest.fn() }));
jest.mock('@/hooks/use-household-state', () => ({ useHouseholdState: jest.fn() }));
jest.mock('./native-adapter', () => {
  const actual = jest.requireActual('./native-adapter');
  const bridge = { verifySession: jest.fn(), activateScope: jest.fn(), status: jest.fn(), connect: jest.fn(), disable: jest.fn(), refresh: jest.fn() };
  return { ...actual, nativeWidgets: () => bridge };
});
const auth = jest.mocked(useAuth);
const household = jest.mocked(useHouseholdState);
const bridge = nativeWidgets()!;
beforeEach(() => {
  jest.clearAllMocks(); mockItems = []; mockWeekday = 1;
  jest.mocked(bridge.status).mockReturnValue(JSON.stringify({ available: true, enabled: false }));
  jest.mocked(bridge.connect).mockResolvedValue(JSON.stringify({ available: true, enabled: true }));
  auth.mockReturnValue({ isLoaded: true, isSignedIn: true, userId: 'actor', sessionId: 'session' } as ReturnType<typeof useAuth>);
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: 'home' }, me: { user: { id: 'local-user' } }, getToken: async () => 'fixture-token' } as ReturnType<typeof useHouseholdState>);
});
test('a household switch is fenced before app navigation finishes', async () => {
  const page = await render(<WidgetSessionFence />);
  const key = widgetSessionKey(apiOrigin, 'actor', 'session');
  expect(bridge.activateScope).toHaveBeenLastCalledWith(widgetScopeKey(key, 'local-user', 'home'));
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: 'next-home' }, me: { user: { id: 'local-user' } } } as ReturnType<typeof useHouseholdState>);
  await page.rerender(<WidgetSessionFence />);
  expect(bridge.activateScope).toHaveBeenLastCalledWith(widgetScopeKey(key, 'local-user', 'next-home'));
});
test('confirmed sign-out clears while initial auth loading preserves offline work', async () => {
  auth.mockReturnValue({ isLoaded: false } as ReturnType<typeof useAuth>);
  const page = await render(<WidgetSessionFence />);
  expect(bridge.verifySession).not.toHaveBeenCalled();
  auth.mockReturnValue({ isLoaded: true, isSignedIn: false } as ReturnType<typeof useAuth>);
  await page.rerender(<WidgetSessionFence />);
  expect(bridge.verifySession).toHaveBeenCalledWith(null);
});
test('a confirmed missing household clears; a transient API error preserves the same session', async () => {
  household.mockReturnValue({ destination: 'api-error' } as ReturnType<typeof useHouseholdState>);
  const page = await render(<WidgetSessionFence />);
  expect(bridge.activateScope).not.toHaveBeenCalled();
  household.mockReturnValue({ destination: 'create-or-join' } as ReturnType<typeof useHouseholdState>);
  await page.rerender(<WidgetSessionFence />);
  expect(bridge.activateScope).toHaveBeenCalledWith(null);
});

let observed: WidgetController | null = null;
function Probe() { const { controller } = useWidgets(); useLayoutEffect(() => { observed = controller; }, [controller]); return <Text>Ordinary app page</Text>; }
function Tree() { return <WidgetSyncProvider><Probe /></WidgetSyncProvider>; }
const flush = async () => { await act(async () => { for (let n = 0; n < 15; n++) await Promise.resolve(); }); };
test.each(['true', 'false', null])('auto-registers without Profile even with legacy preference %s', async (oldPreference) => {
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(oldPreference);
  await render(<Tree />); await flush();
  expect(bridge.connect).toHaveBeenCalledTimes(1); expect(bridge.connect).toHaveBeenCalledWith(expect.any(String), 'fixture-token', false);
  expect(AsyncStorage.getItem).not.toHaveBeenCalled(); expect(AsyncStorage.setItem).not.toHaveBeenCalled(); expect(bridge.disable).not.toHaveBeenCalled();
});
test('token renewal keeps the same controller and only real Shopping/settings changes publish again', async () => {
  const view = await render(<Tree />); await flush(); const first = observed;
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: 'home' }, me: { user: { id: 'local-user' } }, getToken: async () => 'renewed-token' } as ReturnType<typeof useHouseholdState>);
  await view.rerender(<Tree />); await flush();
  expect(observed).toBe(first); expect(bridge.connect).toHaveBeenCalledTimes(1);
  mockItems = ['changed']; await view.rerender(<Tree />); await flush();
  expect(bridge.connect).toHaveBeenLastCalledWith(expect.any(String), 'renewed-token', false);
  mockWeekday = 3; await view.rerender(<Tree />); await flush();
  expect(JSON.parse(jest.mocked(bridge.connect).mock.calls.at(-1)![0]).week_start).toBe(3);
});
test('a scope switch fences an in-flight credential before native registration', async () => {
  let resolve!: (token: string) => void;
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: 'home' }, me: { user: { id: 'local-user' } }, getToken: () => new Promise((done) => { resolve = done; }) } as ReturnType<typeof useHouseholdState>);
  const view = await render(<Tree />); await flush(); const first = observed;
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: 'next' }, me: { user: { id: 'local-user' } }, getToken: async () => 'new-household-token' } as ReturnType<typeof useHouseholdState>);
  await view.rerender(<Tree />); await flush();
  await act(async () => { resolve('stale-token'); }); await flush();
  expect(observed).not.toBe(first); expect(bridge.connect).toHaveBeenCalledTimes(1);
  expect(JSON.parse(jest.mocked(bridge.connect).mock.calls[0][0]).household_id).toBe('next');
});
test.each(['loading', 'signed-out', 'no-household'])('does not register in %s state', async (state) => {
  if (state === 'loading') auth.mockReturnValue({ isLoaded: false } as ReturnType<typeof useAuth>);
  if (state === 'signed-out') auth.mockReturnValue({ isLoaded: true, isSignedIn: false } as ReturnType<typeof useAuth>);
  if (state === 'no-household') household.mockReturnValue({ destination: 'create-or-join' } as ReturnType<typeof useHouseholdState>);
  await render(<Tree />); await flush(); expect(bridge.connect).not.toHaveBeenCalled();
});
test('refreshes on real foreground and relevant household signals, not inactive/active repeats', async () => {
  let activate!: (value: AppStateStatus) => void;
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => { activate = callback as typeof activate; return { remove: jest.fn() }; });
  try {
    await render(<Tree />); await flush();
    await act(() => { activate('inactive'); activate('active'); activate('active'); }); await flush(); expect(bridge.connect).toHaveBeenCalledTimes(1);
    await act(() => { activate('background'); activate('active'); }); await flush(); expect(bridge.connect).toHaveBeenCalledTimes(2);
    await act(() => { notifyCalendarRefresh('other'); }); await flush(); expect(bridge.connect).toHaveBeenCalledTimes(2);
    await act(() => { notifyCalendarRefresh('home'); }); await flush(); expect(bridge.connect).toHaveBeenCalledTimes(3);
  } finally { spy.mockRestore(); }
});
