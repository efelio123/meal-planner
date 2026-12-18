import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, type CatalogItem, type GetToken } from '@/lib/api';

type CatalogSearchState = { scope: string; items: CatalogItem[]; loading: boolean; loaded: boolean; error: string | null };
const empty = (scope: string): CatalogSearchState => ({ scope, items: [], loading: false, loaded: false, error: null });

/** One lazy cache per signed-in household, independent of Shopping's availability. */
export function useShoppingCatalogSearch(scope: string, householdId: string | null, getToken: GetToken, enabled: boolean) {
  const [state, setState] = useState(() => empty(scope));
  const token = useRef(getToken);
  const current = useRef({ scope, generation: 0, used: false, active: true });
  const focused = useRef(false);
  const focusedScope = useRef<string | null>(null);
  useLayoutEffect(() => { token.current = getToken; }, [getToken]);
  useLayoutEffect(() => {
    if (current.current.scope !== scope) setState(empty(scope));
    const next = { scope, generation: current.current.generation + 1, used: false, active: true };
    current.current = next;
    return () => { next.active = false; next.generation += 1; };
  }, [scope]);
  const load = useCallback(async () => {
    const owner = current.current;
    if (!householdId || owner.scope !== scope || !owner.active) return;
    owner.used = true;
    const generation = ++owner.generation;
    const isCurrent = () => owner.active && current.current === owner && generation === owner.generation;
    setState((previous) => ({ ...(previous.scope === scope ? previous : empty(scope)), loading: true, error: null }));
    try {
      const result = await api.catalogItems(() => token.current(), householdId);
      if (isCurrent()) setState({ scope, items: result.items, loaded: true, loading: false, error: null });
    } catch {
      if (isCurrent()) setState((previous) => ({ ...previous, loading: false, error: 'We couldn’t load Catalog items. Your Shopping list is still available.' }));
    }
  }, [householdId, scope]);
  useEffect(() => {
    if (enabled && !current.current.used) void load();
  }, [enabled, load]);
  useFocusEffect(useCallback(() => {
    // Only refresh on a real return, never for keystrokes or ordinary rerenders.
    if (!focused.current) {
      focused.current = true;
      const returning = focusedScope.current === scope;
      focusedScope.current = scope;
      if (returning && current.current.used) void load();
    }
    return () => { focused.current = false; };
  }, [load, scope]));
  const refresh = useCallback(async () => {
    if (current.current.used) await load();
  }, [load]);
  return { ...(state.scope === scope ? state : empty(scope)), refresh, retry: load };
}
