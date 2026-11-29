import type { CalendarSettings } from './types';

export const defaultCalendarSettings: CalendarSettings = { breakfast_time: '08:00', lunch_time: '12:00', dinner_time: '18:00', duration_minutes: 60 };

// Status extends these fields at the type level. Always strip its runtime metadata.
export function calendarSettings(value: CalendarSettings): CalendarSettings {
  return { breakfast_time: value.breakfast_time, lunch_time: value.lunch_time,
    dinner_time: value.dinner_time, duration_minutes: value.duration_minutes };
}
