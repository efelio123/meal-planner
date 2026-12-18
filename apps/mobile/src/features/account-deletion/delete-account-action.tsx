import { useRouter } from 'expo-router';
import { SecondaryButton } from '@/components/themed-controls';
export function DeleteAccountAction() {
  const router = useRouter();
  return <SecondaryButton destructive title="Delete account" onPress={() => router.push('/delete-account')} />;
}
