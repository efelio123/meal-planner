export class CalendarPermissionError extends Error {
  constructor() {
    super('Full calendar access is needed to update and remove synced meals. Allow Calendar access in your phone settings, then retry.');
    this.name = 'CalendarPermissionError';
  }
}
