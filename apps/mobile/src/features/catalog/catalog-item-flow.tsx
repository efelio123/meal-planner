import { Stack, useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { AppBackButton } from '@/components/app-back-button';
import { useTheme } from '@/hooks/use-theme';
import { useNativeSheetFlow } from '@/features/native-sheets/native-sheet-context';
import { nativeSheetRouteOptions } from '@/features/native-sheets/native-sheet-route-options';
import { CatalogItemDetail } from './catalog-item-detail';
import { CatalogItemForm } from './catalog-item-form';
import { CatalogChoiceManagement } from './catalog-choice-management';

type Origin = { routeBase: 'recipes' | 'plan' };
export function CatalogItemFlowLayout() {
  const theme = useTheme(); const router = useRouter(); const flow = useNativeSheetFlow();
  return <Stack screenOptions={{ headerStyle: { backgroundColor: theme.surface }, headerTintColor: theme.text,
    headerTitleStyle: { color: theme.text }, contentStyle: { backgroundColor: theme.screen },
    headerBackButtonDisplayMode: 'minimal', headerLeft: () => <AppBackButton accessibilityLabel="Back" onPress={() => router.back()} /> }}>
    <Stack.Screen name="item/[itemId]/index" options={{ title: 'Item details' }} />
    <Stack.Screen name="item/[itemId]/edit" options={{ title: 'Edit item' }} />
    <Stack.Screen name="choices/[kind]/index" options={{ title: 'Catalog choices' }} />
    <Stack.Screen name="choices/[kind]/create" options={{ title: 'Create choice' }} />
    <Stack.Screen name="choices/[kind]/[choiceId]" options={{ title: 'Edit choice' }} />
    <Stack.Screen name="sheet/choice" options={({ route }) => {
      const id = (route.params as { sheetId?: string } | undefined)?.sheetId;
      return nativeSheetRouteOptions(id ? flow.get(id) : null, theme.elevatedSurface, Platform.OS);
    }} />
  </Stack>;
}
export function IngredientCatalogDetail({ routeBase }: Origin) {
  return <CatalogItemDetail layout="stack-modal" itemRouteBase={`/(app)/(tabs)/${routeBase}/ingredient-catalog/item`} />;
}
export function IngredientCatalogEdit({ routeBase }: Origin) {
  return <CatalogItemForm layout="stack-modal" catalogRouteBase={`${routeBase}/ingredient-catalog`} />;
}
export function IngredientCatalogChoices({ routeBase }: Origin) {
  return <CatalogChoiceManagement layout="stack-modal" catalogRouteBase={`${routeBase}/ingredient-catalog`} />;
}
