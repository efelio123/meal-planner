import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth, useSession } from '@clerk/expo';
import { AccountDeletionScreen } from './account-deletion-screen';
import { deletionApi, DeletionError, type DeletionPreview } from './api';
import { saveDeletionReceipt } from './receipt';
import { useHouseholdState } from '@/hooks/use-household-state';

jest.mock('@clerk/expo', () => ({ useAuth: jest.fn(), useSession: jest.fn() }));
jest.mock('@/hooks/use-household-state', () => ({ useHouseholdState: jest.fn() }));
jest.mock('@/components/screen', () => { const { View } = jest.requireActual('react-native'); return { Screen: ({ children }: { children: React.ReactNode }) => <View>{children}</View> }; });
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/features/catalog/choice-picker', () => ({ ChoicePicker: () => null }));
jest.mock('./receipt', () => ({ saveDeletionReceipt: jest.fn() }));
jest.mock('./api', () => ({ ...jest.requireActual('./api'), deletionApi: { preview: jest.fn(), confirm: jest.fn(), status: jest.fn() } }));
const preview: DeletionPreview = { actor_id: 'local-user', request_id: 'request', preview_token: 'signed', status_receipt: 'a'.repeat(64), email: 'person@example.test', households: [{ id: 'home', name: 'Home', is_active_member: true, delete_household: false, requires_successor: false, successors: [], contributions: { household_recipes: 1, catalog_items: 2, household_meal_plan_entries: 1, shopping_list_items: 1 }, dependent_meals: 1, dependent_shopping: 1, affected_recipes: 1, household_totals: null }] };
const accept = jest.fn(); const token = jest.fn().mockResolvedValue('session-token');
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useAuth).mockReturnValue({ userId: 'provider-user', sessionId: 'session', getToken: token } as unknown as ReturnType<typeof useAuth>);
  jest.mocked(useSession).mockReturnValue({ session: null } as unknown as ReturnType<typeof useSession>);
  jest.mocked(useHouseholdState).mockReturnValue({ me: { user: { id: 'local-user' } }, acceptAccountDeletion: accept } as unknown as ReturnType<typeof useHouseholdState>);
  jest.mocked(deletionApi.preview).mockResolvedValue(preview);
  jest.mocked(saveDeletionReceipt).mockResolvedValue(undefined);
  jest.mocked(deletionApi.confirm).mockResolvedValue({ state: 'completed', created_at: '', completed_at: '' });
  jest.mocked(deletionApi.status).mockRejectedValue(new Error('no receipt'));
});
afterEach(() => jest.restoreAllMocks());
async function openConfirm() {
  await render(<AccountDeletionScreen />);
  await waitFor(() => expect(screen.getByText('Account: person@example.test')).toBeTruthy());
  await fireEvent.press(screen.getByRole('checkbox', { name: 'I understand that deleting my account is permanent' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
}
it('Cancel is harmless and handoff remains independently unchecked', async () => {
  const alert = jest.spyOn(Alert, 'alert'); await openConfirm();
  expect(alert).toHaveBeenCalled(); expect(deletionApi.confirm).not.toHaveBeenCalled(); expect(saveDeletionReceipt).not.toHaveBeenCalled();
  expect(screen.getByRole('checkbox', { name: 'Leave my contributions with Home' }).props.accessibilityState.checked).toBe(false);
});
it('saves a recovery receipt before requesting irreversible deletion, then clears account navigation', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find(button => button.style === 'destructive')?.onPress?.(); });
  await openConfirm(); await waitFor(() => expect(accept).toHaveBeenCalledWith('provider-user', 'session'));
  expect(saveDeletionReceipt).toHaveBeenNthCalledWith(1, expect.objectContaining({ accepted: false, actorId: 'local-user' }));
  expect(jest.mocked(saveDeletionReceipt).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(deletionApi.confirm).mock.invocationCallOrder[0]);
  expect(deletionApi.confirm).toHaveBeenCalledWith(expect.any(Function), preview, [expect.objectContaining({ handoff: false })]);
});
it('recovers a lost acceptance response via its state-only receipt', async () => {
  jest.mocked(deletionApi.confirm).mockRejectedValue(new Error('connection lost'));
  jest.mocked(deletionApi.status).mockResolvedValue({ state: 'pending', created_at: '', completed_at: null });
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find(button => button.style === 'destructive')?.onPress?.(); });
  await openConfirm(); await waitFor(() => expect(accept).toHaveBeenCalled());
});
it('does not silently delete on a verification challenge', async () => {
  jest.mocked(deletionApi.confirm).mockRejectedValue(new DeletionError('ACCOUNT_REVERIFICATION_REQUIRED', 'Verify identity'));
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find(button => button.style === 'destructive')?.onPress?.(); });
  await openConfirm(); await waitFor(() => expect(screen.getByText('Verify your identity')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel verification' }));
  expect(accept).not.toHaveBeenCalled(); expect(deletionApi.confirm).toHaveBeenCalledTimes(1);
});
it('ignores a late deletion result after switching accounts', async () => {
  let complete!: (value: Awaited<ReturnType<typeof deletionApi.confirm>>) => void;
  jest.mocked(deletionApi.confirm).mockReturnValue(new Promise(resolve => { complete = resolve; }));
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find(button => button.style === 'destructive')?.onPress?.(); });
  await openConfirm(); await waitFor(() => expect(deletionApi.confirm).toHaveBeenCalledTimes(1));
  jest.mocked(useAuth).mockReturnValue({ userId: 'new-user', sessionId: 'new-session', getToken: token } as unknown as ReturnType<typeof useAuth>);
  await screen.rerender(<AccountDeletionScreen />);
  await act(async () => { complete({ state: 'completed', created_at: '', completed_at: '' }); });
  expect(accept).not.toHaveBeenCalled();
});

it('keeps the reviewed choices and session when recovery storage is unavailable before erasure', async () => {
  const message = 'We couldn’t start account deletion safely. Please try again later.';
  jest.mocked(deletionApi.confirm).mockRejectedValue(
    new DeletionError('ACCOUNT_DELETION_RECOVERY_UNAVAILABLE', message));
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(button => button.style === 'destructive')?.onPress?.();
  });
  await openConfirm();
  await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
  expect(accept).not.toHaveBeenCalled();
  expect(screen.getByRole('checkbox', { name: 'I understand that deleting my account is permanent' })
    .props.accessibilityState.checked).toBe(true);
  expect(deletionApi.preview).toHaveBeenCalledTimes(1);
});
