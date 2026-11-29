import { visualStyles } from '@/components/visual-roles';
import { useSignIn, useSignUp } from '@clerk/expo';
import { type Href, Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText as Text } from '@/components/themed-text';
import { PrimaryButton as Button, ThemedInput } from '@/components/themed-controls';
import { validateDisplayName } from '@/features/identity/display-name';

type Mode = 'sign-in' | 'sign-up';

type ClerkEmailCodeResult = { error: unknown | null };

type SignInEmailCodeClient = {
  create: (parameters: { identifier: string }) => Promise<ClerkEmailCodeResult>;
  emailCode: { sendCode: () => Promise<ClerkEmailCodeResult> };
};

type SignUpEmailCodeClient = {
  create: (parameters: { emailAddress: string; firstName: string }) => Promise<ClerkEmailCodeResult>;
  verifications: { sendEmailCode: () => Promise<ClerkEmailCodeResult> };
};

export async function createSignInAndSendCode(
  signIn: SignInEmailCodeClient,
  emailAddress: string,
) {
  const creation = await signIn.create({ identifier: emailAddress });
  if (creation.error) return { source: 'creation' as const, result: creation };
  return { source: 'send' as const, result: await signIn.emailCode.sendCode() };
}

export async function createSignUpAndSendCode(
  signUp: SignUpEmailCodeClient,
  emailAddress: string,
  firstName: string,
) {
  const creation = await signUp.create({ emailAddress, firstName });
  if (creation.error) return { source: 'creation' as const, result: creation };
  return { source: 'send' as const, result: await signUp.verifications.sendEmailCode() };
}

export function messageFor(error: unknown, fallback: string) {
  if (
    error
    && typeof error === 'object'
    && 'longMessage' in error
    && typeof error.longMessage === 'string'
    && error.longMessage.trim()
  ) {
    return error.longMessage.trim();
  }
  return fallback;
}

export function AuthEmailCodeForm({ mode }: { mode: Mode }) {
  const theme = useTheme();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    const emailAddress = email.trim();
    if (!emailAddress) { setError('Enter your email address.'); return; }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'sign-in') {
        const operation = codeSent
          ? { source: 'send' as const, result: await signIn.emailCode.sendCode() }
          : await createSignInAndSendCode(signIn, emailAddress);
        if (operation.result.error) {
          const fallback = operation.source === 'creation'
            ? 'We could not start sign-in. Check your email address and try again.'
            : 'We could not send a verification code. Please try again.';
          setError(messageFor(operation.result.error, fallback));
          return;
        }
      } else if (!codeSent) {
        const nameResult = validateDisplayName(displayName);
        if (!nameResult.value) { setError(nameResult.error); return; }
        const operation = await createSignUpAndSendCode(signUp, emailAddress, nameResult.value);
        if (operation.result.error) {
          const fallback = operation.source === 'creation'
            ? 'We could not start sign-up. Check your details and try again.'
            : 'We could not send a verification code. Please try again.';
          setError(messageFor(operation.result.error, fallback));
          return;
        }
      } else {
        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) { setError(messageFor(sendResult.error, 'We could not send a verification code. Please try again.')); return; }
      }
      setCodeSent(true);
      setResendSeconds(30);
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (resendSeconds === 0) return;
    const timer = setTimeout(() => setResendSeconds((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const verifyCode = async () => {
    if (!code.trim()) { setError('Enter the verification code.'); return; }
    setBusy(true);
    setError(null);
    try {
      const verification = mode === 'sign-in'
        ? await signIn.emailCode.verifyCode({ code: code.trim() })
        : await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (verification.error) { setError(messageFor(verification.error, 'We could not verify that code. Please try again.')); return; }
      const finalization = mode === 'sign-in' ? await signIn.finalize() : await signUp.finalize();
      if (finalization.error) { setError(messageFor(finalization.error, 'We could not complete sign-in. Please try again.')); return; }
      router.replace('/');
    } finally { setBusy(false); }
  };

  const alternate = mode === 'sign-in' ? '/(auth)/sign-up' : '/(auth)/sign-in';
  const alternateText = mode === 'sign-in' ? 'Need an account? Sign up' : 'Already have an account? Sign in';
  return (
    <Screen layout="standalone">
      <View style={styles.content}>
        <Text accessibilityRole="header" style={[visualStyles.entryTitle, { color: theme.text }]}>{mode === 'sign-in' ? 'Welcome back' : 'Create your account'}</Text>
        <Text style={styles.description}>We’ll send a verification code to your email. No password needed.</Text>
        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.error }]}>{error}</Text> : null}
        {!codeSent ? <>
          <ThemedInput accessibilityLabel="Email address" autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="you@example.com" value={email} />
          {mode === 'sign-up' ? <ThemedInput accessibilityLabel="Display name" autoCapitalize="words" editable={!busy} maxLength={160} onChangeText={setDisplayName} placeholder="Display name" value={displayName} /> : null}
          <Button disabled={busy} onPress={() => void sendCode()} title={busy ? 'Sending…' : 'Send code'} />
        </> : <>
          <ThemedInput accessibilityLabel="Verification code" autoComplete="one-time-code" keyboardType="number-pad" onChangeText={setCode} placeholder="Verification code" value={code} />
          <Button disabled={busy} onPress={() => void verifyCode()} title={busy ? 'Verifying…' : 'Verify and continue'} />
          <Button disabled={busy || resendSeconds > 0} onPress={() => void sendCode()} title={resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'} />
        </>}
        <Link href={alternate as Href} style={{ color: theme.link }}>{alternateText}</Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  description: { fontSize: 16, lineHeight: 22 },
  error: { fontSize: 15 },
});
