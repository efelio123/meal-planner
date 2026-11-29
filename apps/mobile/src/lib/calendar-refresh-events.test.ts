import { calendarMutation } from './calendar-refresh-events';
const base = '/v1/households/home';
const change = (route: string, method = 'GET', body?: object, before?: Record<string, unknown>) => calendarMutation(base + route, { method, body: body ? JSON.stringify(body) : undefined }, before);
it('ignores all navigation/reads and shopping-review, catalog and recipe-content work', () => {
  for (const route of ['/meal-plan?week_offset=0', '/recipes', '/recipes/r', '/meal-plan/shopping-review?week_start=2026-11-02']) expect(change(route)).toBeNull();
  for (const route of ['/meal-plan/shopping', '/catalog/items', '/shopping-list/items', '/recipes', '/recipes/r/archive']) expect(change(route, 'POST', {})).toBeNull();
  expect(change('/recipes/r', 'PATCH', { ingredients: [], steps: [], cover_emoji: '🌮' })).toBeNull();
});
it('ignores no-op saves and detects the fields actually projected to the calendar', () => {
  const entry = { planned_for: '2026-11-03', meal_slot: 'dinner', recipe_id: 'r' };
  expect(change('/meal-plan/entries/e', 'PATCH', { ...entry, entry_type: 'recipe', detail: null, expected_revision: 2 }, entry)).toBeNull();
  expect(change('/meal-plan/entries/e', 'PATCH', { ...entry, planned_for: '2026-11-04' }, entry)).toEqual({ kind: 'plan' });
  expect(change('/meal-plan/entries/e', 'PATCH', { detail: 'New restaurant' }, { detail: 'Old restaurant' })).toEqual({ kind: 'plan' });
  expect(change('/recipes/r', 'PATCH', { name: 'Tacos', ingredients: [] }, { name: 'Tacos' })).toBeNull();
  expect(change('/recipes/r', 'PATCH', { name: 'Soup' }, { name: 'Tacos' })).toEqual({ kind: 'recipe', oldName: 'Tacos' });
  expect(change('', 'PATCH', { name: 'Home', time_zone: 'UTC' }, { name: 'Home', time_zone: 'UTC' })).toBeNull();
  expect(change('', 'PATCH', { time_zone: 'America/Phoenix' }, { time_zone: 'UTC' })).toEqual({ kind: 'household' });
  expect(change('/meal-plan/entries', 'POST', entry)).toEqual({ kind: 'plan' });
  expect(change('/meal-plan/entries/e?expected_revision=2', 'DELETE')).toEqual({ kind: 'plan' });
});
