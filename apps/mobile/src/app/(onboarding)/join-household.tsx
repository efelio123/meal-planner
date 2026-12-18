import { visualStyles } from '@/components/visual-roles';
import { useAuth } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApiError, api, type GetToken } from '@/lib/api';
import { Screen } from '@/components/screen';
import { SignOutAction } from '@/components/sign-out-action';
import { useHouseholdState } from '@/hooks/use-household-state';
import { useTheme } from '@/hooks/use-theme';
import { PrimaryButton as Button, ThemedInput } from '@/components/themed-controls';

type AcceptInvitation = (getToken: GetToken, code: string) => Promise<void>;

export async function acceptInvitationAndRefresh(
  acceptInvitation: AcceptInvitation,
  getToken: GetToken,
  code: string,
  refresh: () => Promise<unknown>,
  navigateHome: () => void,
) {
  await acceptInvitation(getToken, code);
  await refresh();
  navigateHome();
}

export default function JoinHousehold() {
  const theme = useTheme();
  const { getToken } = useAuth();
  const { refresh } = useHouseholdState();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    if (!code.trim()) { setError('Paste the invitation code.'); return; }
    setBusy(true);
    setError(null);
    try {
      await acceptInvitationAndRefresh(api.acceptInvitation, getToken, code.trim(), refresh, () => {
        setCode('');
        router.replace('/');
      });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 410) setError('This invitation has expired.');
      else if (reason instanceof ApiError && reason.status === 403) setError('This invitation was created for a different verified email address.');
      else setError('That invitation code was not accepted. Check it and try again.');
    } finally {
      setBusy(false);
    }
  };

  return <Screen layout="standalone"><View style={styles.content}>
    <Text accessibilityRole="header" style={[visualStyles.entryTitle, { color: theme.text }]}>Join a household</Text>
    <Text style={[styles.body, { color: theme.textSecondary }]}>Paste the development invitation code shared by a household owner.</Text>
    <ThemedInput accessibilityLabel="Invitation code" autoCapitalize="none" autoCorrect={false} onChangeText={setCode} placeholder="Invitation code" value={code} />
    {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.error }]}>{error}</Text> : null}
    <Button disabled={busy} onPress={join} title={busy ? 'Joining…' : 'Join household'} />
    <SignOutAction />
  </View></Screen>;
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  body: { fontSize: 16, lineHeight: 22 },
  error: {},
});
