import type { NativeDestination } from './types';

export type CalendarAccount = { id: string; label: string; calendarId: string };

/** A calendar represents its source for creation, but is not itself an account. */
export function calendarAccounts(destinations: NativeDestination[]): CalendarAccount[] {
  const sources = new Map<string, CalendarAccount>();
  for (const calendar of destinations) {
    if (calendar.sourceId && !sources.has(calendar.sourceId)) {
      sources.set(calendar.sourceId, { id: calendar.sourceId, label: calendar.source, calendarId: calendar.id });
    }
  }
  const accounts = [...sources.values()];
  return accounts.map((account) => {
    if (accounts.filter((other) => other.label === account.label).length === 1) return account;
    const title = destinations.find((calendar) => calendar.id === account.calendarId)?.title;
    return { ...account, label: `${account.label} (${title})` };
  });
}
