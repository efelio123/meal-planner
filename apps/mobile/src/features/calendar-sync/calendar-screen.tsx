import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/screen';
import { PrimaryButton, SecondaryButton } from '@/components/themed-controls';
import { ThemedText } from '@/components/themed-text';
import { visualStyles } from '@/components/visual-roles';
import { ChoicePicker } from '@/features/catalog/choice-picker';
import { useNativeSheetFlow } from '@/features/native-sheets/native-sheet-context';
import { useHouseholdState } from '@/hooks/use-household-state';
import { useTheme } from '@/hooks/use-theme';
import { api, type HouseholdMember } from '@/lib/api';
import { useCalendarController } from './calendar-provider';
import type { CalendarController } from './controller';
import type { CalendarSettings, NativeDestination } from './types';
import { displayMealTime } from './meal-time';
import { MealTimeSheet } from './meal-time-sheet';
import { calendarSettings, defaultCalendarSettings } from './settings';
import { calendarAccounts } from './calendar-accounts';
import { CalendarPermissionError } from './calendar-errors';

function confirm(title: string, message: string, action: string, run: () => void, destructive = false) {
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: destructive ? 'destructive' : 'default', onPress: run }]);
}
export function CalendarSyncScreen() {
  const controller = useCalendarController();
  if (!controller) return <Screen layout="tab-stack"><ThemedText>Select a household to view Calendar sync.</ThemedText></Screen>;
  return <CalendarSettingsPage key={controller.identity} controller={controller} />;
}
function CalendarSettingsPage({ controller }: { controller: CalendarController }) {
  const { status, journal, linkedHere, writerHere, busy, error, permissionDenied, setupFeedback } = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot);
  const { selectedHousehold, getToken } = useHouseholdState(); const theme = useTheme();
  const [draft, setDraft] = useState<CalendarSettings | null>(null);
  const settings = calendarSettings(draft ?? status ?? defaultCalendarSettings);
  const setSettings = (update: CalendarSettings | ((current: CalendarSettings) => CalendarSettings)) => setDraft((current) => typeof update === 'function' ? update(current ?? calendarSettings(status ?? defaultCalendarSettings)) : update);
  const [preparing, setPreparing] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [setup, setSetup] = useState(false); const [choices, setChoices] = useState<NativeDestination[]>([]);
  const [newDestination, setNewDestination] = useState(false);
  const [chosen, setChosen] = useState('create'); const [source, setSource] = useState('');
  const [owners, setOwners] = useState<HouseholdMember[]>([]); const [target, setTarget] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localPermissionDenied, setLocalPermissionDenied] = useState(false);
  const accounts = calendarAccounts(choices);
  const setupOwnsOperation = setupFeedback === 'working' || setupFeedback === 'error';
  const choosing = setup && !linkedHere;
  const unfinished = Boolean(status?.run_pending || journal?.runId || journal?.pendingCreate);
  const flow = useNativeSheetFlow(); const router = useRouter(); const available = controller.adapter.available();
  const working = busy || preparing || setupFeedback === 'working';
  const perform = (action: () => Promise<unknown>) => {
    setLocalError(null); setLocalPermissionDenied(false);
    return action().catch((e: unknown) => { setLocalError(e instanceof Error ? e.message : 'Please try again.'); setLocalPermissionDenied(e instanceof CalendarPermissionError); if (controller.snapshot().linkedHere) setSetup(false); });
  };
  const refreshPage = async () => {
    setManualRefreshing(true);
    try { await perform(controller.syncNow); }
    finally { setManualRefreshing(false); }
  };
  useEffect(() => { void controller.refresh().catch(() => undefined); }, [controller]);
  useEffect(() => {
    let live = true;
    if (selectedHousehold?.role === 'owner') void api.householdMembers(getToken, selectedHousehold.id).then((result) => { if (live) setOwners(result.members.filter((m) => m.role === 'owner')); }).catch(() => undefined);
    return () => { live = false; };
  }, [selectedHousehold?.id, selectedHousehold?.role, getToken]);
  function chooseTime(slot: 'breakfast_time' | 'lunch_time' | 'dinner_time', title: string) {
    if (working) return;
    const id = flow.present(<MealTimeSheet label={title} value={settings[slot]} scope={flow.scope} onSave={(value) => setSettings((current) => ({ ...current, [slot]: value }))} />, { direct: true, detents: [0.45, 0.85] });
    router.push({ pathname: '/native-sheet/[sheetId]', params: { sheetId: id } });
  }
  async function prepare() {
    setPreparing(true);
    try { const items = await controller.destinations(); setChoices(items); setSource(calendarAccounts(items)[0]?.id ?? ''); setChosen(journal?.calendarId ?? 'create'); setSetup(true); }
    finally { setPreparing(false); }
  }
  function enable() {
    const destination = choices.find((item) => item.id === chosen);
    if (chosen !== 'create' && !destination) { setLocalError('Choose a writable calendar.'); return; }
    if (chosen === 'create' && Platform.OS === 'ios' && !accounts.some((item) => item.id === source)) { setLocalError('Choose a calendar account to create in, or use an existing calendar.'); return; }
    const replacement = Boolean(status?.writer_linked && !writerHere);
    const recovery = Boolean(status?.writer_linked || status?.recovery_required);
    confirm(replacement ? 'Replace the syncing phone?' : recovery ? 'Recover calendar connection?' : 'Enable calendar sync?',
      `${newDestination ? 'You are starting a separate destination and keeping old calendar copies. Those old copies can only be removed manually after this change. Choose a different calendar to avoid duplicates. ' : ''}${replacement ? 'Stop using sync on the previous phone first. ' : ''}${recovery ? 'Existing matching meal exports in this calendar will be recovered. Older exports may need review. ' : ''}Meal Planner will create and maintain meals in ${destination?.title ?? 'a new Meal Planner calendar'} for ${selectedHousehold?.name}. Calendar edits will not change Plan. Only this phone will sync.`,
      'Enable sync', () => perform(async () => {
        await controller.initialSetup(() => controller.connect(settings, destination ?? { create: true, title: `Meal Planner — ${selectedHousehold?.name ?? 'Household'}`, sourceId: accounts.find((item) => item.id === source)?.calendarId, color: theme.primary }, recovery, recovery, newDestination));
        setSetup(false); setDraft(null);
      }));
  }
  function disconnect() {
    Alert.alert('Disconnect calendar sync?', 'Stop future updates. Existing personal or shared calendars are never deleted. If you keep events and later start a separate calendar connection, the old events must be removed manually.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Keep calendar events', onPress: () => perform(() => controller.disconnect(false)) },
      { text: 'Remove synced meals', style: 'destructive', onPress: () => confirm('Remove synced meal events?', 'Only verified Meal Planner events in the linked calendar will be removed. Unrelated events stay in place. Any unreachable older exports will need manual review.', 'Remove and disconnect', () => perform(() => controller.disconnect(true)), true) },
    ]);
  }
  const card = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }];
  const button = (title: string, action: () => void, destructive = false) => <SecondaryButton title={title} disabled={working} destructive={destructive} onPress={action} />;
  const editable = status?.is_manager && (choosing || linkedHere);
  return <Screen layout="tab-stack" contentAlignment="top" onRefresh={refreshPage} refreshing={manualRefreshing} footer={setupFeedback ? <View style={styles.feedbackFrame}>
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.feedback, { backgroundColor: theme.elevatedSurface, borderColor: theme.border, boxShadow: `0 4px 20px ${theme.scrim}` }]}>
      {setupFeedback === 'working' ? <><ActivityIndicator size="large" color={theme.primary} accessibilityLabel="Calendar setup in progress" /><ThemedText style={styles.title}>Working on calendar sync…</ThemedText></>
        : setupFeedback === 'success' ? <><ThemedText style={styles.title}>Calendar synced successfully</ThemedText><PrimaryButton title="Done" onPress={controller.dismissSetupFeedback} /></>
          : <><ThemedText style={styles.title}>Calendar setup needs attention</ThemedText><ThemedText themeColor="error">{error}</ThemedText><PrimaryButton title="Retry calendar setup" disabled={working} onPress={() => perform(controller.retryInitialSetup)} /><SecondaryButton title="Close" onPress={controller.dismissSetupFeedback} /></>}
    </View>
  </View> : undefined}>
    <View style={styles.content}>
      <ThemedText style={visualStyles.sectionTitle}>Meals in your calendar</ThemedText>
      <ThemedText themeColor="textSecondary">See the plan beside your family’s other events. Use a shared family calendar so everyone can see the meals.</ThemedText>
      <View style={card}>
        <ThemedText style={styles.title}>{selectedHousehold?.name}</ThemedText>
        <ThemedText>Calendar manager: {status?.manager_name ?? 'Loading…'}</ThemedText>
        <ThemedText>{status?.enabled ? linkedHere ? 'Syncing from this phone' : 'Linked phone syncs when Meal Planner is open' : 'Sync is off'}</ThemedText>
        {journal && linkedHere ? <ThemedText>Calendar: {journal.calendarTitle}</ThemedText> : null}
        {status?.writer_label && !linkedHere ? <ThemedText themeColor="textSecondary">Linked device: {status.writer_label}</ThemedText> : null}
        {status?.last_success_at ? <ThemedText themeColor="textSecondary">Last synced {new Date(status.last_success_at).toLocaleString()}</ThemedText> : null}
        {status?.run_pending ? <ThemedText themeColor="textSecondary">Unfinished calendar work is paused. Retry on the linked phone to recover it; replacement stays blocked until it settles.</ThemedText> : null}
        <ThemedText themeColor="textSecondary">Household time zone: {status?.time_zone ?? selectedHousehold?.time_zone}</ThemedText>
      </View>
      {!available ? <View style={card}><ThemedText>Calendar sync needs an installed Meal Planner build. It is unavailable in Expo Go and on the web. The rest of the app works normally.</ThemedText></View> : null}
      {status && !status.is_manager ? <ThemedText themeColor="textSecondary">{status.manager_name ?? 'The household calendar manager'} controls this connection. You can continue planning meals normally. Their linked phone picks up family changes when it next opens or refreshes Meal Planner.</ThemedText> : null}
      {status?.is_manager && available && !linkedHere && !choosing ? <PrimaryButton title={writerHere ? 'Continue calendar setup' : status.writer_linked ? 'Reconnect on this phone' : 'Set up calendar sync'} disabled={working || status.run_pending} onPress={() => perform(prepare)} /> : null}
      {choosing ? <View style={card}>
        <ThemedText style={styles.title}>Choose a destination</ThemedText>
        {status?.recovery_required && !status.writer_linked ? <ChoicePicker label="Previous exports" value={newDestination ? 'Start a separate destination; keep old copies' : 'Recover existing meal exports'} selectedId={newDestination ? 'new' : 'recover'} choices={[{ id: 'recover', label: 'Recover existing meal exports' }, { id: 'new', label: 'Start a separate destination; keep old copies' }]} onSelect={(value) => setNewDestination(value === 'new')} disabled={working} /> : null}
        <ChoicePicker label="Calendar" value={chosen === 'create' ? 'Create a Meal Planner calendar' : choices.find((c) => c.id === chosen)?.title ?? ''} selectedId={chosen} choices={[{ id: 'create', label: 'Create a Meal Planner calendar' }, ...choices.map((c) => ({ id: c.id, label: `${c.title} · ${c.source}${c.local ? ' · On this phone' : ''}` }))]} onSelect={setChosen} disabled={working} />
        {chosen === 'create' && Platform.OS === 'ios' ? accounts.length === 1
          ? <ThemedText themeColor="textSecondary">Create in {accounts[0].label}</ThemedText>
          : accounts.length > 1 ? <ChoicePicker label="Create in account" value={accounts.find((item) => item.id === source)?.label ?? ''} selectedId={source} choices={accounts.map((item) => ({ id: item.id, label: item.label }))} onSelect={setSource} disabled={working} />
          : <ThemedText themeColor="error">No writable calendar account is available. Choose an existing calendar or add an account in Calendar.</ThemedText> : null}
        <ThemedText themeColor="textSecondary">{chosen === 'create' && Platform.OS === 'android' ? 'A new calendar is stored only on this Android phone and is not shared. Choose an existing shared calendar for family visibility.' : 'A new calendar is not shared automatically. Existing shared calendars use the sharing already configured with your calendar provider.'}</ThemedText>
      </View> : null}
      {editable ? <View style={card}>
        <ThemedText style={styles.title}>Meal times</ThemedText>
        {(['breakfast_time', 'lunch_time', 'dinner_time'] as const).map((slot, index) => <SecondaryButton key={slot} title={`${['Breakfast', 'Lunch', 'Dinner'][index]}: ${displayMealTime(settings[slot])}`} accessibilityLabel={`${['Breakfast', 'Lunch', 'Dinner'][index]} time: ${displayMealTime(settings[slot])}`} disabled={working} onPress={() => chooseTime(slot, ['Breakfast', 'Lunch', 'Dinner'][index])} />)}
        <ChoicePicker label="Event length" value={`${settings.duration_minutes} minutes`} selectedId={String(settings.duration_minutes)} choices={[15, 30, 60, 90, 120].map((n) => ({ id: String(n), label: `${n} minutes` }))} onSelect={(value) => setSettings((current) => ({ ...current, duration_minutes: Number(value) }))} disabled={working} />
        <ThemedText themeColor="textSecondary">Example: Dinner · Chicken tacos at {displayMealTime(settings.dinner_time)}. Times use the household’s time zone.</ThemedText>
      </View> : null}
      {choosing && !setupOwnsOperation ? <><PrimaryButton title="Enable sync" disabled={working} onPress={enable} />{button('Cancel setup', () => { setSetup(false); setDraft(null); })}</> : null}
      {status?.is_manager && linkedHere && available && !choosing ? <>
        {!status.enabled && !unfinished ? <ThemedText themeColor="textSecondary">Setup is not finished. Continue with {journal?.calendarTitle}, or disconnect to choose another calendar. Your existing calendar is kept.</ThemedText> : null}
        {!setupOwnsOperation ? <PrimaryButton title={unfinished ? 'Resume calendar sync' : status.enabled ? 'Save calendar settings' : 'Finish calendar setup'} disabled={working} onPress={() => perform(async () => { if (!status.enabled) await controller.initialSetup(() => unfinished ? controller.syncNow() : controller.saveSettings(settings)); else if (unfinished) await controller.syncNow(); else await controller.saveSettings(settings); setDraft(null); })} /> : null}
        {!unfinished && status.enabled ? button('Sync now / Retry', () => perform(controller.syncNow)) : null}
        {button('Disconnect or change calendar', disconnect, true)}
      </> : null}
      {error || localError ? <View style={card}><ThemedText accessibilityRole="alert" themeColor="error">{localError ?? error}</ThemedText>{available && status?.is_manager && (permissionDenied || localPermissionDenied) ? button('Open phone settings', () => { void Linking.openSettings(); }) : null}{button('Retry status', () => perform(controller.refresh))}</View> : null}
      <ThemedText themeColor="textSecondary">Sync is one-way, while the linked phone is using Meal Planner. Other family members’ changes appear after this phone next opens or refreshes the app. Meals from the past 7 days through the next 90 days are maintained. Older history stays in the calendar.</ThemedText>
      <ThemedText themeColor="textSecondary">Signing out or losing household access stops updates. Exported calendar copies may remain. No calendar password is needed, and unrelated calendar events are never uploaded.</ThemedText>
      {selectedHousehold?.role === 'owner' && status ? <View style={card}>
        <ThemedText style={styles.title}>Calendar manager</ThemedText>
        <ChoicePicker label="Owner" value={owners.find((o) => o.membership_id === target)?.display_name ?? status.manager_name ?? ''} selectedId={target || status.manager_membership_id || undefined} choices={owners.filter((o) => o.membership_id !== status.manager_membership_id).map((o) => ({ id: o.membership_id, label: o.display_name }))} onSelect={setTarget} disabled={working || status.run_pending} />
        <PrimaryButton title="Transfer calendar management" disabled={working || !target || status.run_pending} onPress={() => confirm('Transfer calendar management?', 'This stops sync on the current phone. The new manager must reconnect and confirm a destination. Existing calendar events may remain.', 'Transfer', () => perform(() => controller.transfer(target)))} />
      </View> : null}
    </View>
  </Screen>;
}
const styles = StyleSheet.create({ feedbackFrame: { padding: 16 }, feedback: { borderWidth: 1, borderRadius: 20, padding: 20, gap: 16, elevation: 4 }, content: { gap: 20 }, card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 12 }, title: { fontSize: 19, fontWeight: '600' } });
