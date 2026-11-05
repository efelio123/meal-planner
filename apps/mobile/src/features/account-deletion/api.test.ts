import { newChoices, readyToDelete, deletionApi, DeletionError, type DeletionPreview } from './api';
import { saveDeletionReceipt, loadDeletionReceipt } from './receipt';
import * as SecureStore from 'expo-secure-store';
import { apiOrigin } from '@/auth-config';

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn(), deleteItemAsync: jest.fn(), WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1 }));
const preview: DeletionPreview = { actor_id: 'local-user', request_id: 'request', preview_token: 'signed', status_receipt: 'a'.repeat(64), email: 'person@example.test', households: [{ id: 'home', name: 'Home', is_active_member: true, delete_household: false, requires_successor: true, successors: [{ id: 'member', name: 'Person' }], contributions: {}, dependent_meals: 0, dependent_shopping: 0, affected_recipes: 0, household_totals: null }] };
beforeEach(() => jest.clearAllMocks());
it('requires a real successor and independent permanent confirmation; handoff defaults off', () => {
  const choices = newChoices(preview);
  expect(choices[0].handoff).toBe(false);
  expect(readyToDelete(preview, choices, true)).toBe(false);
  choices[0].successor_membership_id = 'foreign-member'; expect(readyToDelete(preview, choices, true)).toBe(false);
  choices[0].successor_membership_id = 'member'; expect(readyToDelete(preview, choices, false)).toBe(false);
  expect(readyToDelete(preview, choices, true)).toBe(true);
});
it('persists only limited status recovery metadata in device-bound secure storage', async () => {
  const value = { origin: apiOrigin, receipt: 'a'.repeat(64), requestId: 'request', userId: 'provider-user', sessionId: 'session', actorId: 'local-user', accepted: false };
  await saveDeletionReceipt(value);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(JSON.stringify(value)); expect(await loadDeletionReceipt()).toEqual(value);
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(JSON.stringify({ ...value, origin: 'https://other.test' })); expect(await loadDeletionReceipt()).toBeNull();
});
it('retains server verification requirements and never sends a bearer for status', async () => {
  const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, json: async () => ({ detail: { code: 'ACCOUNT_REVERIFICATION_REQUIRED', message: 'Verify', level: 'second_factor' } }) } as Response);
  await expect(deletionApi.confirm(async () => 'token', preview, newChoices(preview))).rejects.toEqual(new DeletionError('ACCOUNT_REVERIFICATION_REQUIRED', 'Verify', 'second_factor'));
  request.mockResolvedValue({ ok: true, json: async () => ({ state: 'pending' }) } as Response);
  await deletionApi.status('a'.repeat(64));
  expect(request.mock.calls[1][1]?.headers).not.toHaveProperty('Authorization');
  expect(request.mock.calls[1][0]).not.toContain('a'.repeat(64)); request.mockRestore();
});
