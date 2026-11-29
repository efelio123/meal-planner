import { act, render } from '@testing-library/react-native';
import { useAuth } from '@clerk/expo';
import { AppState, Text, type AppStateStatus } from 'react-native';
import { useHouseholdState } from '@/hooks/use-household-state';
import { notifyCalendarRefresh } from '@/lib/calendar-refresh-events';
import { CalendarSyncProvider, useCalendarController } from './calendar-provider';
import type { GetToken } from '@/lib/api';

type Probe = { token: GetToken; identity: string; stop: jest.Mock; requestSync: jest.Mock };
const mockControllers: Probe[] = [];
jest.mock('@clerk/expo', () => ({ useAuth: jest.fn() }));
jest.mock('@/hooks/use-household-state', () => ({ useHouseholdState: jest.fn() }));
jest.mock('./controller', () => ({ CalendarController: class {
  identity: string; adapter = { available: () => true }; start = jest.fn(); stop = jest.fn(); requestSync = jest.fn();
  token: GetToken;
  constructor(_actor: string, _home: string, getToken: GetToken) { this.token = getToken; this.identity = 'controller-' + mockControllers.length; mockControllers.push(this); }
  updateTokenGetter(getToken: GetToken) { this.token = getToken; }
} }));
const auth = jest.mocked(useAuth); const household = jest.mocked(useHouseholdState);
let active: (state: AppStateStatus) => void;
function setHousehold(getToken: GetToken, home = 'home') {
  household.mockReturnValue({ destination: 'app', selectedHousehold: { id: home }, me: { user: { id: 'actor' } }, getToken } as ReturnType<typeof useHouseholdState>);
}
function Child() { return <Text>{useCalendarController()?.identity ?? 'none'}</Text>; }
function Tree() { return <CalendarSyncProvider><Child /></CalendarSyncProvider>; }
beforeEach(() => {
  mockControllers.length = 0;
  auth.mockReturnValue({ userId: 'user', sessionId: 'session', isSignedIn: true } as ReturnType<typeof useAuth>);
  setHousehold(async () => 'original-token');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => { active = callback as (state: AppStateStatus) => void; return { remove: jest.fn() }; });
});
afterEach(() => { jest.restoreAllMocks(); });
it('keeps the same controller during token-getter renewal while using the newest credential', async () => {
  const view = await render(<Tree />); const first = mockControllers[0];
  expect(await first.token()).toBe('original-token'); expect(first.requestSync).toHaveBeenCalledTimes(1);
  const latest = jest.fn(async () => 'renewed-token'); setHousehold(latest); await view.rerender(<Tree />);
  expect(mockControllers).toHaveLength(1); expect(first.stop).not.toHaveBeenCalled(); expect(first.requestSync).toHaveBeenCalledTimes(1);
  expect(await first.token()).toBe('renewed-token'); expect(latest).toHaveBeenCalledTimes(1);
});
it('still syncs for app foregrounding and relevant meal changes, without responding to other households', async () => {
  await render(<Tree />); const first = mockControllers[0];
  await act(() => { active('active'); active('inactive'); active('active'); active('background'); active('active'); active('active'); notifyCalendarRefresh('home'); notifyCalendarRefresh('different'); });
  expect(first.requestSync).toHaveBeenCalledTimes(3);
});
it('replaces and stops the old controller for a real household/session scope change', async () => {
  const view = await render(<Tree />); const first = mockControllers[0];
  setHousehold(async () => 'other-household-token', 'other'); await view.rerender(<Tree />);
  expect(first.stop).toHaveBeenCalledTimes(1);
  expect(mockControllers).toHaveLength(2); expect(await mockControllers[1].token()).toBe('other-household-token');
});
it('does not schedule 30-second or one-minute refreshes', async () => {
  jest.useFakeTimers();
  try {
    const view = await render(<Tree />); const first = mockControllers[0];
    await act(() => { jest.advanceTimersByTime(120000); }); expect(first.requestSync).toHaveBeenCalledTimes(1);
    await view.unmount();
  } finally { jest.useRealTimers(); }
});
