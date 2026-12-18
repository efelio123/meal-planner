import { calendarAccounts } from './calendar-accounts';
import type { NativeDestination } from './types';
const calendar = (id: string, title: string, sourceId?: string, source = 'iCloud'): NativeDestination => ({ id, title, sourceId, source, local: false });
it('shows one account for several calendars in the same source and keeps a real source representative', () => {
  expect(calendarAccounts([calendar('home', 'Home', 'icloud'), calendar('work', 'Work', 'icloud'), calendar('family', 'Family', 'icloud')])).toEqual([{ id: 'icloud', label: 'iCloud', calendarId: 'home' }]);
});
it('does not merge separate accounts just because their display names match', () => {
  const sources = calendarAccounts([calendar('home', 'Home', 'cloud-a'), calendar('work', 'Work', 'cloud-b'), calendar('work-2', 'Team', 'exchange', 'Work account')]);
  expect(sources.map((item) => item.id)).toEqual(['cloud-a', 'cloud-b', 'exchange']);
  expect(sources.map((item) => item.label)).toEqual(['iCloud (Home)', 'iCloud (Work)', 'Work account']);
});
it('does not invent an account identity from a calendar title when native source metadata is absent', () => {
  expect(calendarAccounts([calendar('unknown', 'Home')])).toEqual([]);
});
