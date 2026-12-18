import { calendarAvailable, nativeCalendar, createNativeCalendarAdapter } from './native-adapter';
import { Platform } from 'react-native';
const mockModule = jest.fn(); let mockGo = false;
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockGo, requireOptionalNativeModule: (...args: unknown[]) => mockModule(...args) }));
const mockCalendars = jest.fn(); const mockPermission = jest.fn(); const mockGetCalendar = jest.fn(); const mockCreateCalendar = jest.fn();
const mockCalendarModule = {
  getCalendars: (...args: unknown[]) => mockCalendars(...args), getCalendarPermissions: (...args: unknown[]) => mockPermission(...args), requestCalendarPermissions: (...args: unknown[]) => mockPermission(...args),
  ExpoCalendar: { get: (...args: unknown[]) => mockGetCalendar(...args) }, createCalendar: (...args: unknown[]) => mockCreateCalendar(...args), EntityTypes: { EVENT: 'event' },
} as unknown as typeof import('expo-calendar');
const testCalendar = createNativeCalendarAdapter(async () => mockCalendarModule);
const original = Platform.OS;
beforeEach(() => { mockPermission.mockResolvedValue({ granted: true }); });
afterEach(() => { Platform.OS = original; mockGo = false; jest.clearAllMocks(); });
it('does not evaluate the unsupported binding in Expo Go or web', async () => {
  Platform.OS = 'ios'; mockGo = true; expect(calendarAvailable()).toBe(false); expect(mockModule).not.toHaveBeenCalled(); await expect(nativeCalendar.permission()).rejects.toThrow('installed');
  mockGo = false; Platform.OS = 'web'; expect(calendarAvailable()).toBe(false); expect(mockModule).not.toHaveBeenCalled();
});
it('requires the actual CalendarNext native binding, not just JavaScript exports', () => {
  Platform.OS = 'ios'; mockModule.mockReturnValue(null); expect(calendarAvailable()).toBe(false); mockModule.mockReturnValue({}); expect(calendarAvailable()).toBe(true); expect(mockModule).toHaveBeenCalledWith('CalendarNext');
});

it('retains native source IDs and excludes read-only calendars for account grouping', async () => {
  Platform.OS = 'ios'; mockModule.mockReturnValue({});
  mockCalendars.mockResolvedValue([{ id: 'home', title: 'Home', source: { id: 'icloud', name: 'iCloud', type: 'caldav' }, allowsModifications: true }, { id: 'readonly', title: 'Holidays', source: { id: 'subscription', name: 'Subscriptions' }, allowsModifications: false }]);
  await expect(testCalendar.destinations()).resolves.toEqual([{ id: 'home', title: 'Home', source: 'iCloud', sourceId: 'icloud', local: false }]);
});
it('creates in the selected source account instead of treating the representative calendar ID as a source', async () => {
  Platform.OS = 'ios'; mockModule.mockReturnValue({});
  mockGetCalendar.mockResolvedValue({ id: 'home', color: '#123456', source: { id: 'icloud', name: 'iCloud' } });
  mockCreateCalendar.mockResolvedValue({ id: 'created', title: 'Meal Planner', source: { id: 'icloud', name: 'iCloud', type: 'caldav' } });
  await testCalendar.createDestination('Meal Planner', 'home');
  expect(mockCreateCalendar).toHaveBeenCalledWith({ title: 'Meal Planner', entityType: 'event', sourceId: 'icloud', color: '#123456' });
});
it('requires full permission and identifies a real permission failure for settings guidance', async () => {
  Platform.OS = 'ios'; mockModule.mockReturnValue({}); mockPermission.mockResolvedValueOnce({ granted: false });
  await expect(testCalendar.permission()).rejects.toMatchObject({ name: 'CalendarPermissionError' });
  expect(mockPermission).toHaveBeenCalledWith(false);
});
