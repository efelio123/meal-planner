import { useHouseholdAccess } from '@/features/household-permissions/use-household-access';
import { PermissionNotice } from '@/features/household-permissions/permission-notice';
import type { PermissionAction } from '@/lib/household-permissions';
import { PermissionGate } from '@/features/household-permissions/permission-gate';
import type { RecipeSectionDraft } from './recipe-sections';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useFocusEffect, useRouter } from 'expo-router';

import { EmojiInput, PrimaryButton, ThemedInput } from '@/components/themed-controls';
import { KeyboardAwareSheet } from '@/components/keyboard-aware-sheet';
import { AppBackButton } from '@/components/app-back-button';
import { ThemedText } from '@/components/themed-text';
import { EmojiText } from '@/components/emoji-text';
import { DisclosureChevron, visualStyles } from '@/components/visual-roles';
import { ChoicePicker } from '@/features/catalog/choice-picker';
import { recipeUnitChoices } from '@/features/catalog/recipe-unit-options';
import { categoryEmojiValidationError } from '@/features/catalog/catalog-emoji-validation';
import { useNativeSheetFlow } from '@/features/native-sheets/native-sheet-context';
import { useTheme } from '@/hooks/use-theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api, type CatalogItem, type CatalogUnits, type GetToken } from '@/lib/api';
import { RecipeCover } from './recipe-cover';
import { IngredientAmountInput } from './ingredient-amount-input';
import { useCatalogContext } from '@/features/catalog/catalog-context';
import { isValidRecipeAmount, type RecipeIngredientDraft, type RecipeDraft } from './recipe-form-utils';

export type RecipeFoodChoice = {
  id: string;
  name: string;
  categoryEmoji: string | null;
  recipeUnitCode?: string | null;
  recipeUnitLabel?: string | null;
};

function ingredientAmountError(value: string) {
  return isValidRecipeAmount(value) ? null : 'Enter a positive number or fraction. Put a range in the note.';
}

export function RecipeFoodSheet({ householdId, requiredPermission, expectedFlowScope, getToken, isCurrent, onSelect, onCreate, onImport }: {
  householdId: string;
  requiredPermission: PermissionAction;
  expectedFlowScope: string;
  getToken: GetToken;
  isCurrent: () => boolean;
  onSelect: (food: RecipeFoodChoice, units: CatalogUnits) => void;
  onCreate: (query: string) => void;
  onImport?: () => void;
}) {
  const theme = useTheme();
  const { can, canNow } = useHouseholdAccess();
  const allowed = can(requiredPermission);
  const router = useRouter();
  const flow = useNativeSheetFlow();
  const creatingFood = useRef(false);
  const results = useRef<ScrollViewInstance>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [units, setUnits] = useState<CatalogUnits | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const filtered = useMemo(() => items.filter((item) => item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [items, query]);

  useEffect(() => {
    let active = true;
    void Promise.all([api.catalogItems(getToken, householdId), api.catalogUnits(getToken, householdId)])
      .then(([catalog, catalogUnits]) => {
        if (!active || !isCurrent() || flow.scope !== expectedFlowScope) return;
        setItems(catalog.items.filter((item) => item.item_type === 'food'));
        setUnits(catalogUnits);
      })
      .catch((reason: unknown) => {
        if (active && isCurrent() && flow.scope === expectedFlowScope) setError(reason instanceof ApiError ? reason.message : 'We couldn’t load Food Catalog items. Try again.');
      })
      .finally(() => {
        if (active && isCurrent() && flow.scope === expectedFlowScope) setLoading(false);
      });
    return () => { active = false; };
  }, [expectedFlowScope, flow.scope, getToken, householdId, isCurrent, requestVersion]);

  const retry = () => {
    setLoading(true);
    setError(null);
    setRequestVersion((current) => current + 1);
  };

  return <KeyboardAwareSheet testID="recipe-ingredient-search-sheet" style={{ backgroundColor: theme.elevatedSurface }}>
    <View collapsable={false} testID="recipe-food-header" style={styles.foodHeader}>
      <View style={styles.header}><ThemedText accessibilityRole="header" style={visualStyles.sheetTitle}>Add ingredient</ThemedText><Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); router.back(); }} style={visualStyles.sheetAction}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>Done</ThemedText></Pressable></View>
      <PermissionNotice allowed={allowed} /><ThemedInput accessibilityLabel="Search Food Catalog" onChangeText={(value) => { setQuery(value); results.current?.scrollTo({ y: 0, animated: false }); }} placeholder="Search Food Catalog" returnKeyType="search" value={query} />
    </View>
    <ScrollView ref={results} testID="recipe-food-scroll" automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} keyboardShouldPersistTaps="handled" style={styles.nativeScroll} contentContainerStyle={styles.foodResults}>
      {loading ? <ActivityIndicator accessibilityLabel="Loading Food Catalog" color={theme.activity} /> : null}
      {error ? <View style={styles.errorBlock}><ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText><PrimaryButton disabled={loading} onPress={retry} title="Retry" /></View> : null}
      {!error ? <View testID="recipe-food-results">
        <View style={[styles.foodList, { backgroundColor: theme.screen }]}>
          {filtered.map((food, index) => <Pressable key={food.id} accessibilityRole="button" disabled={!allowed} onPress={() => { if (canNow(requiredPermission) && units) onSelect({ id: food.id, name: food.name, categoryEmoji: null, recipeUnitCode: food.recipe_measurement_unit_code, recipeUnitLabel: food.recipe_measurement_unit_label }, units); }} style={[styles.foodRow, index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <ThemedText style={styles.foodName}>{food.name}</ThemedText><ThemedText themeColor="textSecondary">{food.category_name ?? 'Uncategorized'}</ThemedText>
          </Pressable>)}
          {!loading && filtered.length === 0 ? <ThemedText themeColor="textSecondary" style={styles.emptyFood}>{query.trim() ? 'No Food items match your search.' : 'No Food items in this household yet.'}</ThemedText> : null}
        </View>
      </View> : null}
    </ScrollView>
    <View collapsable={false} testID="recipe-food-footer" style={styles.foodFooter}>
      <PermissionGate action="catalog.items.create"><Pressable accessibilityRole="button" onPress={() => {
        if (creatingFood.current || !canNow(requiredPermission) || !isCurrent() || flow.scope !== expectedFlowScope) return;
        creatingFood.current = true;
        Keyboard.dismiss();
        // The editor replaces this search sheet with its Food form, retaining
        // the editor beneath it without a separate asynchronous dismissal.
        onCreate(query.trim());
      }} style={[styles.createAction, { borderTopColor: theme.border }]}><SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus.circle', android: 'add_circle', web: 'add_circle' }} size={24} tintColor={theme.link} /><ThemedText themeColor="link" style={styles.createLabel}>Create Food item in Catalog</ThemedText><DisclosureChevron variant="action" /></Pressable></PermissionGate>
      {onImport ? <Pressable accessibilityRole="button" onPress={() => {
        if (!creatingFood.current && canNow(requiredPermission) && isCurrent() && flow.scope === expectedFlowScope) onImport();
      }} style={[styles.createAction, { borderTopColor: theme.border }]}><SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'square.and.arrow.down', android: 'download', web: 'download' }} size={24} tintColor={theme.link} /><ThemedText themeColor="link" style={styles.createLabel}>Import from recipe</ThemedText><DisclosureChevron variant="action" /></Pressable> : null}
    </View>
  </KeyboardAwareSheet>;
}

export function RecipeIngredientDetailsSheet({ food, initialDraft, existingKey, returnToSearch, householdId, requiredPermission, expectedFlowScope, getToken, isCurrent, initialUnits, unitSheetRoute, sectionSheetRoute, catalogItemRoute, sections = [], onSave }: {
  food: RecipeFoodChoice;
  initialDraft: RecipeIngredientDraft;
  existingKey: string | null;
  returnToSearch: boolean;
  householdId: string;
  requiredPermission: PermissionAction;
  expectedFlowScope: string;
  getToken: GetToken;
  isCurrent: () => boolean;
  initialUnits: CatalogUnits | null;
  unitSheetRoute: string;
  sections?: RecipeSectionDraft[];
  sectionSheetRoute?: string;
  catalogItemRoute?: string;
  onSave: (draft: RecipeIngredientDraft, key: string | null) => boolean | void;
}) {
  const theme = useTheme();
  const { can, canNow } = useHouseholdAccess();
  const allowed = can(requiredPermission);
  const router = useRouter();
  const flow = useNativeSheetFlow();
  const [draft, setDraft] = useState(initialDraft);
  const { revision: catalogRevision } = useCatalogContext();
  const [currentFood, setCurrentFood] = useState(food);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const catalogRefreshKey = `${catalogRevision}:${catalogRetry}`;
  const appliedCatalogRefresh = useRef(catalogRefreshKey);
  useFocusEffect(useCallback(() => {
    if (appliedCatalogRefresh.current === catalogRefreshKey) return;
    let active = true;
    void api.catalogItem(getToken, householdId, food.id).then(({ item }) => {
      if (!active || !isCurrent() || flow.scope !== expectedFlowScope) return;
      if (item.household_id !== householdId || item.item_type !== 'food') {
        setCatalogUnavailable(true); setCatalogError('This item is no longer available as Food. Go back and choose another ingredient.'); return;
      }
      appliedCatalogRefresh.current = catalogRefreshKey;
      setCurrentFood((current) => ({ ...current, name: item.name }));
      // Catalog edits update identity/labels, never the user's recipe-specific measurements.
      setDraft((current) => ({ ...current, catalogItemName: item.name }));
      setCatalogUnavailable(false); setCatalogError(null);
    }).catch(() => {
      if (active && isCurrent() && flow.scope === expectedFlowScope) {
        setCatalogUnavailable(true); setCatalogError('We couldn’t refresh this Catalog item. Your ingredient draft is kept.');
      }
    });
    return () => { active = false; };
  }, [catalogRefreshKey, expectedFlowScope, flow.scope, food.id, getToken, householdId, isCurrent]));
  const [units, setUnits] = useState<CatalogUnits | null>(initialUnits);
  const [loadingUnits, setLoadingUnits] = useState(!initialUnits);
  const [unitError, setUnitError] = useState<string | null>(null);
  const [retryUnits, setRetryUnits] = useState(0);
  const [sectionError, setSectionError] = useState('');
  const submitted = useRef(false);
  const amountError = ingredientAmountError(draft.amount);
  const unitChoices = recipeUnitChoices(units?.recipe_measurement_units ?? []);
  const saveDisabled = !allowed || catalogUnavailable || Boolean(amountError) || loadingUnits || Boolean(unitError);

  useEffect(() => {
    if (initialUnits) return;
    let active = true;
    void api.catalogUnits(getToken, householdId).then((nextUnits) => {
      if (active && isCurrent() && flow.scope === expectedFlowScope) setUnits(nextUnits);
    }).catch((reason: unknown) => {
      if (active && isCurrent() && flow.scope === expectedFlowScope) setUnitError(reason instanceof ApiError ? reason.message : 'We couldn’t load recipe units. Try again.');
    }).finally(() => {
      if (active && isCurrent() && flow.scope === expectedFlowScope) setLoadingUnits(false);
    });
    return () => { active = false; };
  }, [expectedFlowScope, flow.scope, getToken, householdId, initialUnits, isCurrent, retryUnits]);

  const dismissCount = returnToSearch ? 2 : 1;
  const retryUnitLoad = () => {
    setLoadingUnits(true);
    setUnitError(null);
    setRetryUnits((current) => current + 1);
  };
  const save = () => {
    if (!canNow(requiredPermission) || saveDisabled || submitted.current) return;
    if (!isCurrent() || flow.scope !== expectedFlowScope) return;
    if (onSave(draft, existingKey) === false) { setSectionError('This ingredient or section changed. Close this sheet and try again.'); return; }
    submitted.current = true;
    Keyboard.dismiss();
    router.dismiss(dismissCount);
  };

  return <ScrollView testID="recipe-ingredient-details-scroll" automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} contentContainerStyle={styles.nativeContent} keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} keyboardShouldPersistTaps="handled" style={[styles.nativeScroll, { backgroundColor: theme.elevatedSurface }]}>
      <View style={styles.header}>
        <AppBackButton accessibilityLabel={returnToSearch ? 'Back to Food Catalog' : 'Back to recipe'} onPress={() => { Keyboard.dismiss(); router.back(); }} />
        <ThemedText accessibilityRole="header" style={visualStyles.sheetTitle}>Ingredient details</ThemedText>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: saveDisabled }} disabled={saveDisabled} onPress={save} style={visualStyles.sheetAction}><ThemedText themeColor={saveDisabled ? 'textSecondary' : 'link'} style={visualStyles.sheetActionText}>{existingKey === null ? 'Add' : 'Save'}</ThemedText></Pressable>
      </View>
        <PermissionNotice allowed={allowed} /><Pressable accessibilityRole="button" accessibilityLabel={`View ${currentFood.name} in Catalog`} disabled={!catalogItemRoute} onPress={() => {
          if (!catalogItemRoute || !isCurrent() || flow.scope !== expectedFlowScope) return;
          Keyboard.dismiss(); router.push({ pathname: `${catalogItemRoute}/${food.id}`, params: {} } as never);
        }} style={[styles.selectedFoodCard, { backgroundColor: theme.screen }]}><View style={[styles.foodInitial, { backgroundColor: theme.surfaceSelected }]}><ThemedText>{currentFood.name.slice(0, 1).toUpperCase()}</ThemedText></View><View style={styles.foodSummary}><ThemedText style={styles.foodName}>{currentFood.name}</ThemedText><ThemedText themeColor="textSecondary">Food Catalog item</ThemedText></View>{catalogItemRoute ? <DisclosureChevron /> : null}</Pressable>
        {catalogError ? <View style={styles.errorBlock}><ThemedText accessibilityRole="alert" themeColor="error">{catalogError}</ThemedText><PrimaryButton title="Retry Catalog item" onPress={() => setCatalogRetry((current) => current + 1)} /></View> : null}
        <View style={styles.splitFields}>
          <View style={styles.field}><ThemedText themeColor="textSecondary">Amount</ThemedText><IngredientAmountInput editable={allowed} onChangeText={(amount) => setDraft((current) => ({ ...current, amount }))} value={draft.amount} /></View>
          <View style={styles.field}><ChoicePicker label="Unit" choices={unitChoices} searchable selectedId={draft.customUnitLabel ? '__custom__' : draft.unitCode || ''} value={draft.customUnitLabel || draft.unitLabel || 'No unit'} emptyChoiceLabel="No unit" disabled={!allowed || loadingUnits || Boolean(unitError)} onOpen={Keyboard.dismiss} onSelect={(unitCode) => { const choice = units?.recipe_measurement_units.find((unit) => unit.code === unitCode); setDraft((current) => ({ ...current, unitCode, unitLabel: choice?.label ?? '', customUnitLabel: '' })); }} onCustomSelect={(customUnitLabel) => setDraft((current) => ({ ...current, customUnitLabel, unitCode: '', unitLabel: '' }))} sheetRoute={unitSheetRoute} /></View>
        </View>
        {loadingUnits ? <ActivityIndicator accessibilityLabel="Loading recipe units" color={theme.activity} /> : null}
        {unitError ? <View style={styles.errorBlock}><ThemedText accessibilityRole="alert" themeColor="error">{unitError}</ThemedText><PrimaryButton disabled={loadingUnits} onPress={retryUnitLoad} title="Retry units" /></View> : null}
        {sections.length ? <ChoicePicker disabled={!allowed} label="Section" sheetRoute={sectionSheetRoute} choices={sections.map((s) => ({ id: s.key, label: s.name }))} selectedId={draft.sectionKey ?? ''} value={sections.find((s) => s.key === draft.sectionKey)?.name ?? 'No section'} emptyChoiceLabel="No section" onOpen={Keyboard.dismiss} onSelect={(key) => setDraft((current) => ({ ...current, sectionKey: key || null }))} /> : null}
        {sectionError ? <ThemedText accessibilityRole="alert" themeColor="error">{sectionError}</ThemedText> : null}
        <View style={styles.field}><ThemedText themeColor="textSecondary">Note (optional)</ThemedText><ThemedInput editable={allowed} accessibilityLabel="Ingredient note" onChangeText={(note) => setDraft((current) => ({ ...current, note }))} placeholder="e.g. finely chopped, to taste" value={draft.note} /></View>
        {amountError ? <ThemedText accessibilityRole="alert" themeColor="error">{amountError}</ThemedText> : null}
        <PrimaryButton disabled={saveDisabled} onPress={save} title={existingKey === null ? 'Add ingredient' : 'Save ingredient'} />
  </ScrollView>;
}

export function RecipeCoverSheet({ draft, onChooseInitials, onChooseEmoji }: {
  draft: RecipeDraft;
  onChooseInitials: () => void;
  onChooseEmoji: () => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  return <ScrollView style={[styles.nativeScroll, { backgroundColor: theme.elevatedSurface }]} contentContainerStyle={styles.coverContent}>
    <View style={styles.header}><ThemedText accessibilityRole="header" style={visualStyles.sheetTitle}>Recipe cover</ThemedText><Pressable accessibilityLabel="Done choosing recipe cover" accessibilityRole="button" onPress={() => router.back()} style={visualStyles.sheetAction}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>Done</ThemedText></Pressable></View>
    <View style={styles.coverPreview}><RecipeCover recipe={{ name: draft.name || 'Recipe', cover_kind: draft.coverKind, cover_emoji: draft.coverEmoji || null }} size="row" /><View style={styles.foodSummary}><ThemedText style={styles.foodName}>{draft.name || 'Recipe name'}</ThemedText><ThemedText themeColor="textSecondary">Cover preview</ThemedText></View></View>
    <View style={[styles.choiceGroup, { backgroundColor: theme.screen }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: draft.coverKind === 'initials' }} onPress={() => { onChooseInitials(); router.back(); }} style={[styles.choiceRow, { borderBottomColor: theme.border }]}><ThemedText themeColor="link" style={styles.choiceIcon}>T</ThemedText><View style={styles.foodSummary}><ThemedText style={styles.foodName}>Use initials</ThemedText><ThemedText themeColor="textSecondary">Default · follows the recipe name</ThemedText></View>{draft.coverKind === 'initials' ? <ThemedText themeColor="link">✓</ThemedText> : null}</Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: draft.coverKind === 'emoji' }} onPress={onChooseEmoji} style={styles.choiceRow}><EmojiText size={26} themeColor="link" style={styles.choiceIcon}>☺</EmojiText><View style={styles.foodSummary}><ThemedText style={styles.foodName}>Use emoji</ThemedText><ThemedText themeColor="textSecondary">Type or paste one emoji</ThemedText></View>{draft.coverKind === 'emoji' ? <ThemedText themeColor="link">✓</ThemedText> : null}</Pressable>
    </View>
  </ScrollView>;
}

export function RecipeEmojiSheet({ value, onUse, onClear }: { value: string; onUse: (emoji: string) => void; onClear: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [emoji, setEmoji] = useState(value);
  const error = emoji ? categoryEmojiValidationError(emoji) : null;
  const clear = () => { onClear(); router.dismiss(2); };
  // The native formSheet owns the frame. One scroll view owns keyboard insets;
  // a flex-fill child inside a content-height wrapper can collapse on iOS.
  return <ScrollView testID="recipe-emoji-scroll" style={[styles.nativeScroll, { backgroundColor: theme.elevatedSurface }]}
    contentContainerStyle={[styles.nativeContent, { paddingBottom: insets.bottom + 16 }]}
    automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
    automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} keyboardShouldPersistTaps="handled"
    keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View style={styles.header}><AppBackButton accessibilityLabel="Back to recipe cover choices" onPress={() => router.back()} /><ThemedText accessibilityRole="header" style={visualStyles.sheetTitle}>Recipe emoji</ThemedText><Pressable accessibilityRole="button" onPress={() => router.back()} style={visualStyles.sheetAction}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>Cancel</ThemedText></Pressable></View>
      <View style={[styles.emojiPreview, { backgroundColor: theme.surfaceSelected }]}><EmojiText size={52}>{emoji || '🙂'}</EmojiText></View>
      <View style={styles.field}><ThemedText themeColor="textSecondary">Emoji</ThemedText><EmojiInput accessibilityLabel="Recipe emoji" autoCapitalize="none" autoCorrect={false} onChangeText={setEmoji} placeholder="Enter or paste one emoji" returnKeyType="done" value={emoji} /></View>
      <ThemedText themeColor="textSecondary">Enter or paste one emoji.</ThemedText>
      {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
      <View style={styles.actions}><Pressable accessibilityRole="button" onPress={clear} style={visualStyles.sheetAction}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>Clear</ThemedText></Pressable><Pressable accessibilityRole="button" onPress={() => router.back()} style={visualStyles.sheetAction}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>Cancel</ThemedText></Pressable><PrimaryButton disabled={!emoji.trim() || Boolean(error)} onPress={() => { onUse(emoji.trim()); router.dismiss(2); }} title="Use emoji" /></View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  foodHeader: { gap: 16, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 16 },
  foodResults: { paddingHorizontal: 22, paddingBottom: 16 },
  foodFooter: { paddingHorizontal: 22, paddingBottom: 12 },
  coverContent: { gap: 12, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12 },
  nativeScroll: { flex: 1 },
  nativeContent: { gap: 16, paddingBottom: 32, paddingHorizontal: 22, paddingTop: 28 },
  sheet: { flex: 1, gap: 12, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 12 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between', minHeight: 44 },
  foodList: { borderRadius: 16, overflow: 'hidden' },
  foodRow: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 12 },
  foodName: { fontSize: 16, fontWeight: '700' },
  emptyFood: { padding: 16 },
  createAction: { alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, minHeight: 58, paddingTop: 8 },
  createLabel: { flex: 1 },
  errorBlock: { gap: 8 },
  selectedFoodCard: { alignItems: 'center', borderRadius: 14, flexDirection: 'row', gap: 12, padding: 12 },
  foodInitial: { alignItems: 'center', borderRadius: 12, height: 52, justifyContent: 'center', width: 52 },
  foodSummary: { flex: 1, gap: 3 },
  splitFields: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, gap: 8 },
  coverPreview: { alignItems: 'center', flexDirection: 'row', gap: 14, paddingVertical: 4 },
  choiceGroup: { borderRadius: 16, overflow: 'hidden' },
  choiceRow: { alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 74, paddingHorizontal: 16 },
  choiceIcon: { fontSize: 26, width: 36 },
  emojiPreview: { alignItems: 'center', alignSelf: 'center', borderRadius: 20, height: 96, justifyContent: 'center', width: 96 },
  actions: { alignItems: 'center', flexDirection: 'row', gap: 14, justifyContent: 'space-between', marginTop: 'auto', paddingBottom: 8 },
});
