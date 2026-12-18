import type { GetToken } from '@/lib/api';
import { parseWidgetStatus, unavailableWidgets, type NativeWidgetModule, type WidgetSettings, type WidgetStatus } from './native-adapter';

export type WidgetScreenState = { busy: boolean; error: string | null; native: WidgetStatus };

/** Automatic per-scope publication; native storage remains the outbox authority. */
export class WidgetController {
  private state: WidgetScreenState = { busy: false, error: null, native: unavailableWidgets };
  private listeners = new Set<() => void>();
  private active = false;
  private epoch = 0;
  private running: Promise<void> | null = null;
  private again = false;
  private force = false;
  private widgetSettings: WidgetSettings | null = null;
  updateSettings(settings: WidgetSettings) {
    const changed = this.widgetSettings !== null && JSON.stringify(this.widgetSettings) !== JSON.stringify(settings);
    this.widgetSettings = settings;
    if (changed && this.active) void this.request();
  }
  updateTokenGetter(getToken: GetToken) { this.getToken = getToken; }
  constructor(readonly scope: string, readonly bridge: NativeWidgetModule | null, private getToken: GetToken) {}
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
  private publish(value: Partial<WidgetScreenState>) { this.state = { ...this.state, ...value }; for (const listener of this.listeners) listener(); }
  private current(epoch: number) { return this.active && this.epoch === epoch; }
  start() {
    this.active = true; const epoch = ++this.epoch;
    let native = unavailableWidgets;
    try { this.bridge?.activateScope(this.scope); if (this.bridge) native = parseWidgetStatus(this.bridge.status()); }
    catch { /* Unsupported native builds leave the rest of the app usable. */ }
    this.publish({ native, busy: false, error: null });
    // Retire the old opt-in preference: never read it, disable a binding or reset
    // pending work on upgrade. The epoch also coalesces development effect replay.
    void Promise.resolve().then(() => { if (this.current(epoch)) void this.request(); });
  }
  stop() { this.active = false; this.epoch++; this.again = false; this.force = false; }
  request(force = false): Promise<void> {
    if (!this.active || !this.bridge || !this.state.native.available) return Promise.resolve();
    this.force ||= force;
    if (this.running) { this.again = true; return this.running; }
    const epoch = this.epoch;
    this.running = this.run(epoch).finally(() => {
      this.running = null;
      if (this.again && this.active) { this.again = false; void this.request(); }
    });
    return this.running;
  }
  private async run(epoch: number) {
    const force = this.force; this.force = false;
    this.publish({ busy: true, error: null });
    try {
      if (!force && this.state.native.needsReconnect) return;
      const token = await this.getToken();
      if (!this.current(epoch)) return;
      if (!token) { this.publish({ error: 'Sign in again to refresh your widgets.' }); return; }
      const settings = this.widgetSettings;
      if (!settings || settings.scope !== this.scope) return;
      // Clerk authority is transient; routine connect preserves the native generation/outbox.
      const result = await this.bridge!.connect(JSON.stringify(settings), token, force);
      if (this.current(epoch)) this.publish({ native: parseWidgetStatus(result) });
    } catch { if (this.current(epoch)) this.publish({ error: 'Widgets could not refresh. Try again.' }); }
    finally { if (this.current(epoch)) this.publish({ busy: false }); }
  }
}
