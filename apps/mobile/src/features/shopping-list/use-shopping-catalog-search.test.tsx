import { act, renderHook, waitFor } from '@testing-library/react-native';
import { api, type CatalogItem } from '@/lib/api';
import { useShoppingCatalogSearch } from './use-shopping-catalog-search';

let mockFocus: () => void;
let mockBlur: () => void;
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => (() => void)) => {
  const React = jest.requireActual<typeof import('react')>('react');
  React.useEffect(() => {
    let cleanup: (() => void) | undefined;
    mockFocus = () => { cleanup = callback(); };
    mockBlur = () => cleanup?.();
    mockFocus();
    return () => cleanup?.();
  }, [callback]);
} }));
jest.mock('@/lib/api', () => ({ api: { catalogItems: jest.fn() } }));
const getToken = async () => 'test-token';
const catalog = (id: string) => ({ id, name: id } as CatalogItem);
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
beforeEach(() => { jest.mocked(api.catalogItems).mockReset().mockResolvedValue({ items: [] }); });

it('loads once on first nonblank search, uses the cache across typing/clearing and refreshes after return', async () => {
  jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalog('milk')] });
  const { result, rerender } = await renderHook(({ enabled }: { enabled: boolean }) => useShoppingCatalogSearch('session:home', 'home', getToken, enabled), { initialProps: { enabled: false } });
  expect(api.catalogItems).not.toHaveBeenCalled();
  await rerender({ enabled: true });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await rerender({ enabled: false }); await rerender({ enabled: true });
  expect(api.catalogItems).toHaveBeenCalledTimes(1);
  jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalog('new')] });
  await act(async () => { mockBlur(); mockFocus(); });
  expect(api.catalogItems).toHaveBeenCalledTimes(2);
  expect(result.current.items[0].id).toBe('new');
});

it.each(['success', 'failure'])('fences late Catalog %s across session/household changes, including returning to the same scope', async (outcome) => {
  const old = deferred<{ items: CatalogItem[] }>();
  jest.mocked(api.catalogItems).mockReturnValueOnce(old.promise).mockResolvedValue({ items: [catalog('current')] });
  const { result, rerender } = await renderHook(({ scope, home }: { scope: string; home: string }) => useShoppingCatalogSearch(scope, home, getToken, true), { initialProps: { scope: 'a', home: 'home-a' } });
  await rerender({ scope: 'b', home: 'home-b' });
  await waitFor(() => expect(result.current.items[0]?.id).toBe('current'));
  await rerender({ scope: 'a', home: 'home-a' });
  await act(async () => { if (outcome === 'success') old.resolve({ items: [catalog('stale')] }); else old.reject(new Error('Old error')); });
  expect(result.current.items.map((item) => item.id)).toEqual(['current']);
  expect(result.current.error).toBeNull();
  expect(api.catalogItems).toHaveBeenCalledTimes(3);
});

it('does not let a slower initial fetch replace a newer pull refresh', async () => {
  const old = deferred<{ items: CatalogItem[] }>();
  jest.mocked(api.catalogItems).mockReturnValueOnce(old.promise).mockResolvedValueOnce({ items: [catalog('fresh')] });
  const { result } = await renderHook(() => useShoppingCatalogSearch('scope', 'home', getToken, true));
  await act(async () => result.current.refresh());
  await act(async () => old.resolve({ items: [catalog('old')] }));
  expect(result.current.items.map((item) => item.id)).toEqual(['fresh']);
});

it('retains cached items on refresh failure and clears the error on explicit retry', async () => {
  jest.mocked(api.catalogItems).mockResolvedValueOnce({ items: [catalog('milk')] }).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ items: [catalog('updated')] });
  const { result } = await renderHook(() => useShoppingCatalogSearch('scope', 'home', getToken, true));
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await act(async () => result.current.refresh());
  expect(result.current.items[0].id).toBe('milk');
  expect(result.current.error).toContain('Shopping list is still available');
  await act(async () => result.current.retry());
  expect(result.current.items[0].id).toBe('updated'); expect(result.current.error).toBeNull();
});
