import { router } from 'expo-router';
import { SecondaryButton } from '@/components/themed-controls';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { SignOutAction } from '@/components/sign-out-action';
import { ThemedText } from '@/components/themed-text';
import { useHouseholdState } from '@/hooks/use-household-state';

export default function MyAccountRoute() {
  const { me } = useHouseholdState();
  const name = me?.user.display_name.trim() || 'Unavailable';
  return (
    <Screen layout="tab-stack" contentAlignment="top">
      <View style={styles.content}>
        <ThemedText accessibilityRole="header" type="subtitle">Account information</ThemedText>
        <ThemedText>{name}</ThemedText>
        {me?.user.email ? <ThemedText themeColor="textSecondary">{me.user.email}</ThemedText> : null}
        <SignOutAction />
        <SecondaryButton destructive title="Delete account" onPress={() => router.push('/(app)/(tabs)/profile/delete-account')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { gap: 16 } });
