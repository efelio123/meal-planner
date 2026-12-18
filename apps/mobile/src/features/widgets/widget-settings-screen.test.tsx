import { fireEvent, render, screen, act } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { WidgetSettingsScreen } from './widget-settings-screen';
import { useWidgets } from './widget-provider';
import { nativeWidgets, unavailableWidgets } from './native-adapter';
import type { WidgetController } from './controller';

jest.mock('./widget-provider', () => ({ useWidgets: jest.fn() }));
jest.mock('./native-adapter', () => ({ ...jest.requireActual('./native-adapter'), nativeWidgets: jest.fn() }));
jest.mock('@/hooks/use-household-state', () => ({ useHouseholdState: () => ({ selectedHousehold: { id: 'home', name: 'Test household' } }) }));
jest.mock('@/hooks/use-theme', () => ({ useTheme: () => jest.requireActual('@/constants/theme').ThemePalettes.apricot.light }));
const widgets = jest.mocked(useWidgets);
const request = jest.fn(async () => {}); const pin = jest.fn(() => true);
let state: ReturnType<typeof useWidgets>;
beforeEach(() => {
  jest.clearAllMocks();
  state = { controller: { request } as unknown as WidgetController, busy: false, error: null, native: { available: true, enabled: true, needsReconnect: false, pending: 0, state: '', lastSync: null } };
  widgets.mockImplementation(() => state);
  jest.mocked(nativeWidgets).mockReturnValue({ requestPin: pin } as unknown as ReturnType<typeof nativeWidgets>);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });
it('offers Refresh and Home Screen instructions with no app-level activation or off switch', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await render(<WidgetSettingsScreen />);
  expect(screen.queryByRole('button', { name: 'Enable widgets' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Turn off widgets' })).toBeNull();
  expect(screen.getByText(/open the widget picker and choose Meal Planner/)).toBeTruthy();
  expect(pin).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh widgets' })); expect(request).toHaveBeenCalledWith(false);
});
it('confirms pending work before replacing a connection, but ordinary refresh never needs that confirmation', async () => {
  state = { ...state, native: { ...state.native, needsReconnect: true, pending: 2 } };
  await render(<WidgetSettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Reconnect widgets' })); expect(request).not.toHaveBeenCalled();
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(() => { buttons?.find((button) => button.text === 'Continue')?.onPress?.(); });
  expect(request).toHaveBeenCalledWith(true);
});
it('preserves offline status and pending counts while allowing normal refresh', async () => {
  state = { ...state, native: { ...state.native, state: 'offline', pending: 3, lastSync: '2026-11-03T00:00:00Z' } };
  await render(<WidgetSettingsScreen />);
  expect(screen.getByText('3 checkoffs pending')).toBeTruthy(); expect(screen.getByText(/Pending checkoffs will retry/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh widgets' })); expect(request).toHaveBeenCalledWith(false); expect(Alert.alert).not.toHaveBeenCalled();
});
it('only requests Android widget placement after the explicit Add button is pressed', async () => {
  jest.replaceProperty(Platform, 'OS', 'android'); await render(<WidgetSettingsScreen />);
  expect(pin).not.toHaveBeenCalled(); await fireEvent.press(screen.getByRole('button', { name: 'Add a widget' })); expect(pin).toHaveBeenCalledTimes(1);
});
it('leaves unsupported builds usable and disables unavailable widget actions', async () => {
  state = { ...state, controller: null, native: unavailableWidgets };
  await render(<WidgetSettingsScreen />);
  expect(screen.getByText(/supports home-screen widgets/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh widgets' })); expect(request).not.toHaveBeenCalled();
});
