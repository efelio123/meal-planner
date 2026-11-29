export type CalendarChange = { kind: 'plan' | 'household' } | { kind: 'recipe'; oldName?: string };
const listeners = new Set<(householdId: string, change?: CalendarChange) => void>();
export function notifyCalendarRefresh(householdId: string, change?: CalendarChange) { for (const listener of listeners) listener(householdId, change); }
export function subscribeCalendarRefresh(listener: (householdId: string, change?: CalendarChange) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Reads and shopping-review writes never change exported calendar fields. */
export function calendarMutation(path: string, init?: RequestInit, before?: Record<string, unknown>): CalendarChange | null {
  const route = path.split('?')[0]; const method = init?.method?.toUpperCase() ?? 'GET';
  if (method === 'GET' || method === 'HEAD') return null;
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
  const changed = (key: string) => key in body && (!before || body[key] !== (key === 'entry_type' ? before[key] ?? 'recipe' : key === 'detail' ? before[key] ?? null : before[key]));
  if (/^\/v1\/households\/[^/]+\/meal-plan\/entries(?:\/[^/]+)?$/u.test(route)) {
    if (method === 'POST' || method === 'DELETE') return { kind: 'plan' };
    if (method === 'PATCH' && ['planned_for', 'meal_slot', 'entry_type', 'recipe_id', 'detail'].some(changed)) return { kind: 'plan' };
  }
  if (method === 'PATCH' && /^\/v1\/households\/[^/]+\/recipes\/[^/]+$/u.test(route) && changed('name')) return { kind: 'recipe', oldName: typeof before?.name === 'string' ? before.name : undefined };
  if (method === 'PATCH' && /^\/v1\/households\/[^/]+$/u.test(route) && ['name', 'time_zone'].some(changed)) return { kind: 'household' };
  return null;
}
