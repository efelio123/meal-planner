import * as SecureStore from 'expo-secure-store';
import { apiOrigin } from '@/auth-config';

const KEY = 'meal-planner-account-deletion-receipt-v1';
export type PendingDeletion = { origin: string; receipt: string; requestId: string; userId: string; sessionId: string; actorId: string; householdIds?: string[]; accepted: boolean };
let writes: Promise<unknown> = Promise.resolve();
export function saveDeletionReceipt(value: PendingDeletion) {
  const write = writes.catch(() => undefined).then(() => SecureStore.setItemAsync(KEY, JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }));
  writes = write; return write;
}
export async function loadDeletionReceipt(): Promise<PendingDeletion | null> {
  try {
    await writes.catch(() => undefined);
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PendingDeletion;
    return value.origin === apiOrigin && /^[a-f0-9]{64}$/u.test(value.receipt) && typeof value.requestId === 'string'
      && typeof value.userId === 'string' && typeof value.sessionId === 'string' && typeof value.actorId === 'string' && typeof value.accepted === 'boolean' && (value.householdIds === undefined || (Array.isArray(value.householdIds) && value.householdIds.every(id => typeof id === 'string'))) ? value : null;
  } catch { return null; }
}
export function clearDeletionReceipt() {
  const write = writes.catch(() => undefined).then(() => SecureStore.deleteItemAsync(KEY));
  writes = write; return write;
}
