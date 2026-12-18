import { PermissionGate } from '@/features/household-permissions/permission-gate';
import { useHouseholdAccess } from '@/features/household-permissions/use-household-access';
import { PermissionNotice } from '@/features/household-permissions/permission-notice';
import { useAuth } from '@clerk/expo';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import { PrimaryButton, ThemedInput } from '@/components/themed-controls';
import { Screen, type StackScreenLayout } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { MoreDetailsToggle } from '@/components/visual-roles';
import { useTheme } from '@/hooks/use-theme';
import { useHouseholdState } from '@/hooks/use-household-state';
import { ApiError, api, type CatalogCategory, type CatalogItem, type CatalogItemInput, type CatalogItemType, type CatalogShoppingUnit, type CatalogUnits, type GetToken, type RecipeMeasurementUnit } from '@/lib/api';
import { ChoicePicker, type ChoiceOption } from './choice-picker';
import { useCatalogContext, type CatalogChoiceKind } from './catalog-context';
import { useRecipeContext } from '@/features/recipes/recipe-context';
import { useShoppingContextOptional } from '@/features/shopping-list/shopping-context';
import { initialCreateName, namePrefillParams, namePrefillScope, type NamePrefillParams } from './catalog-name-prefill';
import { recipeUnitChoices } from './recipe-unit-options';

type FormState = {
  name: string;
  itemType: CatalogItemType;
  categoryId: string;
  shoppingUnitId: string;
  storeId: string;
  sectionId: string;
  recipeDimension: RecipeMeasurementUnit['dimension'] | '';
  recipeUnitCode: string;
};
const emptyForm: FormState = { name: '', itemType: 'food', categoryId: '', shoppingUnitId: '', storeId: '', sectionId: '', recipeDimension: '', recipeUnitCode: '' };

function byName(choices: { id: string; name: string }[]) { return choices.map((choice) => ({ id: choice.id, label: choice.name })); }
function unitId(choice: CatalogShoppingUnit) { return choice.id ? `custom:${choice.id}` : `built-in:${choice.code}`; }

export function CatalogItemForm({ layout, recipeIngredientMode = false, recipeRouteBase = 'recipes', shoppingOriginMode = false, shoppingRouteBase = 'shopping', recipeUnitSheetRoute, catalogRouteBase }: { layout: StackScreenLayout; recipeIngredientMode?: boolean; recipeRouteBase?: 'recipes' | 'plan'; shoppingOriginMode?: boolean; shoppingRouteBase?: 'shopping' | 'plan'; recipeUnitSheetRoute?: string; catalogRouteBase?: string }) {
  const { getToken, selectedHousehold } = useHouseholdState();
  const theme = useTheme();
  const { sessionId, userId } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<NamePrefillParams & { itemId?: string; originScope?: string; shoppingOriginScope?: string }>();
  const itemId = typeof params.itemId === 'string' ? params.itemId : null;
  const { can, canNow } = useHouseholdAccess();
  const permission = itemId ? 'catalog.items.edit' : 'catalog.items.create';
  const allowed = can(permission);
  const { changeKind, choiceResult, markChanged, revision, setChoiceResult } = useCatalogContext();
  const { setCreatedFood } = useRecipeContext();
  const shoppingContext = useShoppingContextOptional();
  const householdId = selectedHousehold?.id ?? null;
  const prefillScope = namePrefillScope(userId, sessionId, householdId);
  const [form, setForm] = useState<FormState>(() => ({ ...emptyForm, name: initialCreateName(params, prefillScope, Boolean(itemId)) }));
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string }[] | undefined>();
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [units, setUnits] = useState<CatalogUnits | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadedItemScope, setLoadedItemScope] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [moreDetails, setMoreDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectionMessage, setSelectionMessage] = useState<string | null>(null);
  const itemNameRef = useRef<TextInputInstance>(null);
  const formRef = useRef(form);
  const updateForm = useCallback((update: FormState | ((current: FormState) => FormState)) => {
    const next = typeof update === 'function' ? update(formRef.current) : update;
    formRef.current = next;
    setForm(next);
  }, []);
  const latestGetToken = useRef<GetToken>(getToken);
  const loadGeneration = useRef(0);
  const mounted = useRef(true);
  const scope = `${userId ?? ''}:${sessionId ?? ''}:${householdId ?? ''}:${itemId ?? ''}`;
  const scopeRef = useRef(scope);
  const previousScope = useRef(scope);

  useEffect(() => { latestGetToken.current = getToken; }, [getToken]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; loadGeneration.current += 1; };
  }, []);
  useLayoutEffect(() => {
    scopeRef.current = scope;
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    loadGeneration.current += 1;
    updateForm(emptyForm);
    setCategories([]);
    setStores([]);
    setSections(undefined);
    setUnits(null);
    setError(null);
    setSelectionMessage(null);
    setLoadedItemScope(null);
    setInitialLoading(true);
  }, [scope, updateForm]);

  const loadChoices = useCallback(async (includeItem: boolean) => {
    if (!householdId) return null;
    const generation = ++loadGeneration.current;
    const startedScope = scope;
    setInitialLoading(true);
    setError(null);
    if (includeItem) setLoadedItemScope(null);
    try {
      const [categoryResult, storeResult, unitResult, itemResult] = await Promise.all([
        api.catalogCategories(() => latestGetToken.current(), householdId),
        api.catalogStores(() => latestGetToken.current(), householdId),
        api.catalogUnits(() => latestGetToken.current(), householdId),
        includeItem && itemId ? api.catalogItem(() => latestGetToken.current(), householdId, itemId) : Promise.resolve(null),
      ]);
      if (!mounted.current || generation !== loadGeneration.current || startedScope !== scopeRef.current) return;
      setCategories(categoryResult.categories);
      setStores(storeResult.stores);
      setSections(storeResult.sections);
      setUnits(unitResult);
      const current = itemResult ? formFromItem(itemResult.item) : formRef.current;
      if (itemResult) setLoadedItemScope(startedScope);
      const nextForm = (() => {
        const categoryExists = !current.categoryId || categoryResult.categories.some((category) => category.id === current.categoryId && category.item_type === current.itemType);
        const storeExists = !current.storeId || storeResult.stores.some((store) => store.id === current.storeId);
        const shoppingUnitExists = !current.shoppingUnitId
          || (current.shoppingUnitId.startsWith('custom:')
            ? unitResult.shopping_units.household.some((unit) => `custom:${unit.id}` === current.shoppingUnitId)
            : unitResult.shopping_units.built_in.some((unit) => `built-in:${unit.code}` === current.shoppingUnitId));
        if (!categoryExists || !storeExists || !shoppingUnitExists) {
          setSelectionMessage('A selected category, store, or shopping unit is no longer active. Choose a replacement or leave it unselected.');
        }
        return {
          ...current,
          categoryId: categoryExists ? current.categoryId : '',
          storeId: storeExists ? current.storeId : '',
          shoppingUnitId: shoppingUnitExists ? current.shoppingUnitId : '',
        };
      })();
      updateForm(nextForm);
      return { categories: categoryResult.categories, stores: storeResult.stores, units: unitResult };
    } catch (reason) {
      if (mounted.current && generation === loadGeneration.current && startedScope === scopeRef.current) setError(reason instanceof ApiError ? reason.message : 'We couldn’t load catalog choices. Please try again.');
      return null;
    } finally {
      if (mounted.current && generation === loadGeneration.current && startedScope === scopeRef.current) setInitialLoading(false);
    }
  }, [householdId, itemId, scope, updateForm]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadChoices(Boolean(itemId)); }, 0);
    return () => clearTimeout(timer);
  }, [loadChoices, itemId]);
  useEffect(() => {
    if (choiceResult && (!choiceResult.itemType || choiceResult.itemType === form.itemType)) {
      const result = choiceResult;
      const timer = setTimeout(() => {
        if (result.kind === 'category') updateForm((current) => ({ ...current, categoryId: result.id }));
        if (result.kind === 'store-section') updateForm((current) => ({ ...current, sectionId: result.id }));
        if (result.kind === 'store') updateForm((current) => ({ ...current, storeId: result.id }));
        if (result.kind === 'shopping-unit') updateForm((current) => ({ ...current, shoppingUnitId: `custom:${result.id}` }));
        setChoiceResult(null);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [choiceResult, form.itemType, setChoiceResult, updateForm]);
  useEffect(() => {
    if (!revision || (changeKind !== 'choices' && changeKind !== 'all')) return;
    const timer = setTimeout(() => { void loadChoices(false); }, 0);
    return () => clearTimeout(timer);
  }, [changeKind, loadChoices, revision]);

  const shoppingChoices: ChoiceOption[] = units ? [
    ...units.shopping_units.built_in.map((unit) => ({
      id: unitId(unit),
      label: unit.label,
      group: unit.unit_group === 'package_count' ? 'Built-in package/count · read-only' : 'Built-in measured · read-only',
    })),
    ...units.shopping_units.household.map((unit) => ({ id: unitId(unit), label: `Household · ${unit.label}`, group: 'Household-created' })),
  ] : [];
  const categoryChoices: ChoiceOption[] = categories.filter((category) => category.item_type === form.itemType).map((category) => ({ id: category.id, label: category.name, emoji: category.emoji }));
  const storeChoices = byName(stores);
  const recipeChoices = recipeUnitChoices(units?.recipe_measurement_units ?? []);
  const selectedCategoryOption = categoryChoices.find((choice) => choice.id === form.categoryId);
  const selectedCategory = selectedCategoryOption ? `${selectedCategoryOption.emoji ? `${selectedCategoryOption.emoji} ` : ''}${selectedCategoryOption.label}` : '';
  const selectedStore = storeChoices.find((choice) => choice.id === form.storeId)?.label ?? '';
  const selectedUnit = shoppingChoices.find((choice) => choice.id === form.shoppingUnitId)?.label ?? '';
  const selectedRecipeUnit = recipeChoices.find((choice) => choice.id === form.recipeUnitCode)?.label ?? '';
  const choiceSheetRoute = catalogRouteBase ? `/${catalogRouteBase}/sheet/choice` : recipeIngredientMode ? `/${recipeRouteBase}/sheet/choice`
    : shoppingOriginMode ? (shoppingRouteBase === 'plan' ? '/plan/sheet/shopping-choice' : '/shopping/sheet/choice') : '/catalog/sheet/choice';
  const routeToChoices = (kind: CatalogChoiceKind, mode: 'create' | 'manage', query = '') => {
    const suffix = mode === 'create' ? '/create' : '';
    const base = catalogRouteBase ? `/(app)/(tabs)/${catalogRouteBase}/choices` : recipeIngredientMode ? `/(app)/(tabs)/${recipeRouteBase}/catalog-choices`
      : shoppingOriginMode ? (shoppingRouteBase === 'plan' ? '/(app)/(tabs)/plan/shopping-choices' : '/(app)/(tabs)/shopping/choices') : '/(app)/(tabs)/catalog/choices';
    const destination = { pathname: `${base}/${kind}${suffix}`, params: {
      ...(kind === 'category' ? { itemType: form.itemType } : {}),
      ...(mode === 'create' ? namePrefillParams(query, prefillScope) : {}),
      ...(shoppingOriginMode ? { returnToChoicePicker: '1' } : {}),
    } };
    if (shoppingOriginMode) router.push(destination as never);
    else router.replace(destination as never);
  };

  const save = async () => {
    if (!canNow(permission)) return;
    if (itemId && loadedItemScope !== scope) return;
    if (!householdId || !form.name.trim()) { setError('Enter an item name.'); return; }
    setSaving(true);
    setError(null);
    const startedScope = scopeRef.current;
    const shoppingChoice = shoppingChoices.find((choice) => choice.id === form.shoppingUnitId);
    const payload: CatalogItemInput = {
      name: form.name.trim(),
      item_type: form.itemType,
      category_id: form.categoryId || null,
      shopping_unit_code: shoppingChoice?.id?.startsWith('built-in:') ? shoppingChoice.id.slice('built-in:'.length) : null,
      custom_shopping_unit_id: shoppingChoice?.id?.startsWith('custom:') ? shoppingChoice.id.slice('custom:'.length) : null,
      ...(sections ? { store_section_id: form.sectionId || null } : {}),
      preferred_store_id: form.storeId || null,
      recipe_measurement_dimension: form.itemType === 'food' ? form.recipeDimension || null : null,
      recipe_measurement_unit_code: form.itemType === 'food' ? form.recipeUnitCode || null : null,
    };
    try {
      const saved = itemId
        ? await api.updateCatalogItem(() => latestGetToken.current(), householdId, itemId, payload)
        : await api.createCatalogItem(() => latestGetToken.current(), householdId, payload);
      if (!mounted.current || scopeRef.current !== startedScope) return;
      markChanged('items');
      if (recipeIngredientMode && !itemId && typeof params.originScope === 'string') {
        setCreatedFood({ originScope: params.originScope, item: saved.item });
      }
      if (shoppingOriginMode && !itemId && typeof params.shoppingOriginScope === 'string'
        && params.shoppingOriginScope === shoppingContext?.scope) {
        shoppingContext.setCreatedItem({ scope: params.shoppingOriginScope, item: saved.item });
      }
      router.back();
    } catch (reason) {
      if (mounted.current && scopeRef.current === startedScope) {
        if (reason instanceof ApiError && reason.code === 'CATALOG_REFERENCE_ARCHIVED') {
          const refreshed = await loadChoices(false);
          if (!mounted.current || scopeRef.current !== startedScope) return;
          if (refreshed) {
            updateForm((current) => {
              const shoppingChoiceExists = current.shoppingUnitId.startsWith('custom:')
                ? refreshed.units.shopping_units.household.some((unit) => `custom:${unit.id}` === current.shoppingUnitId)
                : current.shoppingUnitId.startsWith('built-in:')
                  ? refreshed.units.shopping_units.built_in.some((unit) => `built-in:${unit.code}` === current.shoppingUnitId)
                  : true;
              return {
                ...current,
                categoryId: refreshed.categories.some((category) => category.id === current.categoryId) ? current.categoryId : '',
                storeId: refreshed.stores.some((store) => store.id === current.storeId) ? current.storeId : '',
                shoppingUnitId: shoppingChoiceExists ? current.shoppingUnitId : '',
              };
            });
          }
          setError('A selected choice was removed while this form was open. Please review the refreshed choices and select again.');
        } else setError(reason instanceof ApiError ? reason.message : 'We couldn’t save this item. Please try again.');
      }
    } finally { if (mounted.current && scopeRef.current === startedScope) setSaving(false); }
  };

  return (
    <View style={styles.routeRoot}>
    <Stack.Screen options={{ title: itemId ? 'Edit item' : recipeIngredientMode ? 'Create Food item' : 'Add item' }} />
    <Screen layout={layout} contentAlignment="top">
      <View style={styles.content}><PermissionNotice allowed={allowed} />
        <ThemedText themeColor="textSecondary">Save an item once for everyone in your household to use in the catalog.</ThemedText>
        {initialLoading ? <ActivityIndicator accessibilityLabel="Loading item" /> : null}
        {itemId && error && loadedItemScope !== scope ? <PrimaryButton disabled={initialLoading} onPress={() => void loadChoices(true)} title="Retry loading item" /> : null}
        <ThemedText style={styles.label}>Item name</ThemedText>
        <ThemedInput editable={allowed} ref={itemNameRef} accessibilityLabel="Item name" onChangeText={(name) => { updateForm((current) => ({ ...current, name })); if (name.trim()) setError((current) => current === 'Enter an item name.' ? null : current); }} placeholder="Item name" value={form.name} />
        <ThemedText style={styles.label}>Type</ThemedText>
        {!recipeIngredientMode ? <View style={styles.types}>
          {(['food', 'household'] as const).map((itemType) => (
            <Pressable key={itemType} disabled={!allowed} accessibilityRole="radio" accessibilityState={{ checked: form.itemType === itemType }} onPress={() => updateForm((current) => ({ ...current, itemType, categoryId: '', recipeDimension: '', recipeUnitCode: '' }))} style={[styles.typeButton, { borderColor: form.itemType === itemType ? theme.primary : theme.border }]}>
              <ThemedText>{itemType === 'food' ? 'Food' : 'Household'}</ThemedText>
            </Pressable>
          ))}
        </View> : <ThemedText themeColor="textSecondary">Food</ThemedText>}
        {selectionMessage ? <ThemedText themeColor="textSecondary">{selectionMessage}</ThemedText> : null}
        <ChoicePicker disabled={!allowed} sheetRoute={choiceSheetRoute} compact label="Category" choices={categoryChoices} selectedId={form.categoryId} value={selectedCategory} emptyChoiceLabel="No category" sheetDetents={[0.58, 0.94]} sheetInitialDetentIndex={1} createLabel="Create category" manageLabel="Manage categories" onOpen={() => { itemNameRef.current?.blur(); Keyboard.dismiss(); }} onSelect={(categoryId) => { updateForm((current) => ({ ...current, categoryId })); setSelectionMessage(null); }} onCreate={can('catalog.categories.create') ? (query) => routeToChoices('category', 'create', query) : undefined} onManage={() => routeToChoices('category', 'manage')} />
        <ChoicePicker disabled={!allowed} sheetRoute={choiceSheetRoute} compact label="Typical shopping unit (optional)" choices={shoppingChoices} searchable selectedId={form.shoppingUnitId} value={selectedUnit} sheetDetents={[0.58, 0.94]} sheetInitialDetentIndex={1} createLabel="Create shopping unit" manageLabel="Manage shopping units" onOpen={() => { itemNameRef.current?.blur(); Keyboard.dismiss(); }} onSelect={(shoppingUnitId) => { updateForm((current) => ({ ...current, shoppingUnitId })); setSelectionMessage(null); }} onCreate={can('catalog.units.create') ? (query) => routeToChoices('shopping-unit', 'create', query) : undefined} onManage={() => routeToChoices('shopping-unit', 'manage')} />
        <ThemedText themeColor="textSecondary">A typical shopping unit only; the catalog does not track quantities on hand.</ThemedText>
        <ChoicePicker disabled={!allowed} sheetRoute={choiceSheetRoute} compact label="Preferred store (optional)" choices={storeChoices} selectedId={form.storeId} value={selectedStore} emptyChoiceLabel="No preferred store" sheetDetents={[0.58, 0.94]} sheetInitialDetentIndex={0} createLabel="Create store" manageLabel="Manage stores" onOpen={() => { itemNameRef.current?.blur(); Keyboard.dismiss(); }} onSelect={(storeId) => { updateForm((current) => ({ ...current, storeId })); setSelectionMessage(null); }} onCreate={can('catalog.stores.create') ? (query) => routeToChoices('store', 'create', query) : undefined} onManage={() => routeToChoices('store', 'manage')} />
        {sections && <ChoicePicker compact searchable label="Store Section (optional)" sheetRoute={choiceSheetRoute}
          disabled={!allowed} choices={byName(sections)} selectedId={form.sectionId}
          value={sections.find((section) => section.id === form.sectionId)?.name ?? ''}
          emptyChoiceLabel="No section" createLabel="Create section" onOpen={() => Keyboard.dismiss()}
          onSelect={(sectionId) => updateForm((current) => ({ ...current, sectionId }))}
          onCreate={can('catalog.stores.create') ? (query) => routeToChoices('store-section', 'create', query) : undefined} />}
        {form.itemType === 'food' ? <>
          <MoreDetailsToggle expanded={moreDetails} onPress={() => setMoreDetails((value) => !value)} />
          {moreDetails ? (
            <View style={styles.content}>
                <ThemedText themeColor="textSecondary">Used when adding this food to a recipe. You can change it for each recipe.</ThemedText>
                <ChoicePicker sheetRoute={recipeUnitSheetRoute ?? choiceSheetRoute} compact searchable label="Default unit for recipes (optional)" choices={recipeChoices} selectedId={form.recipeUnitCode} value={selectedRecipeUnit} emptyChoiceLabel="No default unit" disabled={!allowed || initialLoading || !units} sheetDetents={[0.58, 0.94]} sheetInitialDetentIndex={1} onSelect={(code) => {
                  const unit = units?.recipe_measurement_units.find((candidate) => candidate.code === code);
                  if (code && !unit) return;
                  updateForm((current) => ({ ...current, recipeDimension: unit?.dimension ?? '', recipeUnitCode: unit?.code ?? '' }));
                }} />
            </View>
          ) : null}
        </> : null}
        {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
        <PermissionGate action={permission}><PrimaryButton disabled={!allowed || saving || initialLoading || Boolean(itemId && loadedItemScope !== scope)} onPress={() => void save()} title={saving ? 'Saving…' : itemId ? 'Save changes' : recipeIngredientMode ? 'Create & use ingredient' : shoppingOriginMode ? 'Create & add to Shopping' : 'Add to catalog'} /></PermissionGate>
      </View>
    </Screen>
    </View>
  );
}

function formFromItem(item: CatalogItem): FormState {
  return {
    name: item.name,
    itemType: item.item_type,
    categoryId: item.category_id ?? '',
    shoppingUnitId: item.shopping_unit_code ? `built-in:${item.shopping_unit_code}` : item.custom_shopping_unit_id ? `custom:${item.custom_shopping_unit_id}` : '',
    sectionId: item.store_section_id ?? '',
    storeId: item.preferred_store_id ?? '',
    recipeDimension: item.recipe_measurement_dimension ?? '',
    recipeUnitCode: item.recipe_measurement_unit_code ?? '',
  };
}

const styles = StyleSheet.create({
  routeRoot: { flex: 1 },
  content: { gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  label: { fontWeight: '600' },
  types: { flexDirection: 'row', gap: 8 },
  typeButton: { alignItems: 'center', borderRadius: 10, borderWidth: 1, flex: 1, minHeight: 48, justifyContent: 'center' },
});
