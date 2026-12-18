import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { CalendarSyncScreen } from './calendar-screen';
import type { CalendarController } from './controller';
import type { CalendarJournal, CalendarStatus, NativeDestination } from './types';

type State = ReturnType<CalendarController['snapshot']>;
let mockState: State;
let mockController: CalendarController;
const listeners = new Set<() => void>();
const mockGetToken = async () => 'fixture';
const destinations: NativeDestination[] = [
  { id: 'home', title: 'Home', source: 'iCloud', sourceId: 'icloud', local: false },
  { id: 'family', title: 'Family', source: 'iCloud', sourceId: 'icloud', local: false },
];
const journal: CalendarJournal = { version: 1, bindingId: 'binding', calendarId: 'created', calendarTitle: 'Meal Planner test', mappings: {}, recoveryConfirmed: false };
const status: CalendarStatus = { manager_membership_id: 'manager', manager_name: 'Fixture', is_manager: true, enabled: false, revision: 1, binding_id: 'binding', writer_linked: false, recovery_required: false, writer_label: null, writer_id: null, run_pending: false, last_success_at: null, time_zone: 'America/Phoenix', breakfast_time: '08:00', lunch_time: '12:00', dinner_time: '18:00', duration_minutes: 60 };
function publish(value: Partial<State>) { mockState = { ...mockState, ...value }; listeners.forEach((listener) => listener()); }
jest.mock('./calendar-provider', () => ({ useCalendarController: () => mockController }));
jest.mock('@/lib/api', () => ({ api: { householdMembers: jest.fn(async () => ({ members: [] })) } }));
jest.mock('@/hooks/use-household-state', () => ({ useHouseholdState: () => ({ selectedHousehold: { id: 'home', name: 'Fixture household', role: 'owner', time_zone: 'America/Phoenix' }, getToken: mockGetToken }) }));
jest.mock('@/hooks/use-theme', () => ({ useTheme: () => { const registry = jest.requireActual('@/constants/theme'); return registry.ThemePalettes[registry.DEFAULT_THEME_ID].light; } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/native-sheets/native-sheet-context', () => ({ useNativeSheetFlow: () => ({ scope: 'fixture', present: jest.fn() }) }));
jest.mock('@/components/screen', () => ({ Screen: ({ children, footer, ...props }: { footer?: React.ReactNode; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => Promise<void> }) => { const React = jest.requireActual('react'); const { View } = jest.requireActual('react-native'); return React.createElement(View, { ...props, testID: 'calendar-frame' }, children, footer); } }));
jest.mock('@/components/themed-controls', () => {
  const React = jest.requireActual('react'); const { Pressable, Text } = jest.requireActual('react-native');
  const button = (secondary: boolean) => function MockButton({ title, onPress, disabled, accessibilityLabel }: { title: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }) { return React.createElement(Pressable, { testID: secondary ? 'calendar-secondary' : title === 'Transfer calendar management' ? 'calendar-admin' : 'calendar-primary', accessibilityRole: 'button', accessibilityLabel: accessibilityLabel ?? title, onPress, disabled }, React.createElement(Text, null, title)); };
  return { PrimaryButton: button(false), SecondaryButton: button(true) };
});
jest.mock('@/features/catalog/choice-picker', () => ({ ChoicePicker: ({ label, choices, onSelect }: { label: string; choices: { id: string; label: string }[]; onSelect: (id: string) => void }) => {
  const React = jest.requireActual('react'); const { View, Text, Pressable } = jest.requireActual('react-native');
  return React.createElement(View, null, React.createElement(Text, null, label), ...choices.map((choice) => React.createElement(Pressable, { key: choice.id, accessibilityRole: 'button', accessibilityLabel: label + ': ' + choice.label, onPress: () => onSelect(choice.id) }, React.createElement(Text, null, choice.label))));
} }));
beforeEach(() => {
  listeners.clear();
  mockState = { status: { ...status }, journal: null, linkedHere: false, writerHere: false, busy: false, error: null, permissionDenied: false, setupFeedback: null };
  mockController = { identity: 'fixture', snapshot: () => mockState, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    adapter: { available: () => true }, refresh: jest.fn(async () => {}), destinations: jest.fn(async () => destinations),
    initialSetup: jest.fn(async (action: () => Promise<unknown>) => { publish({ setupFeedback: 'working' }); try { await action(); publish({ setupFeedback: 'success' }); } catch (error) { publish({ setupFeedback: 'error', error: (error as Error).message }); throw error; } }),
    retryInitialSetup: jest.fn(async () => {}), dismissSetupFeedback: jest.fn(() => publish({ setupFeedback: null })),
    connect: jest.fn(async () => {}), saveSettings: jest.fn(async () => {}), syncNow: jest.fn(async () => {}), disconnect: jest.fn(async () => {}), transfer: jest.fn(async () => {}) } as unknown as CalendarController;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });
async function prepare() { await fireEvent.press(screen.getByRole('button', { name: /Set up calendar sync|Continue calendar setup|Reconnect on this phone/u })); await screen.findByText('Choose a destination'); }
it('shows one iCloud creation summary rather than repeating every calendar as an account', async () => {
  await render(<CalendarSyncScreen />); await prepare();
  expect(screen.getByText('Create in iCloud')).toBeTruthy(); expect(screen.queryByText('Create in account')).toBeNull();
  expect(screen.getByRole('button', { name: 'Calendar: Home · iCloud' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Calendar: Family · iCloud' })).toBeTruthy();
  expect(screen.getAllByTestId('calendar-primary')).toHaveLength(1);
});
it('shows one choice per actual source when multiple accounts are available', async () => {
  (mockController.destinations as jest.Mock).mockResolvedValue([...destinations, { id: 'work', title: 'Work', source: 'Work account', sourceId: 'exchange', local: false }]);
  await render(<CalendarSyncScreen />); await prepare();
  expect(screen.getByRole('button', { name: 'Create in account: iCloud' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Create in account: Work account' })).toBeTruthy();
});
it('replaces a failed setup form with one same-phone finish action while preserving its calendar', async () => {
  (mockController.connect as jest.Mock).mockImplementation(async () => {
    publish({ linkedHere: true, writerHere: true, journal, status: { ...status, revision: 2, writer_linked: true, writer_id: 'device' } });
    throw new Error('Configuration could not be saved');
  });
  await render(<CalendarSyncScreen />); await prepare(); await fireEvent.press(screen.getByRole('button', { name: 'Enable sync' }));
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(async () => { buttons?.find((button) => button.text === 'Enable sync')?.onPress?.(); });
  await fireEvent.press(await screen.findByRole('button', { name: 'Close' }));
  await screen.findByRole('button', { name: 'Finish calendar setup' });
  expect(screen.queryByText('Choose a destination')).toBeNull(); expect(screen.queryByRole('button', { name: 'Enable sync' })).toBeNull();
  expect(screen.getAllByTestId('calendar-primary')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Open phone settings' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish calendar setup' }));
  await waitFor(() => expect(mockController.saveSettings).toHaveBeenCalledWith({ breakfast_time: '08:00', lunch_time: '12:00', dinner_time: '18:00', duration_minutes: 60 }));
  expect(mockController.connect).toHaveBeenCalledTimes(1);
});
it('shows Resume for unfinished work instead of enabling or replacing the connection', async () => {
  mockState = { ...mockState, linkedHere: true, writerHere: true, journal: { ...journal, runId: 'unfinished', pendingCreate: 'meal' }, status: { ...status, writer_linked: true, run_pending: true } };
  await render(<CalendarSyncScreen />); await fireEvent.press(screen.getByRole('button', { name: 'Resume calendar sync' }));
  expect(mockController.syncNow).toHaveBeenCalledTimes(1); expect(mockController.saveSettings).not.toHaveBeenCalled(); expect(mockController.connect).not.toHaveBeenCalled();
});
it.each([true, false])('uses accurate same-phone/replacement copy when writerHere=%s', async (writerHere) => {
  mockState = { ...mockState, writerHere, status: { ...status, writer_linked: true, writer_id: 'device' } };
  await render(<CalendarSyncScreen />); await prepare(); await fireEvent.press(screen.getByRole('button', { name: 'Enable sync' }));
  const [title, message] = jest.mocked(Alert.alert).mock.calls.at(-1)!;
  expect(title).toBe(writerHere ? 'Recover calendar connection?' : 'Replace the syncing phone?');
  expect(message?.includes('previous phone')).toBe(!writerHere);
});
it('offers phone settings for a real permission error, not a saved-connection conflict', async () => {
  mockState = { ...mockState, error: 'A connection needs recovery' }; await render(<CalendarSyncScreen />);
  expect(screen.queryByRole('button', { name: 'Open phone settings' })).toBeNull();
  await act(() => publish({ permissionDenied: true, error: 'Full calendar access is needed' }));
  expect(screen.getByRole('button', { name: 'Open phone settings' })).toBeTruthy();
});

it('uses the shared secondary button for cancel, sync, retry and disconnect actions', async () => {
  const view = await render(<CalendarSyncScreen />); await prepare();
  expect(screen.getByRole('button', { name: 'Cancel setup' }).props.testID).toBe('calendar-secondary');
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel setup' })); expect(screen.queryByText('Choose a destination')).toBeNull();
  await act(() => publish({ linkedHere: true, writerHere: true, journal, status: { ...status, enabled: true }, error: 'Connection interrupted' }));
  for (const title of ['Sync now / Retry', 'Disconnect or change calendar', 'Retry status']) expect(screen.getByRole('button', { name: title }).props.testID).toBe('calendar-secondary');
  await fireEvent.press(screen.getByRole('button', { name: 'Disconnect or change calendar' }));
  expect(mockController.disconnect).not.toHaveBeenCalled();
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(async () => { buttons?.find((button) => button.text === 'Keep calendar events')?.onPress?.(); });
  expect(mockController.disconnect).toHaveBeenCalledWith(false);
  await view.unmount();
});
it('does not animate pull-to-refresh for automatic work, but does for an explicit pull', async () => {
  await render(<CalendarSyncScreen />);
  await act(() => publish({ busy: true })); expect(screen.getByTestId('calendar-frame').props.refreshing).toBe(false);
  await act(() => publish({ busy: false }));
  let finish!: () => void;
  (mockController.syncNow as jest.Mock).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  await act(() => { void screen.getByTestId('calendar-frame').props.onRefresh(); });
  expect(screen.getByTestId('calendar-frame').props.refreshing).toBe(true);
  await act(async () => { finish(); }); expect(screen.getByTestId('calendar-frame').props.refreshing).toBe(false);
});

it('shows setup progress and success only for confirmed setup, retaining its result across navigation', async () => {
  const view = await render(<CalendarSyncScreen />); await prepare();
  let finish!: () => void;
  (mockController.connect as jest.Mock).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  await fireEvent.press(screen.getByRole('button', { name: 'Enable sync' }));
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(() => { buttons?.find((button) => button.text === 'Enable sync')?.onPress?.(); });
  expect(screen.getByLabelText('Calendar setup in progress')).toBeTruthy();
  expect(screen.queryByText('Calendar synced successfully')).toBeNull();
  await view.unmount(); await act(async () => { finish(); });
  await render(<CalendarSyncScreen />);
  expect(screen.getByText('Calendar synced successfully')).toBeTruthy();
  expect(mockController.connect).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByText('Calendar synced successfully')).toBeNull();
});
it('keeps automatic work quiet and offers explicit retry after a failed initial sync', async () => {
  await render(<CalendarSyncScreen />);
  await act(() => publish({ busy: true }));
  expect(screen.queryByText('Working on calendar sync…')).toBeNull();
  await act(() => publish({ busy: false })); await prepare();
  (mockController.connect as jest.Mock).mockRejectedValueOnce(new Error('Provider is offline'));
  await fireEvent.press(screen.getByRole('button', { name: 'Enable sync' }));
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(async () => { buttons?.find((button) => button.text === 'Enable sync')?.onPress?.(); });
  expect(screen.queryByText('Calendar synced successfully')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry calendar setup' })); expect(mockController.retryInitialSetup).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Close' })); expect(screen.queryByText('Calendar setup needs attention')).toBeNull();
});
