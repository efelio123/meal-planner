import { CalendarController } from './controller';
import { calendarSettings, defaultCalendarSettings } from './settings';
import { CalendarPermissionError } from './calendar-errors';
import type { api, GetToken } from '@/lib/api';
import type { calendarStore } from './journal-store';
import type { CalendarJournal, CalendarSettings, CalendarSnapshot, CalendarStatus, NativeCalendarAdapter } from './types';
jest.mock('expo', () => ({ uuid: { v4: () => '33333333-3333-4333-8333-333333333333' } }));
jest.mock('./native-adapter', () => ({ nativeCalendar: {} }));
jest.mock('./journal-store', () => ({ calendarStore: {}, scopeKey: (u: string, h: string) => `${u}:${h}` }));
function fixture() {
  const state: CalendarStatus = { manager_membership_id: 'manager', manager_name: 'Owner', is_manager: true, enabled: true, revision: 2, binding_id: '11111111-1111-4111-8111-111111111111', writer_linked: true, recovery_required: false, writer_label: 'Phone', writer_id: 'device', run_pending: false, last_success_at: null, time_zone: 'America/Phoenix', breakfast_time: '08:00', lunch_time: '12:00', dinner_time: '18:00', duration_minutes: 60 };
  let journal: CalendarJournal | null = { version: 1, bindingId: state.binding_id, calendarId: 'calendar', calendarTitle: 'Home', mappings: {}, recoveryConfirmed: false };
  const store = { load: jest.fn(async () => journal), save: jest.fn(async (_: string, value: CalendarJournal) => { journal = structuredClone(value); }), credential: jest.fn(async () => ({ id: 'device', secret: 'secret' })), clear: jest.fn(async () => { journal = null; }) };
  const snapshot: CalendarSnapshot = { binding_id: state.binding_id, revision: 2, run_id: '33333333-3333-4333-8333-333333333333', range_start: '2026-10-26', range_end: '2027-01-31', scan_start: '2026-10-26', scan_end: '2027-01-31', complete: true, previous_exports: [], time_zone: 'America/Phoenix', events: [] };
  const client = {
    calendarStatus: jest.fn(async () => ({ ...state })),
    calendarRegister: jest.fn(async (_token: unknown, _home: string, input: { writer_id: string }) => { state.writer_id = input.writer_id; state.writer_linked = true; state.enabled = false; state.revision++; return { ...state }; }),
    calendarConfigure: jest.fn(async (_token: unknown, _home: string, input: CalendarSettings & { enabled: boolean }) => { Object.assign(state, calendarSettings(input), { enabled: input.enabled, revision: state.revision + 1 }); return { ...state }; }),
    calendarDisconnect: jest.fn(async () => { state.writer_linked = false; state.writer_id = null; state.enabled = false; state.revision++; return { ...state }; }),
    calendarRun: jest.fn(async () => ({ ...snapshot, revision: state.revision })), calendarAuthorize: jest.fn(async () => ({ authorized: true })), calendarFinish: jest.fn(async () => ({ finished: true })) };
  const adapter: NativeCalendarAdapter = { available: () => true, permission: jest.fn(async () => {}), destinations: jest.fn(async () => [{ id: 'calendar', title: 'Home', source: 'iCloud', sourceId: 'icloud', local: false }]), createDestination: jest.fn(), list: jest.fn(async () => []), get: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() };
  let active = true;
  const controller = new CalendarController('user', 'home', async () => 'token', () => active, adapter, store as unknown as typeof calendarStore, client as unknown as typeof api);
  return { state, store, client, adapter, controller, journal: () => journal!, setJournal: (value: CalendarJournal | null) => { journal = value; }, deactivate: () => { active = false; } };
}
it('does not prompt or read calendars for members or a different linked phone', async () => {
  const f = fixture(); f.state.is_manager = false; await f.controller.syncNow(); expect(f.adapter.permission).not.toHaveBeenCalled();
  f.state.is_manager = true; f.state.writer_id = 'other-device'; await f.controller.syncNow(); expect(f.adapter.permission).not.toHaveBeenCalled(); expect(f.client.calendarRun).not.toHaveBeenCalled();
});
it('serializes rapid requests and records success only after all work', async () => {
  const f = fixture(); await Promise.all([f.controller.syncNow(), f.controller.syncNow()]); expect(f.client.calendarRun).toHaveBeenCalledTimes(2); expect(f.client.calendarFinish).toHaveBeenCalledTimes(2); expect(f.journal().runId).toBeUndefined();
});
it('scope changes between snapshot and native operation prevent writes but acknowledge settled work', async () => {
  const f = fixture(); f.client.calendarRun.mockImplementationOnce(async () => { f.deactivate(); return { binding_id: f.state.binding_id, revision: 2, run_id: '33333333-3333-4333-8333-333333333333', complete: true, previous_exports: [], range_start: '2026-10-26', range_end: '2027-01-31', scan_start: '2026-10-26', scan_end: '2027-01-31', time_zone: 'America/Phoenix', events: [] }; });
  await expect(f.controller.syncNow()).rejects.toThrow('account'); expect(f.adapter.list).not.toHaveBeenCalled(); expect(f.adapter.create).not.toHaveBeenCalled(); expect(f.client.calendarFinish).toHaveBeenCalledWith(expect.anything(), 'home', expect.objectContaining({ success: false }));
});
it('lost begin response retains its run ID to resume instead of requesting another run', async () => {
  const f = fixture(); f.client.calendarRun.mockRejectedValueOnce(new Error('network')); await expect(f.controller.syncNow()).rejects.toThrow('network');
  expect(f.journal().runId).toBe('33333333-3333-4333-8333-333333333333'); expect(f.client.calendarFinish).not.toHaveBeenCalled(); await f.controller.syncNow(); expect(f.journal().runId).toBeUndefined();
});
it('never reports last success on a failed native read and preserves retryable state', async () => {
  const f = fixture(); (f.adapter.list as jest.Mock).mockRejectedValueOnce(new Error('provider unavailable'));
  await expect(f.controller.syncNow()).rejects.toThrow('provider'); expect(f.client.calendarFinish).toHaveBeenCalledWith(expect.anything(), 'home', expect.objectContaining({ success: false })); await f.controller.syncNow();
});

it('serializes controller replacement until the previous native operation has settled', async () => {
  const first = fixture(); const second = fixture(); let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  (first.adapter.list as jest.Mock).mockImplementationOnce(async () => { await pending; return []; });
  const one = first.controller.syncNow();
  while (!(first.adapter.list as jest.Mock).mock.calls.length) await Promise.resolve();
  const two = second.controller.syncNow(); await Promise.resolve(); expect(second.client.calendarRun).not.toHaveBeenCalled();
  release(); await Promise.all([one, two]); expect(second.client.calendarRun).toHaveBeenCalledTimes(1);
});

it('keeps a partially created destination after configure failure and finishes it without another calendar or writer', async () => {
  const f = fixture(); f.setJournal(null); f.state.enabled = false; f.state.writer_id = null; f.state.writer_linked = false;
  (f.adapter.createDestination as jest.Mock).mockResolvedValue({ id: 'calendar', title: 'Meal Planner', source: 'iCloud', sourceId: 'icloud', local: false });
  f.client.calendarConfigure.mockRejectedValueOnce(new Error('Invalid configuration'));
  await expect(f.controller.connect(f.state, { create: true, title: 'Meal Planner', sourceId: 'calendar' }, false, false)).rejects.toThrow('Invalid configuration');
  expect(f.controller.snapshot()).toEqual(expect.objectContaining({ linkedHere: true, writerHere: true, status: expect.objectContaining({ enabled: false }), journal: expect.objectContaining({ calendarId: 'calendar' }) }));
  expect(f.client.calendarConfigure.mock.calls[0][2]).toEqual({ ...defaultCalendarSettings, enabled: true, expected_revision: 3, writer_secret: 'secret' });
  // Reopening uses the persisted journal and credential, not the failed form draft.
  const reopened = new CalendarController('user', 'home', async () => 'token', () => true, f.adapter, f.store as unknown as typeof calendarStore, f.client as unknown as typeof api);
  await reopened.saveSettings(f.state);
  expect(f.adapter.createDestination).toHaveBeenCalledTimes(1); expect(f.client.calendarRegister).toHaveBeenCalledTimes(1);
  expect(f.state.enabled).toBe(true); expect(reopened.snapshot().linkedHere).toBe(true);
});
it('same-phone reconnect reuses its saved calendar and never replaces its writer', async () => {
  const f = fixture(); f.state.enabled = false;
  await f.controller.connect(f.state, { id: 'calendar', title: 'Home', source: 'iCloud', local: false }, false, false);
  expect(f.client.calendarRegister).not.toHaveBeenCalled(); expect(f.adapter.createDestination).not.toHaveBeenCalled();
  expect(f.client.calendarConfigure).toHaveBeenCalledWith(expect.anything(), 'home', { ...defaultCalendarSettings, enabled: true, expected_revision: 2, writer_secret: 'secret' });
});
it('requires explicit disconnect before a destination change, preserving the old journal and then allowing the new choice', async () => {
  const f = fixture();
  await expect(f.controller.connect(defaultCalendarSettings, { id: 'different', title: 'Family', source: 'iCloud', local: false }, false, false)).rejects.toThrow('disconnect');
  expect(f.journal().calendarId).toBe('calendar'); expect(f.client.calendarRegister).not.toHaveBeenCalled();
  await f.controller.disconnect(false);
  await f.controller.connect(defaultCalendarSettings, { id: 'different', title: 'Family', source: 'iCloud', local: false }, false, false);
  expect(f.journal().calendarId).toBe('different'); expect(f.adapter.remove).not.toHaveBeenCalled();
});
it('settings and disconnect cannot discard an uncertain native create or release its fence', async () => {
  const f = fixture(); f.state.enabled = false; f.state.run_pending = true;
  f.journal().runId = 'unfinished'; f.journal().pendingCreate = 'meal';
  await expect(f.controller.saveSettings({ ...f.state, dinner_time: '19:00' })).rejects.toThrow('unfinished');
  await expect(f.controller.disconnect(false)).rejects.toThrow('unfinished');
  await expect(f.controller.syncNow()).rejects.toThrow('uncertain');
  expect(f.journal().runId).toBe('unfinished'); expect(f.journal().pendingCreate).toBe('meal');
  expect(f.client.calendarConfigure).not.toHaveBeenCalled(); expect(f.client.calendarDisconnect).not.toHaveBeenCalled(); expect(f.client.calendarFinish).not.toHaveBeenCalled(); expect(f.store.clear).not.toHaveBeenCalled();
});
it('reports registration without a journal as same-phone incomplete setup, not a different phone', async () => {
  const f = fixture(); f.setJournal(null); f.state.enabled = false; f.state.writer_linked = false; f.state.writer_id = null;
  (f.adapter.createDestination as jest.Mock).mockRejectedValue(new Error('Calendar provider unavailable'));
  await expect(f.controller.connect(defaultCalendarSettings, { create: true, title: 'Meal Planner' }, false, false)).rejects.toThrow('provider');
  expect(f.controller.snapshot()).toEqual(expect.objectContaining({ writerHere: true, linkedHere: false, journal: null }));
});
it('classifies permission errors while keeping API/provider failures out of phone-settings guidance', async () => {
  const f = fixture(); (f.adapter.permission as jest.Mock).mockRejectedValueOnce(new CalendarPermissionError());
  await expect(f.controller.saveSettings({ ...f.state, dinner_time: '19:00' })).rejects.toThrow('Full calendar access'); expect(f.controller.snapshot().permissionDenied).toBe(true);
  f.client.calendarConfigure.mockRejectedValueOnce(new Error('Configuration rejected'));
  await expect(f.controller.saveSettings({ ...f.state, dinner_time: '19:00' })).rejects.toThrow('Configuration rejected'); expect(f.controller.snapshot().permissionDenied).toBe(false);
});
it('does not enable a saved calendar that is no longer writable or visible', async () => {
  const f = fixture(); (f.adapter.destinations as jest.Mock).mockResolvedValue([]);
  await expect(f.controller.saveSettings({ ...f.state, dinner_time: '19:00' })).rejects.toThrow('unavailable');
  expect(f.client.calendarConfigure).not.toHaveBeenCalled(); expect(f.journal().calendarId).toBe('calendar');
});

it('a lost enable response reconciles an already-enabled connection instead of creating another calendar', async () => {
  const f = fixture(); f.setJournal(null); f.state.enabled = false; f.state.writer_id = null; f.state.writer_linked = false;
  (f.adapter.createDestination as jest.Mock).mockResolvedValue({ id: 'calendar', title: 'Meal Planner', source: 'iCloud', local: false });
  f.client.calendarConfigure.mockImplementationOnce(async () => { f.state.enabled = true; f.state.revision++; throw new Error('Response lost'); });
  await expect(f.controller.connect(defaultCalendarSettings, { create: true, title: 'Meal Planner' }, false, false)).rejects.toThrow('Response lost');
  expect(f.controller.snapshot().status?.enabled).toBe(true);
  await f.controller.syncNow();
  expect(f.adapter.createDestination).toHaveBeenCalledTimes(1); expect(f.client.calendarRegister).toHaveBeenCalledTimes(1); expect(f.client.calendarRun).toHaveBeenCalledTimes(1);
});

it('uses fresh token getters without restarting and discards a token resolved after stop/restart', async () => {
  const f = fixture(); await f.controller.refresh();
  const token = (f.client.calendarStatus as jest.Mock).mock.calls[0][0] as GetToken;
  f.controller.updateTokenGetter(async () => 'new-token'); expect(await token()).toBe('new-token');
  let finish!: (value: string) => void;
  f.controller.updateTokenGetter(() => new Promise<string>((resolve) => { finish = resolve; }));
  const pending = token(); f.controller.stop(); f.controller.start(); finish('previous-scope-token');
  expect(await pending).toBeNull();
  f.controller.updateTokenGetter(async () => 'current-token'); expect(await token()).toBe('current-token');
});

it('coalesces automatic signals and skips recipe renames with no exported matching meal', async () => {
  const f = fixture();
  f.controller.requestSync(); f.controller.requestSync(); f.controller.requestSync();
  await f.controller.refresh(); expect(f.client.calendarRun).toHaveBeenCalledTimes(1);
  f.controller.requestSync({ kind: 'recipe', oldName: 'Not planned' });
  await f.controller.refresh(); expect(f.client.calendarRun).toHaveBeenCalledTimes(1);
  f.journal().mappings['meal'] = { plannedFor: '2026-11-03', start: '2026-11-03T18:00:00Z', end: '2026-11-03T19:00:00Z', fingerprint: JSON.stringify(['Dinner · Tacos']) };
  f.controller.requestSync({ kind: 'recipe', oldName: 'Tacos' });
  await f.controller.refresh(); expect(f.client.calendarRun).toHaveBeenCalledTimes(2);
});
it('does not reconcile unchanged calendar settings', async () => {
  const f = fixture(); await f.controller.saveSettings(defaultCalendarSettings);
  expect(f.client.calendarConfigure).not.toHaveBeenCalled(); expect(f.client.calendarRun).not.toHaveBeenCalled();
});
it('keeps first-setup feedback until acknowledged and never reports an unfinished sync as success', async () => {
  const f = fixture(); f.state.enabled = false;
  await expect(f.controller.initialSetup(() => f.controller.saveSettings(defaultCalendarSettings))).resolves.toBeUndefined();
  expect(f.controller.snapshot().setupFeedback).toBe('success');
  f.controller.dismissSetupFeedback(); await f.controller.syncNow();
  expect(f.controller.snapshot().setupFeedback).toBeNull();
  await expect(f.controller.initialSetup(async () => false)).rejects.toThrow('not completed');
  expect(f.controller.snapshot().setupFeedback).toBe('error');
});
it('retries the saved unfinished initial run instead of registering another writer', async () => {
  const f = fixture();
  f.client.calendarRun.mockRejectedValueOnce(new Error('network'));
  await expect(f.controller.initialSetup(f.controller.syncNow)).rejects.toThrow('network');
  expect(f.controller.snapshot().setupFeedback).toBe('error');
  await f.controller.retryInitialSetup();
  expect(f.controller.snapshot().setupFeedback).toBe('success'); expect(f.client.calendarRegister).not.toHaveBeenCalled();
});
it('does not publish a success result from setup after the session stops', async () => {
  const f = fixture(); let resolve!: (value: boolean) => void;
  const work = f.controller.initialSetup(() => new Promise<boolean>((done) => { resolve = done; }));
  await Promise.resolve(); f.controller.stop(); resolve(true);
  await expect(work).rejects.toThrow('account'); expect(f.controller.snapshot().setupFeedback).not.toBe('success');
});

it('clears setup feedback and its retry action after disconnecting the destination', async () => {
  const f = fixture();
  await f.controller.initialSetup(f.controller.syncNow);
  expect(f.controller.snapshot().setupFeedback).toBe('success');
  await f.controller.disconnect(false); await f.controller.retryInitialSetup();
  expect(f.controller.snapshot().setupFeedback).toBeNull(); expect(f.client.calendarRun).toHaveBeenCalledTimes(1);
});
