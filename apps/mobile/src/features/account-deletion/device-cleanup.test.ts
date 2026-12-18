import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearAccountDeviceData } from './device-cleanup';
import { calendarStore } from '@/features/calendar-sync/journal-store';
import { nativeWidgets } from '@/features/widgets/native-adapter';
jest.mock('@react-native-async-storage/async-storage', () => ({ getAllKeys: jest.fn(), removeItem: jest.fn() }));
jest.mock('@/features/calendar-sync/journal-store', () => ({ calendarStore: { clear: jest.fn() } }));
jest.mock('@/features/widgets/native-adapter', () => ({ nativeWidgets: jest.fn() }));
it('clears only this account calendar credentials/cache plus widget authority without deleting events', async () => {
  const verifySession = jest.fn(); jest.mocked(nativeWidgets).mockReturnValue({ verifySession } as unknown as NonNullable<ReturnType<typeof nativeWidgets>>);
  jest.mocked(AsyncStorage.getAllKeys).mockResolvedValue(['calendar-v1.user.home', 'calendar-v1.other.home', 'unrelated']);
  await clearAccountDeviceData('user');
  expect(verifySession).toHaveBeenCalledWith(null);
  expect(calendarStore.clear).toHaveBeenCalledTimes(1); expect(calendarStore.clear).toHaveBeenCalledWith('calendar-v1.user.home');
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith('meal-planner:planning-weekday:user');
});

it('also clears a credential created before its journal was saved', async () => {
  jest.clearAllMocks(); jest.mocked(nativeWidgets).mockReturnValue(null);
  jest.mocked(AsyncStorage.getAllKeys).mockResolvedValue([]);
  await clearAccountDeviceData('user', ['unfinished-home']);
  expect(calendarStore.clear).toHaveBeenCalledWith('calendar-v1.user.unfinished-home');
});
