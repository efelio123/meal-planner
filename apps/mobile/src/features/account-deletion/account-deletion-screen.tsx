import { useAuth, useSession } from '@clerk/expo';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { Screen, type StackScreenLayout } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { PrimaryButton, SecondaryButton, ThemedInput } from '@/components/themed-controls';
import { ChoicePicker } from '@/features/catalog/choice-picker';
import { useHouseholdState } from '@/hooks/use-household-state';
import { useTheme } from '@/hooks/use-theme';
import { apiOrigin } from '@/auth-config';
import { deletionApi, DeletionError, newChoices, readyToDelete, type DeletionChoice, type DeletionPreview } from './api';
import { saveDeletionReceipt } from './receipt';

type Verification = { level: 'first_factor' | 'second_factor'; strategy: 'email_code' | 'phone_code' | 'totp' | 'backup_code' };
export function CheckRow({ label, checked, disabled, onPress }: { label: string; checked: boolean; disabled?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress} style={styles.check}>
    <ThemedText style={styles.copy}>{label}</ThemedText>
    <SymbolView name={{ ios: checked ? 'checkmark.square.fill' : 'square', android: checked ? 'check_box' : 'check_box_outline_blank', web: checked ? 'check_box' : 'check_box_outline_blank' }} size={24} tintColor={checked ? theme.primary : theme.textSecondary} />
  </Pressable>;
}
export function AccountDeletionScreen({ layout = 'tab-stack' }: { layout?: StackScreenLayout }) {
  const theme = useTheme();
  const { userId, sessionId, getToken } = useAuth();
  const { session } = useSession();
  const { acceptAccountDeletion } = useHouseholdState();
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [choices, setChoices] = useState<DeletionChoice[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [verificationLevel, setVerificationLevel] = useState<Verification['level'] | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [code, setCode] = useState('');
  const request = useRef(false);
  const scope = `${userId}:${sessionId}`;
  const currentScope = useRef(scope);
  useLayoutEffect(() => { currentScope.current = scope; }, [scope]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { setLoading(true); setError(null); setPreview(null); setChoices([]); setAcknowledged(false);
    setVerification(null); setVerificationLevel(null); setCode('');
    void deletionApi.preview(() => getToken({ skipCache: true })).then(result => {
      if (active) { setPreview(result); setChoices(newChoices(result)); }
    }).catch(() => { if (active) setError('We couldn’t load account deletion. Please try again.'); })
      .finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; clearTimeout(timer); };
    // Token renewal must not reset choices/drafts; only identity changes or Retry reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, version]);
  const active = () => mounted.current && currentScope.current === scope;
  const choose = (id: string, update: Partial<DeletionChoice>) => setChoices(rows => rows.map(row => row.household_id === id ? { ...row, ...update } : row));
  const submit = async () => {
    if (request.current || !preview || !readyToDelete(preview, choices, acknowledged) || !userId || !sessionId || !preview.actor_id) return;
    request.current = true; setBusy(true); setError(null);
    const receipt = { origin: apiOrigin, receipt: preview.status_receipt, requestId: preview.request_id, userId, sessionId, actorId: preview.actor_id, householdIds: preview.households.map(home => home.id), accepted: false };
    try {
      // Persist a read-only recovery receipt BEFORE sending the irreversible request.
      await saveDeletionReceipt(receipt);
      if (!active()) return;
      await deletionApi.confirm(() => getToken({ skipCache: true }), preview, choices);
      if (!active()) return;
      await saveDeletionReceipt({ ...receipt, accepted: true }).catch(() => undefined);
      await acceptAccountDeletion(userId, sessionId);
    } catch (reason) {
      if (reason instanceof DeletionError && reason.code === 'ACCOUNT_REVERIFICATION_REQUIRED') {
        if (active()) { setVerificationLevel(reason.level); setVerification(null); setCode(''); }
      } else {
        let accepted = false;
        try { await deletionApi.status(receipt.receipt); accepted = true; } catch { /* A rejected/unreceived request has no job. Keep choices for retry. */ }
        if (accepted || (reason instanceof DeletionError && reason.code === 'ACCOUNT_DELETED')) {
          if (!active()) return;
          await saveDeletionReceipt({ ...receipt, accepted: true }).catch(() => undefined);
          await acceptAccountDeletion(userId, sessionId);
        } else if (active()) setError(reason instanceof DeletionError ? reason.message : 'We couldn’t confirm deletion. Check your connection and retry; your choices are kept.');
      }
    } finally { request.current = false; if (active()) setBusy(false); }
  };
  const startVerification = async () => {
    if (!session || !verificationLevel || busy) return;
    setBusy(true); setError(null);
    try {
      const flow = await session.startVerification({ level: verificationLevel });
      if (verificationLevel === 'first_factor') {
        const factor = flow.supportedFirstFactors?.find(f => f.strategy === 'email_code');
        if (!factor || factor.strategy !== 'email_code') throw new Error('Email verification is not available for this account. Sign in again with your existing method and retry.');
        await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId: factor.emailAddressId });
        if (active()) setVerification({ level: verificationLevel, strategy: 'email_code' });
      } else {
        const factors = flow.supportedSecondFactors ?? [];
        if (factors.some(f => f.strategy === 'totp')) { if (active()) setVerification({ level: verificationLevel, strategy: 'totp' }); }
        else {
          const phone = factors.find(f => f.strategy === 'phone_code');
          if (phone?.strategy === 'phone_code') {
            await session.prepareSecondFactorVerification({ strategy: 'phone_code', phoneNumberId: phone.phoneNumberId });
            if (active()) setVerification({ level: verificationLevel, strategy: 'phone_code' });
          } else if (factors.some(f => f.strategy === 'backup_code')) { if (active()) setVerification({ level: verificationLevel, strategy: 'backup_code' }); }
          else throw new Error('Verify your account with your existing sign-in method, then retry deletion.');
        }
      }
    } catch (reason) { if (active()) setError(reason instanceof Error ? reason.message : 'Verification could not start. Please try again.'); }
    finally { if (active()) setBusy(false); }
  };
  const verifyAndDelete = async () => {
    if (!session || !verification || busy || !code.trim()) return;
    setBusy(true); setError(null);
    try {
      const result = verification.level === 'first_factor'
        ? await session.attemptFirstFactorVerification({ strategy: 'email_code', code: code.trim() })
        : await session.attemptSecondFactorVerification({ strategy: verification.strategy as 'totp' | 'backup_code' | 'phone_code', code: code.trim() });
      if (result.status !== 'complete') throw new Error('Finish verifying your identity before continuing.');
      if (!active()) return;
      setVerificationLevel(null); setVerification(null); setCode('');
      await submit();
    } catch { if (active()) setError('That verification could not be completed. Check the code and try again.'); }
    finally { if (active()) setBusy(false); }
  };
  const locked = busy || verificationLevel !== null;
  return <Screen layout={layout} contentAlignment="top"><View style={styles.content}>
    <ThemedText accessibilityRole="header" type="subtitle">Delete your account</ThemedText>
    <ThemedText>This permanently removes your sign-in and personal account data from Meal Planner. This cannot be undone.</ThemedText>
    {loading ? <ActivityIndicator accessibilityLabel="Loading deletion review" color={theme.activity} /> : null}
    {preview ? <>
      <ThemedText themeColor="textSecondary">Account: {preview.email}</ThemedText>
      {preview.households.map(home => {
        const decision = choices.find(row => row.household_id === home.id)!;
        return <View key={home.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText accessibilityRole="header" style={styles.heading}>{home.name}</ThemedText>
          {home.delete_household ? <>
            <ThemedText>No active members will remain. This household and all its content will be deleted.</ThemedText>
            {home.household_totals ? <ThemedText themeColor="textSecondary">{home.household_totals.household_recipes} recipes · {home.household_totals.catalog_items} Catalog items</ThemedText> : null}
            <CheckRow label={`Delete ${home.name} and its content`} checked={decision.delete_household_acknowledged} disabled={locked} onPress={() => choose(home.id, { delete_household_acknowledged: !decision.delete_household_acknowledged })} />
          </> : <>
            <ThemedText>The household remains for the other members. Your contributions are removed unless you choose to hand them over.</ThemedText>
            <ThemedText themeColor="textSecondary">Your contributions: {home.contributions.household_recipes} recipes · {home.contributions.catalog_items} Catalog items · {home.contributions.household_meal_plan_entries} meals · {home.contributions.shopping_list_items} Shopping rows</ThemedText>
            <ThemedText themeColor="textSecondary">Removal also affects {home.affected_recipes} other recipes, {home.dependent_meals} linked meals and {home.dependent_shopping} linked Shopping rows. Recipes losing ingredients will need review.</ThemedText>
            <CheckRow label={`Leave my contributions with ${home.name}`} checked={decision.handoff} disabled={locked} onPress={() => choose(home.id, { handoff: !decision.handoff })} />
            {home.requires_successor ? <ChoicePicker label="Next household owner" value={home.successors.find(row => row.id === decision.successor_membership_id)?.name ?? 'Choose an owner'} selectedId={decision.successor_membership_id ?? ''} choices={home.successors.map(row => ({ id: row.id, label: row.name }))} onSelect={id => choose(home.id, { successor_membership_id: id })} disabled={locked} /> : null}
          </>}
        </View>;
      })}
      <ThemedText>Widgets and calendar sync lose access. Previously exported calendar events remain in your calendar; you can remove them there. Offline devices clear their local copies when they reconnect.</ThemedText>
      <ThemedText themeColor="textSecondary">Minimal security records are retained for up to 90 days. Private testing backups may still contain earlier data; backup expiry must be finalized before public release. Deleted accounts must be removed again before a backup is put back into use.</ThemedText>
      <CheckRow label="I understand that deleting my account is permanent" checked={acknowledged} disabled={locked} onPress={() => setAcknowledged(value => !value)} />
      {verificationLevel ? <View style={styles.content}>
        <ThemedText accessibilityRole="header" style={styles.heading}>Verify your identity</ThemedText>
        <ThemedText>{verification?.strategy === 'totp' ? 'Enter the code from your authenticator.' : verification?.strategy === 'backup_code' ? 'Enter a backup code.' : 'We’ll use your account’s verification method before deleting it.'}</ThemedText>
        {!verification ? <PrimaryButton title="Start verification" disabled={busy} onPress={() => void startVerification()} /> : <>
          <ThemedInput accessibilityLabel="Account deletion verification code" autoCapitalize="none" autoCorrect={false} textContentType="oneTimeCode" editable={!busy} value={code} onChangeText={setCode} />
          <SecondaryButton destructive title="Verify and delete account" disabled={busy || !code.trim()} onPress={() => void verifyAndDelete()} />
          <SecondaryButton title="Send a new code" disabled={busy} onPress={() => void startVerification()} />
        </>}
        <SecondaryButton title="Cancel verification" disabled={busy} onPress={() => { setVerificationLevel(null); setVerification(null); setCode(''); }} />
      </View> : <SecondaryButton destructive title={busy ? 'Deleting account…' : 'Delete my account'} disabled={busy || !readyToDelete(preview, choices, acknowledged)} onPress={() => Alert.alert('Delete your account?', 'The reviewed account and content changes are permanent.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete my account', style: 'destructive', onPress: () => void submit() }])} />}
    </> : null}
    {busy ? <ActivityIndicator accessibilityLabel="Working on account deletion" color={theme.activity} /> : null}
    {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
    {!busy && (!preview || error) ? <SecondaryButton title="Refresh deletion review" onPress={() => setVersion(value => value + 1)} /> : null}
  </View></Screen>;
}
const styles = StyleSheet.create({ content: { gap: 18 }, card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 12 }, heading: { fontSize: 20, fontWeight: '700' }, check: { flexDirection: 'row', gap: 14, alignItems: 'center', minHeight: 52, paddingVertical: 8 }, copy: { flex: 1 } });
