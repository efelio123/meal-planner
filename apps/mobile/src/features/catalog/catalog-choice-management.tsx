import { PermissionGate } from '@/features/household-permissions/permission-gate';
import { useHouseholdAccess } from '@/features/household-permissions/use-household-access';
import { PermissionNotice } from '@/features/household-permissions/permission-notice';
import { choicePermission } from '@/lib/household-permissions';
import { useAuth } from '@clerk/expo';
import { Link, Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { PrimaryButton, ThemedInput } from '@/components/themed-controls';
import { Screen, type StackScreenLayout } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { EmojiText } from '@/components/emoji-text';
import { DisclosureChevron, visualStyles } from '@/components/visual-roles';
import { useTheme } from '@/hooks/use-theme';
import { useHouseholdState } from '@/hooks/use-household-state';
import { ApiError, api, type CatalogCategory, type CatalogChoice, type CatalogItemType, type GetToken } from '@/lib/api';
import type { CatalogChoiceKind } from './catalog-context';
import { useCatalogContext } from './catalog-context';
import { CatalogEmojiInputSheet } from './catalog-emoji-input-sheet';
import { categoryEmojiValidationError } from './catalog-emoji-validation';
import { useShoppingContextOptional } from '@/features/shopping-list/shopping-context';
import { initialCreateName, namePrefillParams, namePrefillScope, type NamePrefillParams } from './catalog-name-prefill';

function isKind(value: string | undefined): value is CatalogChoiceKind {
  return value === 'category' || value === 'store' || value === 'shopping-unit';
}

type ManagedChoice = CatalogChoice & { item_type?: CatalogItemType; emoji?: string | null; active_item_count?: number };

async function loadChoices(getToken: GetToken, householdId: string, kind: CatalogChoiceKind, itemType?: CatalogItemType): Promise<ManagedChoice[]> {
  if (kind === 'category') {
    return (await api.catalogCategories(getToken, householdId, itemType)).categories;
  }
  if (kind === 'store') return (await api.catalogStores(getToken, householdId)).stores;
  return (await api.catalogUnits(getToken, householdId)).shopping_units.household.map((unit) => ({ id: unit.id!, name: unit.label, created_at: '', updated_at: '' }));
}

export function CatalogChoiceManagement({ layout, routeBase = 'catalog', recipeRouteBase, catalogRouteBase }: { layout: StackScreenLayout; routeBase?: 'catalog' | 'recipes' | 'shopping' | 'plan'; recipeRouteBase?: 'recipes' | 'plan'; catalogRouteBase?: string }) {
  const params = useLocalSearchParams<{ kind: string; itemType?: string; shoppingTarget?: string; shoppingCatalogItemId?: string }>();
  const kind = isKind(params.kind) ? params.kind : null;
  const itemType = params.itemType === 'food' || params.itemType === 'household' ? params.itemType : undefined;
  const router = useRouter();
  const navigation = useNavigation();
  const { getToken, selectedHousehold } = useHouseholdState();
  const theme = useTheme();
  const { can, canNow } = useHouseholdAccess();
  const { sessionId, userId } = useAuth();
  const { revision } = useCatalogContext();
  const householdId = selectedHousehold?.id ?? null;
  const scope = `${userId ?? ''}:${sessionId ?? ''}:${householdId ?? ''}:${kind ?? ''}:${itemType ?? ''}:${params.shoppingTarget ?? ''}:${params.shoppingCatalogItemId ?? ''}`;
  const latestGetToken = useRef<GetToken>(getToken);
  const generation = useRef(0);
  const scopeRef = useRef(scope);
  const [choices, setChoices] = useState<ManagedChoice[]>([]);
  const [choicesScope, setChoicesScope] = useState(scope);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const searchScope = useRef(scope);
  useEffect(() => { latestGetToken.current = getToken; }, [getToken]);
  useLayoutEffect(() => {
    scopeRef.current = scope;
    if (searchScope.current !== scope) { searchScope.current = scope; setSearch(''); }
  }, [scope]);
  const refreshChoices = useCallback(async () => {
    if (!householdId || !kind) return;
    const requestGeneration = ++generation.current;
    const requestScope = scope;
    setLoading(true);
    setError(null);
    try {
      const rows = await loadChoices(() => latestGetToken.current(), householdId, kind, itemType);
      if (generation.current === requestGeneration && scopeRef.current === requestScope) {
        setChoices(rows);
        setChoicesScope(requestScope);
      }
    } catch (reason) {
      if (generation.current === requestGeneration && scopeRef.current === requestScope) {
        setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'We couldn’t load these choices. Please try again.');
      }
    } finally {
      if (generation.current === requestGeneration && scopeRef.current === requestScope) setLoading(false);
    }
  }, [householdId, itemType, kind, scope]);
  useEffect(() => {
    const timer = setTimeout(() => { void refreshChoices(); }, 0);
    return () => { clearTimeout(timer); generation.current += 1; };
  }, [refreshChoices, revision]);

  const title = kind === 'category' ? 'Categories' : kind === 'store' ? 'Stores' : 'Shopping units';
  const base = catalogRouteBase ? `${catalogRouteBase}/choices` : recipeRouteBase ? `${recipeRouteBase}/catalog-choices` : routeBase === 'recipes' ? 'recipes/catalog-choices' : routeBase === 'shopping' ? 'shopping/choices' : routeBase === 'plan' ? 'plan/shopping-choices' : 'catalog/choices';
  const routeQuery = [
    itemType ? `itemType=${encodeURIComponent(itemType)}` : null,
    params.shoppingTarget === 'details' ? 'shoppingTarget=details' : null,
    params.shoppingTarget === 'details' && params.shoppingCatalogItemId ? `shoppingCatalogItemId=${encodeURIComponent(params.shoppingCatalogItemId)}` : null,
  ].filter(Boolean).join('&');
  const routeToCreate = useCallback(() => {
    if (!kind || !canNow(choicePermission(kind, 'create'))) return;
    router.push({ pathname: `/(app)/(tabs)/${base}/${kind}/create`, params: {
      ...(itemType ? { itemType } : {}),
      ...(params.shoppingTarget === 'details' ? { shoppingTarget: 'details', shoppingCatalogItemId: params.shoppingCatalogItemId } : {}),
      ...namePrefillParams(kind === 'shopping-unit' ? '' : search, namePrefillScope(userId, sessionId, householdId)),
    } } as never);
  }, [canNow, base, householdId, itemType, kind, params.shoppingCatalogItemId, params.shoppingTarget, router, search, sessionId, userId]);
  const createAction = useCallback(() => (
    <Pressable accessibilityLabel={`Create ${kind === 'shopping-unit' ? 'shopping unit' : kind ?? 'choice'}`} accessibilityRole="button" onPress={routeToCreate} style={styles.headerAction}>
      <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus', android: 'add', web: 'add' }} size={22} tintColor={theme.link} />
    </Pressable>
  ), [kind, routeToCreate, theme.link]);
  useLayoutEffect(() => {
    navigation.setOptions({ title, headerRight: kind && can(choicePermission(kind, 'create')) ? createAction : undefined });
  }, [can, createAction, kind, navigation, title]);
  const groupedChoices = kind === 'category'
    ? (['food', 'household'] as const).map((type) => ({
      type,
      choices: choices.filter((choice) => (choice as ManagedChoice).item_type === type),
    })).filter((group) => group.choices.length > 0)
    : [{ type: undefined, choices }];
  const searchable = kind === 'category' || kind === 'store';
  const filterGroup = (groupChoices: ManagedChoice[]) => groupChoices.filter((choice) => choice.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return (
    <View style={styles.routeRoot}>
      <Screen layout={layout} contentAlignment="top">
        <View style={styles.content}>
        <ThemedText themeColor="textSecondary">Manage {title.toLocaleLowerCase()} for this household.</ThemedText>
        {searchable ? <ThemedInput accessibilityLabel={`Search ${title.toLocaleLowerCase()}`} onChangeText={setSearch} placeholder={`Search ${title.toLocaleLowerCase()}`} value={search} /> : null}
        {loading ? <ActivityIndicator accessibilityLabel={`Loading ${title.toLocaleLowerCase()}`} /> : null}
        {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
        {error && !loading ? <PrimaryButton onPress={() => void refreshChoices()} title="Retry loading choices" /> : null}
        {!loading && choices.length === 0 ? <ThemedText themeColor="textSecondary">{kind === 'shopping-unit' ? 'No custom shopping units yet. Built-in units are available when adding or editing items.' : `No active ${title.toLocaleLowerCase()} yet.`}</ThemedText> : null}
        {!loading && choices.length > 0 && groupedChoices.every((group) => filterGroup(group.choices).length === 0) ? <ThemedText themeColor="textSecondary">No matching {title.toLocaleLowerCase()}.</ThemedText> : null}
        {choicesScope === scope ? groupedChoices.map((group) => (
          filterGroup(group.choices).length > 0 ? (
          <View key={group.type ?? kind} style={styles.group}>
            {group.type ? <ThemedText accessibilityRole="header" style={visualStyles.sectionTitle}>{group.type === 'food' ? 'Food' : 'Household'}</ThemedText> : null}
            <View style={[styles.choiceCard, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}>
              {filterGroup(group.choices).map((choice, index) => {
                const choiceType = (choice as ManagedChoice).item_type ?? itemType;
                return (
                  <Link key={choice.id} href={`/(app)/(tabs)/${base}/${kind ?? 'category'}/${choice.id}${routeQuery || choiceType ? `?${[choiceType ? `itemType=${choiceType}` : null, params.shoppingTarget === 'details' ? 'shoppingTarget=details' : null, params.shoppingTarget === 'details' && params.shoppingCatalogItemId ? `shoppingCatalogItemId=${encodeURIComponent(params.shoppingCatalogItemId)}` : null].filter(Boolean).join('&')}` : ''}` as never} asChild>
                    <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.row, index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }])}>
                      {(choice as ManagedChoice).emoji ? <EmojiText style={styles.choiceEmoji}>{(choice as ManagedChoice).emoji}</EmojiText> : null}
                      <ThemedText style={styles.choiceName}>{choice.name}</ThemedText>
                      <DisclosureChevron />
                    </Pressable>
                  </Link>
                );
              })}
            </View>
          </View>
          ) : null
        )) : null}
        {kind && (kind !== 'category' || itemType) && !choices.length && !loading ? <PrimaryButton onPress={routeToCreate} title={`Create ${kind === 'shopping-unit' ? 'shopping unit' : kind}`} /> : null}
        </View>
      </Screen>
    </View>
  );
}

type ChoiceFormProps = { editing?: boolean; layout: StackScreenLayout };

export function CatalogChoiceForm(props: ChoiceFormProps) {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return kind === 'category' ? <CatalogCategoryForm {...props} /> : <CatalogChoiceFormInternal {...props} />;
}

function CatalogChoiceFormInternal({ layout, editing = false }: ChoiceFormProps) {
  const params = useLocalSearchParams<NamePrefillParams & { kind: string; choiceId?: string; itemType?: string; shoppingTarget?: string; shoppingCatalogItemId?: string; returnToChoicePicker?: string }>();
  const kind = !editing && params.kind === 'store-section' ? 'store-section' : isKind(params.kind) ? params.kind : null;
  const itemType = params.itemType === 'food' || params.itemType === 'household' ? params.itemType : undefined;
  const choiceId = typeof params.choiceId === 'string' ? params.choiceId : null;
  const router = useRouter();
  const { sessionId, userId } = useAuth();
  const { getToken, selectedHousehold } = useHouseholdState();
  const navigation = useNavigation();
  const theme = useTheme();
  const { can, canNow } = useHouseholdAccess();
  const permission = choicePermission(kind, editing ? 'edit' : 'create');
  const allowed = can(permission);
  const { markChanged, setChoiceResult } = useCatalogContext();
  const shoppingContext = useShoppingContextOptional();
  const householdId = selectedHousehold?.id ?? null;
  const [name, setName] = useState(() => initialCreateName(params, namePrefillScope(userId, sessionId, householdId), editing));
  const [categoryType, setCategoryType] = useState<CatalogItemType | ''>(itemType ?? '');
  const [loadedCategoryType, setLoadedCategoryType] = useState<CatalogItemType | null>(null);
  const [loading, setLoading] = useState(Boolean(editing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestGetToken = useRef<GetToken>(getToken);
  const scope = `${userId ?? ''}:${sessionId ?? ''}:${householdId ?? ''}:${kind ?? ''}:${choiceId ?? ''}:${itemType ?? ''}:${params.shoppingTarget ?? ''}:${params.shoppingCatalogItemId ?? ''}`;
  const scopeRef = useRef(scope);
  const previousScope = useRef(scope);
  const loadGeneration = useRef(0);
  const [loadedChoiceScope, setLoadedChoiceScope] = useState<string | null>(null);
  const mounted = useRef(true);
  useLayoutEffect(() => {
    scopeRef.current = scope;
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    setName('');
    setCategoryType(itemType ?? '');
    setLoadedCategoryType(null);
    setError(null);
    setLoading(Boolean(editing));
    setLoadedChoiceScope(null);
  }, [editing, itemType, scope]);
  useEffect(() => { latestGetToken.current = getToken; }, [getToken]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const loadExistingChoice = useCallback(async () => {
    if (!editing) return;
    const requestScope = scope;
    const requestGeneration = ++loadGeneration.current;
    if (!householdId || !kind || !choiceId) {
      setLoading(false);
      setError('This choice could not be identified. Return to the catalog and try again.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await loadChoices(() => latestGetToken.current(), householdId, kind, itemType);
      const choice = rows.find((row) => row.id === choiceId);
      if (loadGeneration.current !== requestGeneration || scopeRef.current !== requestScope) return;
      if (!choice) {
        setError('This choice is no longer active. Return to the catalog manager and refresh.');
        return;
      }
      setName(choice.name);
      if (kind === 'category') {
        const choiceType = (choice as ManagedChoice).item_type;
        if (choiceType) {
          setLoadedCategoryType(choiceType);
          setCategoryType(choiceType);
        }
      }
      setLoadedChoiceScope(requestScope);
    } catch (reason) {
      if (loadGeneration.current === requestGeneration && scopeRef.current === requestScope) {
        setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'We couldn’t load this choice. Please try again.');
      }
    } finally {
      if (loadGeneration.current === requestGeneration && scopeRef.current === requestScope) setLoading(false);
    }
  }, [choiceId, editing, householdId, itemType, kind, scope]);
  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => { void loadExistingChoice(); }, 0);
    return () => { clearTimeout(timer); loadGeneration.current += 1; };
  }, [editing, loadExistingChoice]);

  const save = async () => {
    if (!canNow(permission)) return;
    if (editing && loadedChoiceScope !== scope) return;
    if (!householdId || !kind || !name.trim()) { setError('Enter a name.'); return; }
    if (kind === 'category' && !categoryType) { setError('Choose Food or Household for this category.'); return; }
    setSaving(true); setError(null);
    const startedScope = scopeRef.current;
    try {
      let saved: Pick<CatalogChoice, 'id' | 'name'>;
      if (kind === 'category') saved = (await (editing && choiceId
        ? api.updateCatalogCategory(() => latestGetToken.current(), householdId, choiceId, name.trim(), null)
        : api.createCatalogCategory(() => latestGetToken.current(), householdId, categoryType as CatalogItemType, name.trim(), null))).category;
      else if (kind === 'store-section') saved = (await api.createStoreSection(() => latestGetToken.current(), householdId, name.trim())).section;
      else if (kind === 'store') saved = (await (editing && choiceId
        ? api.updateCatalogStore(() => latestGetToken.current(), householdId, choiceId, name.trim())
        : api.createCatalogStore(() => latestGetToken.current(), householdId, name.trim()))).store;
      else saved = (await (editing && choiceId
        ? api.updateCatalogShoppingUnit(() => latestGetToken.current(), householdId, choiceId, name.trim())
        : api.createCatalogShoppingUnit(() => latestGetToken.current(), householdId, name.trim()))).unit;
      if (!mounted.current || scopeRef.current !== startedScope) return;
      markChanged(editing ? 'all' : 'choices');
      if (!editing) {
        if (params.shoppingTarget === 'details' && params.shoppingCatalogItemId && shoppingContext) {
          shoppingContext.setCreatedChoice({ scope: shoppingContext.scope, catalogItemId: params.shoppingCatalogItemId, kind, id: saved.id });
        } else setChoiceResult({ kind, id: saved.id, label: saved.name, itemType: kind === 'category' ? categoryType as CatalogItemType : undefined });
      }
      if (!editing && layout === 'stack-modal' && params.returnToChoicePicker === '1') router.dismiss(2);
      else router.back();
    } catch (reason) {
      if (mounted.current && scopeRef.current === startedScope) setError(reason instanceof ApiError ? reason.message : 'We couldn’t save this choice. Please try again.');
    } finally { if (mounted.current && scopeRef.current === startedScope) setSaving(false); }
  };

  const remove = async () => {
    if (!canNow(choicePermission(kind, 'archive'))) return;
    if (!householdId || !kind || !choiceId) return;
    setSaving(true); setError(null);
    const startedScope = scopeRef.current;
    try {
      if (kind === 'category') await api.deleteCatalogCategory(() => latestGetToken.current(), householdId, choiceId, 0);
      else if (kind === 'store') await api.deleteCatalogStore(() => latestGetToken.current(), householdId, choiceId);
      else await api.deleteCatalogShoppingUnit(() => latestGetToken.current(), householdId, choiceId);
      if (mounted.current && scopeRef.current === startedScope) {
        markChanged('all');
        router.back();
      }
    } catch (reason) {
      if (mounted.current && scopeRef.current === startedScope) setError(reason instanceof ApiError ? reason.message : 'We couldn’t remove this choice. Please try again.');
    } finally { if (mounted.current && scopeRef.current === startedScope) setSaving(false); }
  };

  const title = kind === 'category' ? 'category' : kind === 'store' ? 'store' : kind === 'store-section' ? 'store section' : 'shopping unit';
  const pageTitle = `${editing ? 'Edit' : 'Create'} ${title}`;
  useLayoutEffect(() => { navigation.setOptions({ title: pageTitle }); }, [navigation, pageTitle]);
  return (
    <View style={styles.routeRoot}>
      <Screen layout={layout} contentAlignment="top"><View style={styles.content}><PermissionNotice allowed={allowed} />
      <ThemedText themeColor="textSecondary">{editing ? kind === 'store' ? 'Update this shared household store.' : kind === 'shopping-unit' ? 'Update this household shopping-unit label.' : 'Update this shared household category.' : kind === 'category' ? 'Organize reusable catalog items by type.' : params.shoppingTarget === 'details' ? `Save this ${title} for the household. This item’s Catalog default will not change.` : `Add a household ${title} for catalog items.`}</ThemedText>
      {editing && householdId && kind && choiceId && loading ? <ActivityIndicator accessibilityLabel={`Loading ${title}`} /> : null}
      {editing && error && !loading && loadedChoiceScope !== scope ? <PrimaryButton onPress={() => void loadExistingChoice()} title={`Retry loading ${title}`} /> : null}
      {kind === 'category' ? <>
        <ThemedText style={styles.label}>Type</ThemedText>
        <View style={styles.categoryTypes}>
          {(['food', 'household'] as const).map((value) => (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: categoryType === value }} disabled={!allowed || editing} onPress={() => setCategoryType(value)} style={[styles.categoryType, { backgroundColor: categoryType === value ? theme.surfaceSelected : theme.surface, borderColor: categoryType === value ? theme.primary : theme.border, opacity: editing ? 0.75 : 1 }]}>
              <ThemedText>{value === 'food' ? 'Food' : 'Household'}</ThemedText>
            </Pressable>
          ))}
        </View>
        {editing && loadedCategoryType ? <ThemedText themeColor="textSecondary">This category belongs to {loadedCategoryType === 'food' ? 'Food' : 'Household'}.</ThemedText> : null}
      </> : null}
      <ThemedText style={styles.label}>{title[0].toLocaleUpperCase() + title.slice(1)} name</ThemedText>
      <ThemedInput editable={allowed} accessibilityLabel={`${title} name`} onChangeText={setName} placeholder={`${title[0].toLocaleUpperCase() + title.slice(1)} name`} value={name} />
      {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
      <PermissionGate action={permission}><PrimaryButton disabled={!allowed || !kind || saving || loading || (editing && loadedChoiceScope !== scope) || (kind === 'category' && !categoryType)} onPress={() => void save()} title={saving ? 'Saving…' : editing ? 'Save changes' : 'Create'} /></PermissionGate>
      {editing ? <Pressable accessibilityRole="button" disabled={saving || !can(choicePermission(kind, 'archive'))} onPress={() => void remove()} style={[styles.deleteAction, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}><ThemedText themeColor="error">Remove {title}</ThemedText></Pressable> : null}
      </View></Screen>
    </View>
  );
}

function CatalogCategoryForm({ layout, editing = false }: ChoiceFormProps) {
  const params = useLocalSearchParams<NamePrefillParams & { choiceId?: string; itemType?: string; returnToChoicePicker?: string }>();
  const itemType = params.itemType === 'food' || params.itemType === 'household' ? params.itemType : undefined;
  const choiceId = typeof params.choiceId === 'string' ? params.choiceId : null;
  const { sessionId, userId } = useAuth();
  const { getToken, selectedHousehold } = useHouseholdState();
  const navigation = useNavigation();
  const router = useRouter();
  const theme = useTheme();
  const { can, canNow } = useHouseholdAccess();
  const permission = editing ? 'catalog.categories.edit' : 'catalog.categories.create';
  const allowed = can(permission);
  const { markChanged, setChoiceResult } = useCatalogContext();
  const householdId = selectedHousehold?.id ?? null;
  const scope = `${userId ?? ''}:${sessionId ?? ''}:${householdId ?? ''}:${choiceId ?? ''}:${itemType ?? ''}`;
  const scopeRef = useRef(scope);
  const previousScope = useRef(scope);
  const latestGetToken = useRef<GetToken>(getToken);
  const requestGeneration = useRef(0);
  const mounted = useRef(true);
  const [categoryName, setCategoryName] = useState(() => initialCreateName(params, namePrefillScope(userId, sessionId, householdId), editing));
  const [categoryType, setCategoryType] = useState<CatalogItemType | ''>(itemType ?? '');
  const [emoji, setEmoji] = useState<string | null>(null);
  const [emojiSheetVisible, setEmojiSheetVisible] = useState(false);
  const [emojiDraft, setEmojiDraft] = useState('');
  const [emojiDraftError, setEmojiDraftError] = useState<string | null>(null);
  const [activeItemCount, setActiveItemCount] = useState(0);
  const [loadedScope, setLoadedScope] = useState<string | null>(editing ? null : scope);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const title = editing ? 'Edit category' : 'Create category';

  useEffect(() => { latestGetToken.current = getToken; }, [getToken]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; requestGeneration.current += 1; };
  }, []);
  useLayoutEffect(() => {
    scopeRef.current = scope;
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    requestGeneration.current += 1;
    setCategoryName('');
    setCategoryType(itemType ?? '');
    setEmoji(null);
    setEmojiSheetVisible(false);
    setEmojiDraft('');
    setEmojiDraftError(null);
    setActiveItemCount(0);
    setLoadedScope(editing ? null : scope);
    setLoading(editing);
    setSaving(false);
    setError(null);
    setDeleteConfirmOpen(false);
  }, [editing, itemType, scope]);

  const loadExistingCategory = useCallback(async () => {
    if (!editing || !householdId || !choiceId) return null;
    const generation = ++requestGeneration.current;
    const requestScope = scope;
    setLoading(true);
    setError(null);
    try {
      const result = await api.catalogCategories(() => latestGetToken.current(), householdId, itemType);
      const category = result.categories.find((entry) => entry.id === choiceId);
      if (!mounted.current || generation !== requestGeneration.current || scopeRef.current !== requestScope) return null;
      if (!category) {
        setError('This category is no longer active. Return to Categories and refresh.');
        return null;
      }
      setCategoryName(category.name);
      setCategoryType(category.item_type);
      setEmoji(category.emoji);
      setActiveItemCount(category.active_item_count);
      setLoadedScope(requestScope);
      return category;
    } catch (reason) {
      if (mounted.current && generation === requestGeneration.current && scopeRef.current === requestScope) {
        setError(reason instanceof ApiError ? reason.message : 'We couldn’t load this category. Please try again.');
      }
      return null;
    } finally {
      if (mounted.current && generation === requestGeneration.current && scopeRef.current === requestScope) setLoading(false);
    }
  }, [choiceId, editing, householdId, itemType, scope]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => { void loadExistingCategory(); }, 0);
    return () => { clearTimeout(timer); requestGeneration.current += 1; };
  }, [editing, loadExistingCategory]);

  const save = useCallback(async () => {
    if (!canNow(permission)) return;
    if (emojiSheetVisible) {
      const validationError = categoryEmojiValidationError(emojiDraft);
      if (validationError) setEmojiDraftError(validationError);
      else {
        setEmoji(emojiDraft.trim() || null);
        setEmojiSheetVisible(false);
      }
      return;
    }
    const savedEmojiError = categoryEmojiValidationError(emoji ?? '');
    if (savedEmojiError) {
      setEmojiDraft(emoji ?? '');
      setEmojiDraftError(savedEmojiError);
      setEmojiSheetVisible(true);
      return;
    }
    if (editing && loadedScope !== scope) return;
    if (!householdId || !categoryName.trim()) { setError('Enter a category name.'); return; }
    if (!categoryType) { setError('Choose Food or Household for this category.'); return; }
    setSaving(true);
    setError(null);
    const requestScope = scopeRef.current;
    const generation = requestGeneration.current;
    try {
      let category: CatalogCategory;
      if (editing && choiceId) {
        category = (await api.updateCatalogCategory(() => latestGetToken.current(), householdId, choiceId, categoryName.trim(), emoji)).category;
      } else {
        category = (await api.createCatalogCategory(() => latestGetToken.current(), householdId, categoryType, categoryName.trim(), emoji)).category;
      }
      if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
      markChanged(editing ? 'all' : 'choices');
      if (!editing) setChoiceResult({ kind: 'category', id: category.id, label: category.name, itemType: category.item_type });
      if (!editing && layout === 'stack-modal' && params.returnToChoicePicker === '1') router.dismiss(2);
      else router.back();
    } catch (reason) {
      if (mounted.current && scopeRef.current === requestScope && requestGeneration.current === generation) {
        setError(reason instanceof ApiError ? reason.message : 'We couldn’t save this category. Please try again.');
      }
    } finally {
      if (mounted.current && scopeRef.current === requestScope) setSaving(false);
    }
  }, [canNow, permission, categoryName, categoryType, choiceId, editing, emoji, emojiDraft, emojiSheetVisible, householdId, layout, loadedScope, markChanged, params.returnToChoicePicker, router, scope, setChoiceResult]);

  const openEmojiSheet = () => {
    Keyboard.dismiss();
    setEmojiDraft(emoji ?? '');
    setEmojiDraftError(null);
    setEmojiSheetVisible(true);
  };
  const updateEmojiDraft = (value: string) => {
    setEmojiDraft(value);
    setEmojiDraftError(categoryEmojiValidationError(value));
  };
  const finishEmojiEdit = () => {
    const validationError = categoryEmojiValidationError(emojiDraft);
    setEmojiDraftError(validationError);
    if (validationError) return;
    setEmoji(emojiDraft.trim() || null);
    setEmojiSheetVisible(false);
  };
  const cancelEmojiEdit = () => {
    setEmojiDraft(emoji ?? '');
    setEmojiDraftError(null);
    setEmojiSheetVisible(false);
  };

  const categoryLoaded = !editing || loadedScope === scope;
  const saveHeaderAction = useCallback(() => (
    <Pressable accessibilityRole="button" accessibilityLabel="Save category" accessibilityState={{ disabled: loadedScope !== scope || saving || loading || emojiSheetVisible }} disabled={!allowed || loadedScope !== scope || saving || loading || emojiSheetVisible} onPress={() => void save()} style={styles.headerAction}>
      <ThemedText themeColor="link">Save</ThemedText>
    </Pressable>
  ), [allowed, emojiSheetVisible, loadedScope, loading, save, saving, scope]);

  const remove = async () => {
    if (!canNow('catalog.categories.archive') || (activeItemCount > 0 && !canNow('catalog.items.edit'))) return;
    if (!householdId || !choiceId || loadedScope !== scope) return;
    setSaving(true);
    setError(null);
    const requestScope = scopeRef.current;
    const generation = requestGeneration.current;
    try {
      await api.deleteCatalogCategory(() => latestGetToken.current(), householdId, choiceId, activeItemCount);
      if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
      markChanged('all');
      router.back();
    } catch (reason) {
      if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
      if (reason instanceof ApiError && reason.code === 'CATALOG_CATEGORY_COUNT_CHANGED') {
        const latestCategory = await loadExistingCategory();
        if (latestCategory && mounted.current && scopeRef.current === requestScope) {
          setError(`The active-item count changed. It is now ${latestCategory.active_item_count}. Review the updated count and confirm deletion again.`);
        }
      } else {
        setError(reason instanceof ApiError ? reason.message : 'We couldn’t delete this category. Please try again.');
      }
    } finally {
      if (mounted.current && scopeRef.current === requestScope) setSaving(false);
    }
  };

  useLayoutEffect(() => {
    navigation.setOptions({ title, headerRight: !allowed || Platform.OS === 'ios' || !editing || !categoryLoaded ? undefined : saveHeaderAction });
  }, [allowed, categoryLoaded, editing, navigation, saveHeaderAction, title]);

  return (
    <>
    <Stack.Screen options={{ title }} />
    {allowed && Platform.OS === 'ios' && editing && categoryLoaded ? <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button accessibilityLabel="Save category" disabled={!allowed || saving || loading || emojiSheetVisible} hidesSharedBackground onPress={() => void save()} tintColor={theme.link} variant="plain">Save</Stack.Toolbar.Button>
    </Stack.Toolbar> : null}
    <View style={styles.routeRoot}>
      <Screen layout={layout} contentAlignment="top">
        <View style={styles.content}><PermissionNotice allowed={allowed} />
          <ThemedText themeColor="textSecondary">{editing ? 'Update this shared household category.' : 'Create a category shared with everyone in your household.'}</ThemedText>
          {editing && loading ? <ActivityIndicator accessibilityLabel="Loading category" /> : null}
          {editing && error && !categoryLoaded ? <PrimaryButton disabled={loading} onPress={() => void loadExistingCategory()} title="Retry loading category" /> : null}
          {categoryLoaded ? <>
            <View style={[visualStyles.groupedSurface, styles.categoryFormCard, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}>
              <View style={styles.categoryNameField}>
                <ThemedText style={styles.label}>Category name</ThemedText>
                <ThemedInput editable={allowed} accessibilityLabel="category name" accessibilityHint="Edit this category's name" onChangeText={setCategoryName} placeholder="Category name" value={categoryName} />
              </View>
              <View style={[styles.typeRow, !editing && styles.createTypeRow, { borderTopColor: theme.border }]}>
                <ThemedText themeColor="textSecondary">Type</ThemedText>
                {editing ? <View testID="category-type-value" style={styles.categoryTrailingValue}><ThemedText>{categoryType === 'food' ? 'Food' : 'Household'}</ThemedText></View> : (
                  <View testID="category-type-controls" style={styles.categoryTypes}>
                    {(['food', 'household'] as const).map((value) => (
                      <Pressable key={value} accessibilityRole="radio" disabled={!allowed} accessibilityState={{ checked: categoryType === value }} onPress={() => setCategoryType(value)} style={[styles.categoryType, { backgroundColor: categoryType === value ? theme.surfaceSelected : theme.surface, borderColor: categoryType === value ? theme.primary : theme.border }]}>
                        <ThemedText>{value === 'food' ? 'Food' : 'Household'}</ThemedText>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>
            <Pressable accessibilityLabel={`Emoji: ${emoji ?? 'Not set'}`} accessibilityRole="button" disabled={!allowed} onPress={openEmojiSheet} style={[styles.categorySettingRow, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}>
              <ThemedText>Emoji</ThemedText><EmojiText style={styles.emojiPreview}>{emoji ?? '—'}</EmojiText><DisclosureChevron />
            </Pressable>
            {editing ? <>
              <View style={[styles.categorySettingRow, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}>
                <ThemedText style={styles.categoryCountLabel}>Items in this category</ThemedText><ThemedText testID="category-item-count" style={styles.categoryTrailingText} themeColor="textSecondary">{activeItemCount} {activeItemCount === 1 ? 'item' : 'items'}</ThemedText>
              </View>
              <ThemedText themeColor="textSecondary">{activeItemCount ? 'Deleting this category moves its active items to Uncategorized.' : 'No active items use this category.'}</ThemedText>
              <Pressable accessibilityRole="button" disabled={saving || !can('catalog.categories.archive') || (activeItemCount > 0 && !can('catalog.items.edit'))} onPress={() => setDeleteConfirmOpen(true)} style={[styles.deleteAction, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}><ThemedText themeColor="error">Delete category</ThemedText></Pressable>
            </> : null}
          </> : null}
          {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
          {!editing ? <PermissionGate action={permission}><PrimaryButton accessibilityLabel="Create" disabled={!allowed || saving || loading || !categoryType || emojiSheetVisible} onPress={() => void save()} title={saving ? 'Creating…' : 'Create category'} /></PermissionGate> : null}
          {editing && error && categoryLoaded ? <PrimaryButton disabled={!allowed || saving || loading} onPress={() => void loadExistingCategory()} title="Retry refresh category" /> : null}
        </View>
      </Screen>

      <CatalogEmojiInputSheet
        visible={emojiSheetVisible}
        value={emojiDraft}
        error={emojiDraftError}
        onChangeText={updateEmojiDraft}
        onClear={() => updateEmojiDraft('')}
        onCancel={cancelEmojiEdit}
        onDone={finishEmojiEdit}
      />

      <Modal animationType="fade" onRequestClose={() => setDeleteConfirmOpen(false)} transparent visible={deleteConfirmOpen}>
        <View style={[styles.confirmOverlay, { backgroundColor: theme.scrim }]}>
            <View style={[styles.confirmCard, { backgroundColor: theme.elevatedSurface, borderColor: theme.surfaceSelected }]}>
            <ThemedText accessibilityRole="header" style={styles.confirmTitle}>Delete category?</ThemedText>
            <ThemedText>{activeItemCount ? `Deleting “${categoryName}” will move ${activeItemCount} active ${activeItemCount === 1 ? 'item' : 'items'} to Uncategorized.` : `Delete “${categoryName}”?`}</ThemedText>
            {error ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving }} disabled={saving || !can('catalog.categories.archive') || (activeItemCount > 0 && !can('catalog.items.edit'))} onPress={() => void remove()} style={[styles.confirmDeleteButton, { backgroundColor: theme.errorSurface, borderColor: theme.error }]}><ThemedText themeColor="error">{saving ? 'Deleting…' : 'Delete category'}</ThemedText></Pressable>
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => setDeleteConfirmOpen(false)} style={styles.cancelDeleteButton}><ThemedText themeColor="link">Cancel</ThemedText></Pressable>
          </View>
        </View>
      </Modal>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  categoryNameField: { gap: 8, padding: 14 },
  routeRoot: { flex: 1 },
  content: { gap: 16, paddingBottom: 16 },
  label: { fontWeight: '600' },
  headerAction: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  group: { gap: 8 },
  choiceCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 58, paddingHorizontal: 16, paddingVertical: 12 },
  choiceEmoji: { width: 32 },
  choiceName: { flex: 1, fontSize: 17 },
  categoryTypes: { flexDirection: 'row', gap: 8 },
  categoryType: { alignItems: 'center', borderRadius: 10, borderWidth: 1, flex: 1, minWidth: 0, justifyContent: 'center', minHeight: 48, paddingVertical: 12, paddingHorizontal: 8 },
  categoryFormCard: { borderWidth: StyleSheet.hairlineWidth },
  compactFormRow: { alignItems: 'center', flexDirection: 'row', gap: 16, justifyContent: 'space-between', minHeight: 58, paddingHorizontal: 16 },
  typeRow: { alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: 16 },
  createTypeRow: { alignItems: 'stretch', flexDirection: 'column', gap: 8, paddingVertical: 12 },
  categoryTrailingValue: { alignItems: 'flex-end', flex: 1, justifyContent: 'center', minHeight: 36 },
  categoryTrailingText: { textAlign: 'right' },
  categoryCountLabel: { flex: 1 },
  categorySettingRow: { alignItems: 'center', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, minHeight: 58, paddingHorizontal: 16 },
  emojiPreview: { flex: 1, textAlign: 'right' },
  deleteAction: { alignItems: 'center', borderRadius: 12, borderWidth: 1, justifyContent: 'center', minHeight: 52 },
  confirmOverlay: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: 24 },
  confirmCard: { borderRadius: 18, borderWidth: 1, gap: 16, maxWidth: 440, padding: 24, width: '100%' },
  confirmTitle: { fontSize: 22, fontWeight: '700' },
  confirmDeleteButton: { alignItems: 'center', borderRadius: 10, borderWidth: 1, justifyContent: 'center', minHeight: 48 },
  cancelDeleteButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});
