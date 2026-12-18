import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAuth, useClerk } from '@clerk/expo';

import { HouseholdStateProvider, useHouseholdState } from '@/hooks/use-household-state';
import { api } from '@/lib/api';
import { loadDeletionReceipt } from '@/features/account-deletion/receipt';
import { clearAccountDeviceData } from '@/features/account-deletion/device-cleanup';
jest.mock('@/features/account-deletion/receipt', () => ({ loadDeletionReceipt: jest.fn().mockResolvedValue(null), clearDeletionReceipt: jest.fn() }));
jest.mock('@/features/account-deletion/device-cleanup', () => ({ clearAccountDeviceData: jest.fn().mockResolvedValue(undefined) }));

jest.mock('@clerk/expo', () => ({ useAuth: jest.fn(), useClerk: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(), removeItem: jest.fn(), setItem: jest.fn(),
}));
jest.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {
    readonly status: number;
    readonly code?: string;
    constructor(...parameters: [number, string, string?]) {
      super(parameters[1]);
      this.status = parameters[0];
      this.code = parameters[2];
    }
  },
  api: { me: jest.fn(), household: jest.fn() },
}));

const getToken = jest.fn().mockResolvedValue('session-token');
const mockedUseAuth = jest.mocked(useAuth);
const mockedUseClerk = jest.mocked(useClerk);
const mockedStorage = jest.mocked(AsyncStorage);
const mockedMe = jest.mocked(api.me);
const householdA = { id: 'household-a', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' as const };
const householdB = { id: 'household-b', name: 'Cabin', time_zone: 'America/Phoenix', role: 'member' as const };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function meWithBothHouseholds() {
  return {
    user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
    households: [householdA, householdB],
  };
}

describe('household selection state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: true, userId: 'user', sessionId: 'session-a' } as unknown as ReturnType<typeof useAuth>);
    mockedUseClerk.mockReturnValue({ signOut: jest.fn().mockResolvedValue(undefined) } as unknown as ReturnType<typeof useClerk>);
    mockedStorage.getItem.mockResolvedValue(null);
    mockedStorage.removeItem.mockResolvedValue();
    mockedStorage.setItem.mockResolvedValue();
  });

  it('sends a user with no households to create-or-join onboarding', async () => {
    mockedMe.mockResolvedValue({ user: { id: 'user', email: 'person@example.test', display_name: 'Person' }, households: [] });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('create-or-join'));
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('meal-planner:selected-household-id');
  });

  it('automatically stores the sole API-authorized household', async () => {
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('app'));
    expect(mockedStorage.setItem).toHaveBeenCalledWith('meal-planner:selected-household-id', 'household');
  });

  it('keeps the validated signed-in navigator mounted while refreshing the same session', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('app'));

    const pendingRefresh = deferred<Awaited<ReturnType<typeof api.me>>>();
    mockedMe.mockReturnValueOnce(pendingRefresh.promise);
    let refreshing!: Promise<unknown>;
    await act(async () => { refreshing = result.current.refresh(); await Promise.resolve(); });

    expect(result.current.destination).toBe('app');
    expect(result.current.selectedHousehold?.id).toBe('household-a');
    expect(result.current.me?.user.id).toBe('user');

    pendingRefresh.resolve({
      user: { id: 'user', email: 'person@example.test', display_name: 'Updated Person' },
      households: [householdA, householdB],
    });
    await act(async () => { await refreshing; });

    expect(result.current.destination).toBe('app');
    expect(result.current.me?.user.display_name).toBe('Updated Person');
  });

  it('keeps the existing app usable after a same-session refresh failure', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('app'));
    mockedMe.mockRejectedValueOnce(new Error('network unavailable'));

    await act(async () => { await result.current.refresh(); });

    expect(result.current.destination).toBe('app');
    expect(result.current.selectedHousehold?.id).toBe('household-a');
    expect(result.current.me?.user.id).toBe('user');
  });

  it('routes a validated account with a missing name to completion and clears household data', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValueOnce(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('app'));
    const { ApiError } = jest.requireMock('@/lib/api') as { ApiError: new (status: number, message: string, code?: string) => Error };
    mockedMe.mockRejectedValueOnce(new ApiError(409, 'Add a display name to continue.', 'DISPLAY_NAME_REQUIRED'));

    await act(async () => { await result.current.refresh(); });

    expect(result.current.destination).toBe('complete-profile');
    expect(result.current.me).toBeNull();
    expect(result.current.households).toEqual([]);
    expect(result.current.selectedHousehold).toBeNull();
  });

  it('keeps profile completion mounted through a failed refresh and allows a later refresh to finish', async () => {
    const { ApiError } = jest.requireMock('@/lib/api') as { ApiError: new (status: number, message: string, code?: string) => Error };
    mockedMe.mockRejectedValueOnce(new ApiError(409, 'Add a display name to continue.', 'DISPLAY_NAME_REQUIRED'));
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('complete-profile'));

    const pendingRefresh = deferred<Awaited<ReturnType<typeof api.me>>>();
    mockedMe.mockReturnValueOnce(pendingRefresh.promise);
    let refresh!: ReturnType<typeof result.current.refresh>;
    await act(async () => { refresh = result.current.refresh(); await Promise.resolve(); });
    expect(result.current.destination).toBe('complete-profile');

    pendingRefresh.reject(new Error('network unavailable'));
    await act(async () => { await refresh; });
    expect(result.current.destination).toBe('complete-profile');

    mockedMe.mockResolvedValueOnce({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [],
    });
    await act(async () => { await result.current.refresh(); });
    expect(result.current.destination).toBe('create-or-join');
  });

  it('resolves the requested household from current membership and rejects duplicate switch attempts synchronously', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-a'));

    const pendingStorage = deferred<void>();
    mockedStorage.setItem.mockReturnValueOnce(pendingStorage.promise);
    let first!: ReturnType<typeof result.current.select>;
    let duplicate!: ReturnType<typeof result.current.select>;
    await act(async () => {
      first = result.current.select('household-b');
      duplicate = result.current.select('household-b');
      await Promise.resolve();
    });

    await expect(duplicate).resolves.toEqual({ status: 'cancelled', reason: 'busy' });
    expect(mockedStorage.setItem).toHaveBeenCalledTimes(1);
    expect(result.current.isSwitchingHousehold).toBe(true);
    pendingStorage.resolve();
    await act(async () => { await expect(first).resolves.toMatchObject({ status: 'selected', household: householdB }); });
    expect(result.current.selectedHousehold?.id).toBe('household-b');
    expect(result.current.isSwitchingHousehold).toBe(false);
  });

  it('compensates a late preference write when a newer refresh replaces membership state', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-a'));

    const pendingStorage = deferred<void>();
    mockedStorage.setItem.mockReturnValueOnce(pendingStorage.promise);
    let selection!: ReturnType<typeof result.current.select>;
    await act(async () => { selection = result.current.select('household-b'); await Promise.resolve(); });
    await waitFor(() => expect(mockedStorage.setItem).toHaveBeenCalledTimes(1));

    mockedMe.mockResolvedValueOnce({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [householdA],
    });
    let refresh!: Promise<unknown>;
    await act(async () => { refresh = result.current.refresh(); await Promise.resolve(); });
    pendingStorage.resolve();
    await act(async () => { await refresh; await selection; });

    await expect(selection).resolves.toEqual({ status: 'cancelled', reason: 'stale' });
    expect(result.current.selectedHousehold?.id).toBe('household-a');
    expect(result.current.households.map(({ id }) => id)).toEqual(['household-a']);
    expect(mockedStorage.setItem).toHaveBeenLastCalledWith('meal-planner:selected-household-id', 'household-a');
  });

  it('does not persist a household switch after sign-out starts while its storage write is pending', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-a'));

    const pendingStorage = deferred<void>();
    mockedStorage.setItem.mockReturnValueOnce(pendingStorage.promise);
    let selection!: ReturnType<typeof result.current.select>;
    await act(async () => { selection = result.current.select('household-b'); await Promise.resolve(); });
    await waitFor(() => expect(mockedStorage.setItem).toHaveBeenCalledTimes(1));
    let signOut!: Promise<void>;
    await act(async () => { signOut = result.current.signOut(); await Promise.resolve(); });
    pendingStorage.resolve();
    await act(async () => { await signOut; await selection; });

    await expect(selection).resolves.toEqual({ status: 'cancelled', reason: 'stale' });
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.destination).toBe('signed-out');
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('meal-planner:selected-household-id');
  });

  it('invalidates a pending switch when the authenticated Clerk session changes', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result, rerender } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-a'));

    const pendingStorage = deferred<void>();
    mockedStorage.setItem.mockReturnValueOnce(pendingStorage.promise);
    let selection!: ReturnType<typeof result.current.select>;
    await act(async () => { selection = result.current.select('household-b'); await Promise.resolve(); });
    await waitFor(() => expect(mockedStorage.setItem).toHaveBeenCalledTimes(1));

    mockedMe.mockResolvedValueOnce({
      user: { id: 'user-b', email: 'other@example.test', display_name: 'Other Person' },
      households: [householdB],
    });
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: true, userId: 'user-b', sessionId: 'session-b' } as unknown as ReturnType<typeof useAuth>);
    await act(async () => { rerender(undefined); await Promise.resolve(); });
    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(2));
    pendingStorage.resolve();
    await act(async () => { await selection; });

    await expect(selection).resolves.toEqual({ status: 'cancelled', reason: 'stale' });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-b'));
    expect(result.current.me?.user.id).toBe('user-b');
  });

  it('clears account A immediately and exposes account B only after B is validated', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValueOnce(meWithBothHouseholds());
    const { result, rerender } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.me?.user.id).toBe('user'));
    expect(result.current.selectedHousehold?.id).toBe('household-a');

    const pendingB = deferred<Awaited<ReturnType<typeof api.me>>>();
    mockedMe.mockReturnValueOnce(pendingB.promise);
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: true, userId: 'user-b', sessionId: 'session-b' } as unknown as ReturnType<typeof useAuth>);
    await act(async () => { rerender(undefined); await Promise.resolve(); });
    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(2));

    expect(result.current.me).toBeNull();
    expect(result.current.households).toEqual([]);
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.destination).toBe('loading');
    const writesBeforeSelection = mockedStorage.setItem.mock.calls.length;
    await expect(result.current.select('household-a')).resolves.toEqual({ status: 'cancelled', reason: 'refreshing' });
    expect(mockedStorage.setItem).toHaveBeenCalledTimes(writesBeforeSelection);

    await act(async () => {
      pendingB.resolve({
        user: { id: 'user-b', email: 'b@example.test', display_name: 'Person B' },
        households: [householdB],
      });
    });

    await waitFor(() => expect(result.current.me?.user.id).toBe('user-b'));
    expect(result.current.me?.user.email).toBe('b@example.test');
    expect(result.current.households).toEqual([householdB]);
    expect(result.current.households).not.toContain(householdA);
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-b'));
    expect(result.current.destination).toBe('app');
  });

  it('keeps account A cleared and prevents its household selection when account B loading fails', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValueOnce(meWithBothHouseholds());
    const { result, rerender } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.me?.user.id).toBe('user'));
    expect(result.current.selectedHousehold?.id).toBe('household-a');

    const pendingB = deferred<Awaited<ReturnType<typeof api.me>>>();
    mockedMe.mockReturnValueOnce(pendingB.promise);
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: true, userId: 'user-b', sessionId: 'session-b' } as unknown as ReturnType<typeof useAuth>);
    await act(async () => { rerender(undefined); await Promise.resolve(); });
    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(2));

    expect(result.current.me).toBeNull();
    expect(result.current.households).toEqual([]);
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.destination).toBe('loading');
    await act(async () => { pendingB.reject(new Error('network unavailable')); });

    await waitFor(() => expect(result.current.destination).toBe('api-error'));
    expect(result.current.me).toBeNull();
    expect(result.current.households).toEqual([]);
    expect(result.current.selectedHousehold).toBeNull();
    await expect(result.current.select('household-a')).resolves.toEqual({ status: 'cancelled', reason: 'refreshing' });
  });

  it('keeps the previous active household when preference persistence fails', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a');
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.selectedHousehold?.id).toBe('household-a'));
    mockedStorage.setItem.mockRejectedValueOnce(new Error('storage unavailable'));

    await act(async () => {
      await expect(result.current.select('household-b')).resolves.toEqual({ status: 'failed', reason: 'storage' });
    });
    expect(result.current.selectedHousehold?.id).toBe('household-a');
  });

  it('requires a selection when multiple households have no stored choice', async () => {
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [
        { id: 'first', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' },
        { id: 'second', name: 'Cabin', time_zone: 'America/Phoenix', role: 'member' },
      ],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('select-household'));
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('meal-planner:selected-household-id');
  });

  it('clears a stale stored household before requiring a new selection', async () => {
    mockedStorage.getItem.mockResolvedValue('removed-household');
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [
        { id: 'first', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' },
        { id: 'second', name: 'Cabin', time_zone: 'America/Phoenix', role: 'member' },
      ],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('select-household'));
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('meal-planner:selected-household-id');
  });

  it('keeps a Clerk-signed-in user in an API-error state and retries', async () => {
    mockedMe
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce({ user: { id: 'user', email: 'person@example.test', display_name: 'Person' }, households: [] });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('api-error'));
    await act(async () => { await result.current.refresh(); });
    await waitFor(() => expect(result.current.destination).toBe('create-or-join'));
    expect(mockedMe).toHaveBeenCalledTimes(2);
  });

  it('signs out through Clerk and clears the selected household locally', async () => {
    const clerkSignOut = jest.fn().mockResolvedValue(undefined);
    mockedUseClerk.mockReturnValue({ signOut: clerkSignOut } as unknown as ReturnType<typeof useClerk>);
    mockedStorage.getItem.mockResolvedValue('household');
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('app'));
    await act(async () => { await result.current.signOut(); });

    expect(clerkSignOut).toHaveBeenCalledTimes(1);
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('meal-planner:selected-household-id');
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.signOutError).toBeNull();
  });

  it('retains the active state and exposes a safe error when Clerk sign-out fails', async () => {
    const clerkSignOut = jest.fn().mockRejectedValue(new Error('network unavailable'));
    mockedUseClerk.mockReturnValue({ signOut: clerkSignOut } as unknown as ReturnType<typeof useClerk>);
    mockedStorage.getItem.mockResolvedValue('household');
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('app'));
    await act(async () => { await result.current.signOut(); });

    expect(mockedStorage.removeItem).not.toHaveBeenCalled();
    expect(result.current.selectedHousehold?.id).toBe('household');
    expect(result.current.signOutError).toBe('We couldn’t sign you out. Please try again.');
  });

  it('clears in-memory state when local preference cleanup fails after Clerk sign-out', async () => {
    const clerkSignOut = jest.fn().mockResolvedValue(undefined);
    mockedUseClerk.mockReturnValue({ signOut: clerkSignOut } as unknown as ReturnType<typeof useClerk>);
    mockedStorage.getItem.mockResolvedValue('household');
    mockedStorage.removeItem.mockRejectedValue(new Error('storage unavailable'));
    mockedMe.mockResolvedValue({
      user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
      households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
    });
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(result.current.destination).toBe('app'));
    await act(async () => { await result.current.signOut(); });

    expect(clerkSignOut).toHaveBeenCalledTimes(1);
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.signOutError).toBeNull();
  });

  it('does not restore household state when an in-flight refresh resolves after sign-out', async () => {
    const clerkSignOut = jest.fn().mockResolvedValue(undefined);
    mockedUseClerk.mockReturnValue({ signOut: clerkSignOut } as unknown as ReturnType<typeof useClerk>);
    let resolveMe!: (value: {
      user: { id: string; email: string; display_name: string };
      households: { id: string; name: string; time_zone: string; role: 'owner' }[];
    }) => void;
    mockedMe.mockImplementation(() => new Promise((resolve) => { resolveMe = resolve; }));
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(1));
    await act(async () => { await result.current.signOut(); });
    await act(async () => {
      resolveMe({
        user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
        households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
      });
    });

    expect(result.current.households).toEqual([]);
    expect(result.current.selectedHousehold).toBeNull();
    expect(result.current.destination).toBe('signed-out');
  });

  it('retries household loading when sign-out fails while a refresh is in flight', async () => {
    const clerkSignOut = jest.fn().mockRejectedValue(new Error('network unavailable'));
    mockedUseClerk.mockReturnValue({ signOut: clerkSignOut } as unknown as ReturnType<typeof useClerk>);
    type MeResponse = {
      user: { id: string; email: string; display_name: string };
      households: { id: string; name: string; time_zone: string; role: 'owner' }[];
    };
    let resolveFirst!: (value: MeResponse) => void;
    let resolveRetry!: (value: MeResponse) => void;
    mockedMe
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve; }));
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });

    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(1));
    await act(async () => { await result.current.signOut(); });
    await waitFor(() => expect(mockedMe).toHaveBeenCalledTimes(2));
    expect(result.current.destination).toBe('loading');

    await act(async () => {
      resolveFirst({
        user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
        households: [{ id: 'old-household', name: 'Old Home', time_zone: 'America/Phoenix', role: 'owner' }],
      });
    });
    expect(result.current.destination).toBe('loading');
    expect(result.current.selectedHousehold).toBeNull();

    await act(async () => {
      resolveRetry({
        user: { id: 'user', email: 'person@example.test', display_name: 'Person' },
        households: [{ id: 'household', name: 'Home', time_zone: 'America/Phoenix', role: 'owner' }],
      });
    });

    await waitFor(() => expect(result.current.destination).toBe('app'));
    expect(result.current.selectedHousehold?.id).toBe('household');
    expect(result.current.signOutError).toBe('We couldn’t sign you out. Please try again.');
  });
  it('coalesces access refresh and merges role/grants without remounting the app destination', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a'); mockedMe.mockResolvedValue(meWithBothHouseholds());
    const pending = deferred<Awaited<ReturnType<typeof api.household>>>(); jest.mocked(api.household).mockReturnValueOnce(pending.promise);
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider }); await waitFor(() => expect(result.current.destination).toBe('app'));
    let first!: Promise<void>; let second!: Promise<void>;
    await act(async () => { first = result.current.refreshAccess('household-a'); second = result.current.refreshAccess('household-a'); });
    expect(first).toBe(second); expect(result.current.destination).toBe('app');
    await act(async () => { pending.resolve({ household: { ...householdA, role: 'member', permissions: ['shopping.edit'], permissions_revision: 2, membership_id: 'same' } }); await first; });
    expect(result.current.selectedHousehold).toMatchObject({ role: 'member', permissions: ['shopping.edit'], permissions_revision: 2 });
    expect(result.current.households[0]).toEqual(result.current.selectedHousehold); expect(result.current.destination).toBe('app');
  });
  it('ignores late access results after a session change', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a'); mockedMe.mockResolvedValue(meWithBothHouseholds());
    const pending = deferred<Awaited<ReturnType<typeof api.household>>>(); jest.mocked(api.household).mockReturnValueOnce(pending.promise);
    const { result, rerender } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider }); await waitFor(() => expect(result.current.destination).toBe('app'));
    let action!: Promise<void>; await act(async () => { action = result.current.refreshAccess('household-a'); });
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: false, userId: null, sessionId: null } as unknown as ReturnType<typeof useAuth>);
    await rerender(undefined); await act(async () => { pending.resolve({ household: { ...householdA, permissions: ['shopping.add'] } }); await action; });
    expect(result.current.selectedHousehold).toBeNull(); expect(result.current.destination).toBe('signed-out');
  });

  it('keeps an in-flight household selection valid after an unchanged access response', async () => {
    mockedStorage.getItem.mockResolvedValue('household-a'); mockedMe.mockResolvedValue(meWithBothHouseholds());
    jest.mocked(api.household).mockResolvedValue({ household: { ...householdA } });
    const storage = deferred<void>();
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider }); await waitFor(() => expect(result.current.destination).toBe('app'));
    mockedStorage.setItem.mockReturnValueOnce(storage.promise);
    let selection!: ReturnType<typeof result.current.select>;
    await act(async () => { selection = result.current.select('household-b'); });
    await waitFor(() => expect(mockedStorage.setItem).toHaveBeenCalledWith('meal-planner:selected-household-id', 'household-b'));
    await act(async () => { await result.current.refreshAccess('household-a'); });
    await act(async () => { storage.resolve(); await selection; });
    expect(await selection).toMatchObject({ status: 'selected' });
    expect(result.current.selectedHousehold?.id).toBe('household-b');
  });

  it('fences navigation and personal state even when provider sign-out fails', async () => {
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const signOut = jest.fn().mockRejectedValue(new Error('offline'));
    mockedUseClerk.mockReturnValue({ signOut } as unknown as ReturnType<typeof useClerk>);
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('select-household'));
    await act(async () => result.current.acceptAccountDeletion('user', 'session-a'));
    expect(result.current.destination).toBe('account-deleted');
    expect(result.current.me).toBeNull(); expect(result.current.households).toEqual([]);
    expect(clearAccountDeviceData).toHaveBeenCalledWith('user', ['household-a', 'household-b']);
    expect(signOut).toHaveBeenCalledWith({ sessionId: 'session-a' });
    await act(async () => { await result.current.refresh(); });
    expect(result.current.destination).toBe('account-deleted');
  });
  it('ignores an old account deletion result after another user has signed in', async () => {
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const signOut = jest.fn().mockResolvedValue(undefined);
    mockedUseClerk.mockReturnValue({ signOut } as unknown as ReturnType<typeof useClerk>);
    const { result, rerender } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('select-household'));
    mockedUseAuth.mockReturnValue({ getToken, isLoaded: true, isSignedIn: true, userId: 'new-user', sessionId: 'new-session' } as unknown as ReturnType<typeof useAuth>);
    await rerender({});
    await act(async () => result.current.acceptAccountDeletion('user', 'session-a'));
    expect(signOut).not.toHaveBeenCalled(); expect(result.current.destination).not.toBe('account-deleted');
  });
  it('recovers an accepted deletion receipt after restart without reopening households', async () => {
    jest.mocked(loadDeletionReceipt).mockResolvedValueOnce({ origin: 'http://127.0.0.1:8000', receipt: 'a'.repeat(64), requestId: 'request', userId: 'user', sessionId: 'session-a', actorId: 'local-user', accepted: true });
    mockedMe.mockResolvedValue(meWithBothHouseholds());
    const { result } = await renderHook(() => useHouseholdState(), { wrapper: HouseholdStateProvider });
    await waitFor(() => expect(result.current.destination).toBe('account-deleted'));
    expect(result.current.selectedHousehold).toBeNull();
  });

});
