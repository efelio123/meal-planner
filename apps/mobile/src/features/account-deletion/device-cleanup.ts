import AsyncStorage from '@react-native-async-storage/async-storage';
import { calendarStore } from '@/features/calendar-sync/journal-store';
import { nativeWidgets } from '@/features/widgets/native-adapter';

/** No OS calendar-event deletion: only app-owned credentials/cache leave this device. */
export async function clearAccountDeviceData(actorId: string | undefined, householdIds: string[] = []) {
  nativeWidgets()?.verifySession(null);
  // Calendar storage is account-scoped; erase local copies after the user is fenced
  // out of navigation/controllers. Exported events remain in the OS calendar.
  if (!actorId) return;
  await AsyncStorage.removeItem(`meal-planner:planning-weekday:${actorId}`);
  const keys = await AsyncStorage.getAllKeys();
  const scopes = new Set([...keys.filter(key => key.startsWith(`calendar-v1.${encodeURIComponent(actorId)}.`)),
    ...householdIds.map(id => `calendar-v1.${encodeURIComponent(actorId)}.${encodeURIComponent(id)}`)]);
  for (const scope of scopes) await calendarStore.clear(scope);
}
