import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { SecondaryButton } from '@/components/themed-controls';
import { useHouseholdState } from '@/hooks/use-household-state';
import { useTheme } from '@/hooks/use-theme';
import { deletionApi, type DeletionStatus } from './api';
import { loadDeletionReceipt } from './receipt';

export function AccountDeletedScreen() {
  const theme = useTheme(); const { finishAccountDeletion } = useHouseholdState();
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0); const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true; let timer: ReturnType<typeof setTimeout>; let attempts = 0;
    const check = async () => {
      try {
        const receipt = await loadDeletionReceipt();
        if (!receipt) { if (active) setError('Your account access has been removed. Sign out to clear this device.'); return; }
        const next = await deletionApi.status(receipt.receipt);
        if (!active) return; setStatus(next); setError(null);
        if (next.state === 'pending' && attempts++ < 6) timer = setTimeout(() => void check(), 5000);
      } catch { if (active) setError('We couldn’t check the final status. Account access stays removed. Please try again.'); }
    };
    void check(); return () => { active = false; clearTimeout(timer); };
  }, [version]);
  const finish = async () => {
    if (busy) return; setBusy(true); setError(null);
    try { await finishAccountDeletion(); } catch { setError('We couldn’t finish signing out on this phone. Please try again.'); }
    finally { setBusy(false); }
  };
  return <Screen layout="standalone" contentAlignment="center"><View style={styles.content}>
    <ThemedText type="title">{status?.state === 'completed' ? 'Account deleted' : 'Account deletion'}</ThemedText>
    <ThemedText>{status?.state === 'completed' ? 'Your Meal Planner account and sign-in have been deleted.' : 'Your app access has been removed. We’re finishing account deletion. You can return here to check its status.'}</ThemedText>
    {status?.state === 'pending' ? <ActivityIndicator accessibilityLabel="Deletion in progress" color={theme.activity} /> : null}
    <ThemedText themeColor="textSecondary">Previously exported calendar events remain in Calendar. Other offline devices clear cached data when they reconnect.</ThemedText>
    {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
    {status?.state !== 'completed' ? <SecondaryButton title="Check deletion status" disabled={busy} onPress={() => setVersion(value => value + 1)} /> : null}
    <SecondaryButton title={busy ? 'Signing out…' : 'Return to sign in'} disabled={busy} onPress={() => void finish()} />
  </View></Screen>;
}
const styles = StyleSheet.create({ content: { gap: 20 } });
