import { useHouseholdAccess } from '@/features/household-permissions/use-household-access';
import { PermissionNotice } from '@/features/household-permissions/permission-notice';
import { useAuth } from '@clerk/expo';
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ComponentRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAnimatedRef, useSharedValue } from 'react-native-reanimated';

import { PrimaryButton, ThemedInput } from '@/components/themed-controls';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { MoreDetailsToggle, visualStyles } from '@/components/visual-roles';
import { useHouseholdState } from '@/hooks/use-household-state';
import { useTheme } from '@/hooks/use-theme';
import { dragGrabFeedback } from '@/lib/haptics';
import { ApiError, api, type CatalogUnits, type GetToken, type Recipe, type RecipeInput, type RecipeUpdateInput } from '@/lib/api';
import { useNativeSheetFlow } from '@/features/native-sheets/native-sheet-context';
import { initialCreateName, namePrefillParams, namePrefillScope, type NamePrefillParams } from '@/features/catalog/catalog-name-prefill';
import { recipeDraftFingerprint } from './recipe-draft-fingerprint';
import { useRecipeLeaveGuard } from './recipe-leave-guard';
import { RecipeSectionNameSheet, RecipeSectionsSheet } from './recipe-section-sheets';
import { loadRecipeSections, orderedSectionIngredients, removeRecipeSection, reorderSectionIngredients, sectionedIngredientInputs, sectionIngredients, sectionsMatchSaved, type RecipeSectionDraft } from './recipe-sections';
import type { RecipeDragLock } from './recipe-ingredient-list';
import { RecipeIngredientSections } from './recipe-ingredient-sections';
import { transferIngredient, type IngredientTransfer } from './recipe-ingredient-transfer';
import { moveIngredient, saveIngredientByKey } from './recipe-ingredient-order';
import { useRecipeContext } from './recipe-context';
import { RecipeCover } from './recipe-cover';
import { RecipeImportSheet } from './recipe-import-sheet';
import { buildRecipeImport } from './recipe-import';
import { useMealPlanContext } from '@/features/meal-plan/meal-plan-context';
import { draftFromRecipe, isValidRecipeAmount, moveDirectionStep, newCreateRequestId, newRecipeDraft, recipeOptionalFieldsError, type RecipeDirectionDraft, type RecipeDraft, type RecipeIngredientDraft } from './recipe-form-utils';
import { RecipeCoverSheet, RecipeEmojiSheet, RecipeFoodSheet, RecipeIngredientDetailsSheet, type RecipeFoodChoice } from './recipe-native-sheets';

type SavePayload = RecipeInput | RecipeUpdateInput;

function localStep(instruction = ''): RecipeDirectionDraft {
  return { key: `${Date.now()}-${Math.random()}`, instruction };
}

function amountError(value: string) {
  return isValidRecipeAmount(value) ? null : 'Enter a positive number or fraction. Put a range in the note.';
}

export function RecipeEditorScreen({ routeBase = 'recipes' }: { routeBase?: 'recipes' | 'plan' }) {
  const params = useLocalSearchParams<NamePrefillParams & { recipeId?: string }>();
  const { recipeId } = params;
  const editing = typeof recipeId === 'string' && recipeId.length > 0;
  const { can, canNow } = useHouseholdAccess();
  const permission = editing ? 'recipes.edit' : 'recipes.create';
  const allowed = can(permission);
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useTheme();
  const { getToken, selectedHousehold } = useHouseholdState();
  const { sessionId, userId } = useAuth();
  const sheetFlow = useNativeSheetFlow();
  const { createdFood, markChanged: markRecipeChanged, setCreatedFood } = useRecipeContext();
  const mealPlanContext = useMealPlanContext();
  const householdId = selectedHousehold?.id ?? null;
  const editorRouteBase = `/(app)/(tabs)/${routeBase}` as const;
  const scope = `${userId ?? ''}:${sessionId ?? ''}:${householdId ?? ''}:${recipeId ?? 'new'}`;
  const latestGetToken = useRef<GetToken>(getToken);
  const scopeRef = useRef(scope);
  const requestGeneration = useRef(0);
  const mounted = useRef(true);
  const originalRevision = useRef<number | null>(null);
  const originalCalendarName = useRef<string | null>(null);
  const createRequestId = useRef(newCreateRequestId());
  const pendingSave = useRef<SavePayload | null>(null);
  const pendingUpdateBase = useRef<number | null>(null);
  const [draft, setDraft] = useState<RecipeDraft>(() => ({ ...newRecipeDraft(), name: initialCreateName(params, namePrefillScope(userId, sessionId, householdId), editing) }));
  const [ingredients, setIngredients] = useState<RecipeIngredientDraft[]>([]);
  const ingredientsRef = useRef(ingredients);
  const draftRef = useRef(draft);
  const importFlow = useRef<{ token: string; id: string } | null>(null);
  const foodFlow = useRef<{ token: string; id: string } | null>(null);
  const [importNotice, setImportNotice] = useState('');
  const [sections, setSections] = useState<RecipeSectionDraft[]>([]);
  const sectionsRef = useRef(sections);
  const targetSection = useRef<string | null>(null);
  const scrollRef = useAnimatedRef<ComponentRef<typeof ScrollView>>();
  const dragBlocked = useSharedValue<RecipeDragLock>({ owner: `${scope}:0`, blocked: false });
  const dragSession = useRef<{ scope: string; generation: number; epoch: number; key: string } | null>(null);
  const focused = useRef(true);
  const [dragging, setDragging] = useState(false);
  const [dragEpoch, setDragEpoch] = useState(0);
  const interactionId = `${scope}:${dragEpoch}`;
  const interactionRef = useRef(interactionId);
  const [steps, setSteps] = useState<RecipeDirectionDraft[]>([]);
  const [focusedDirection, setFocusedDirection] = useState<string | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  const directionInputs = useRef(new Map<string, ComponentRef<typeof ThemedInput>>());
  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => { if (focused.current) setKeyboardVisible(true); }),
      Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  const finishDirection = () => {
    if (focusedDirection) directionInputs.current.get(focusedDirection)?.blur();
    setFocusedDirection(null);
    Keyboard.dismiss();
  };
  const stepsRef = useRef(steps);
  useLayoutEffect(() => { draftRef.current = draft; stepsRef.current = steps; }, [draft, steps]);
  useEffect(() => {
    if (!importNotice) return;
    const timer = setTimeout(() => setImportNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [importNotice]);
  const [ingredientsDirty, setIngredientsDirty] = useState(false);
  const [stepsDirty, setStepsDirty] = useState(false);
  const [loadedScope, setLoadedScope] = useState<string | null>(editing ? null : scope);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [saveUnknown, setSaveUnknown] = useState(false);
  const [conflictNeedsReload, setConflictNeedsReload] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreDetails, setMoreDetails] = useState(false);
  const [baseline, setBaseline] = useState(() => ({
    scope, generation: 0, fingerprint: recipeDraftFingerprint(newRecipeDraft(), [], [], []),
  }));


  const editorLoaded = loadedScope === scope;
  const hasUnsavedChanges = editorLoaded && baseline.scope === scope
    && recipeDraftFingerprint(draft, ingredients, sections, steps) !== baseline.fingerprint;
  const leaveGuard = useRecipeLeaveGuard({
    scope: `${scope}:${baseline.generation}`,
    enabled: editorLoaded && baseline.scope === scope && (hasUnsavedChanges || saving || saveUnknown),
    saving, saveUnknown,
  });
  useLayoutEffect(() => {
    interactionRef.current = interactionId;
    dragBlocked.set({ owner: interactionId, blocked: false });
  }, [dragBlocked, interactionId]);
  const dragInProgress = useCallback(() => {
    const lock = dragBlocked.get();
    return dragSession.current !== null || (lock.owner === interactionRef.current && lock.blocked);
  }, [dragBlocked]);
  const cancelDrag = useCallback(() => {
    const lock = dragBlocked.get();
    if (!dragSession.current && (lock.owner !== interactionRef.current || !lock.blocked)) return;
    dragSession.current = null;
    dragBlocked.set({ owner: interactionRef.current, blocked: false });
    setDragging(false);
    // Reset the library's animation-preview order, leaving the draft untouched.
    setDragEpoch((current) => current + 1);
  }, [dragBlocked]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; setFocusedDirection(null); setKeyboardVisible(false); cancelDrag(); };
  }, [cancelDrag]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') cancelDrag(); });
    return () => subscription.remove();
  }, [cancelDrag]);
  const changeIngredients = useCallback((change: (current: RecipeIngredientDraft[]) => RecipeIngredientDraft[]) => {
    const changed = change(ingredientsRef.current);
    if (changed === ingredientsRef.current) return false;
    const next = orderedSectionIngredients(changed, sectionsRef.current);
    if (next === ingredientsRef.current) return false;
    ingredientsRef.current = next;
    setIngredients(next);
    setIngredientsDirty(true);
    return true;
  }, []);
  const startDrag = (key: string) => {
    if (!mounted.current || scopeRef.current !== scope || interactionRef.current !== interactionId) return;
    if (!focused.current || !editorLoaded || loading || saving || saveUnknown) { cancelDrag(); return; }
    if (dragSession.current) return;
    dragSession.current = { scope, generation: requestGeneration.current, epoch: dragEpoch, key };
    void dragGrabFeedback();
    setDragging(true);
    Keyboard.dismiss();
  };
  const finishDrag = (keys: string[], completed: boolean, sectionKey: string | null = null, transfer?: IngredientTransfer | null) => {
    const session = dragSession.current;
    if (!session || session.scope !== scope || session.epoch !== dragEpoch || interactionRef.current !== interactionId) return;
    dragSession.current = null;
    dragBlocked.set({ owner: interactionRef.current, blocked: false });
    setDragging(false);
    if (completed && canNow(permission) && mounted.current && focused.current && session.scope === scopeRef.current && session.generation === requestGeneration.current
      && (!transfer || (transfer.key === session.key && transfer.sourceSectionKey === sectionKey && (transfer.target || transfer.overSource)))) {
      const changed = changeIngredients((current) => transfer?.target
        ? transferIngredient(current, sectionsRef.current, transfer)
        : reorderSectionIngredients(current, sectionKey, keys));
      if (changed && transfer?.target) {
        const name = sectionsRef.current.find((section) => section.key === transfer.target!.sectionKey)?.name ?? 'Other ingredients';
        const item = ingredientsRef.current.find((ingredient) => ingredient.key === session.key);
        AccessibilityInfo.announceForAccessibility(`${item?.catalogItemName ?? 'Ingredient'} moved to ${name}`);
      }
      if (!changed) setDragEpoch((current) => current + 1);
    } else {
      setDragEpoch((current) => current + 1);
    }
  };

  useEffect(() => { latestGetToken.current = getToken; }, [getToken]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; requestGeneration.current += 1; dragSession.current = null; dragBlocked.set({ owner: interactionRef.current, blocked: false }); };
  }, [dragBlocked]);
  const loadExistingRecipe = useCallback(async () => {
    if (!editing || !householdId) return;
    cancelDrag();
    setDragEpoch((current) => current + 1);
    const requestScope = scope;
    const generation = ++requestGeneration.current;
    setLoading(true);
    setError(null);
    const isCurrent = () => mounted.current && requestGeneration.current === generation && scopeRef.current === requestScope;
    try {
      const result = await api.recipe(() => latestGetToken.current(), householdId, recipeId!);
      if (!isCurrent()) return;
      const recipe = result.recipe;
      originalRevision.current = recipe.edit_revision; originalCalendarName.current = recipe.name;
      const loadedDraft = draftFromRecipe(recipe);
      setDraft(loadedDraft);
      const loaded = loadRecipeSections(recipe);
      const loadedIngredients = loaded.ingredients;
      sectionsRef.current = loaded.sections; setSections(loaded.sections);
      ingredientsRef.current = loadedIngredients;
      setIngredients(loadedIngredients);
      const loadedSteps = (recipe.steps ?? []).map((step) => localStep(step.instruction));
      setSteps(loadedSteps);
      setBaseline({ scope: requestScope, generation, fingerprint: recipeDraftFingerprint(loadedDraft, loadedIngredients, loaded.sections, loadedSteps) });
      setIngredientsDirty(false);
      setStepsDirty(false);
      setLoadedScope(requestScope);
      setSaveUnknown(false);
      setConflictNeedsReload(false);
    } catch (reason) {
      if (isCurrent()) setError(reason instanceof ApiError ? reason.message : 'We couldn’t load this recipe. Please try again.');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [cancelDrag, editing, householdId, recipeId, scope]);

  useLayoutEffect(() => {
    if (scopeRef.current === scope) return;
    cancelDrag();
    scopeRef.current = scope;
    importFlow.current = null; foodFlow.current = null; setImportNotice('');
    requestGeneration.current += 1;
    originalRevision.current = null; originalCalendarName.current = null;
    createRequestId.current = newCreateRequestId();
    pendingSave.current = null;
    pendingUpdateBase.current = null;
    setDraft(newRecipeDraft());
    setBaseline({ scope, generation: requestGeneration.current, fingerprint: recipeDraftFingerprint(newRecipeDraft(), [], [], []) });
    sectionsRef.current = []; setSections([]); targetSection.current = null;
    ingredientsRef.current = [];
    setIngredients([]);
    setSteps([]);
    setFocusedDirection(null);
    setIngredientsDirty(false);
    setStepsDirty(false);
    setLoadedScope(editing ? null : scope);
    setLoading(editing);
    setSaving(false);
    setSaveUnknown(false);
    setConflictNeedsReload(false);
    setError(null);
    setMoreDetails(false);
  }, [cancelDrag, editing, scope]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => { void loadExistingRecipe(); }, 0);
    return () => { clearTimeout(timer); requestGeneration.current += 1; };
  }, [editing, loadExistingRecipe, scope]);

  const cleanSteps = useMemo(() => steps.map((step) => step.instruction.trim()).filter(Boolean), [steps]);
  const optionalFieldsError = recipeOptionalFieldsError(draft);
  const canSave = Boolean(draft.name.trim()) && ingredients.length > 0 && ingredients.every((ingredient) => !amountError(ingredient.amount)) && !optionalFieldsError;

  const buildCreatePayload = (): RecipeInput => ({
    create_request_id: createRequestId.current,
    name: draft.name.trim(),
    cover_kind: draft.coverKind,
    cover_emoji: draft.coverKind === 'emoji' ? draft.coverEmoji.trim() : null,
    servings: draft.servings.trim() ? Number(draft.servings) : null,
    prep_hours: Number(draft.prepHours || 0),
    prep_minutes: Number(draft.prepMinutes || 0),
    cook_hours: Number(draft.cookHours || 0),
    cook_minutes: Number(draft.cookMinutes || 0),
    notes: draft.notes.trim() || null,
    source_url: draft.sourceUrl.trim() || null,
    ...(sections.length > 0 ? { ingredient_sections: sections.map(({ name }) => ({ name })) } : {}),
    ingredients: sectionedIngredientInputs(ingredients, sections),
    steps: cleanSteps,
  });

  const buildUpdatePayload = (): RecipeUpdateInput => {
    const payload: RecipeUpdateInput = {
      expected_revision: originalRevision.current ?? 0,
      name: draft.name.trim(),
      cover_kind: draft.coverKind,
      cover_emoji: draft.coverKind === 'emoji' ? draft.coverEmoji.trim() : null,
      servings: draft.servings.trim() ? Number(draft.servings) : null,
      prep_hours: Number(draft.prepHours || 0),
      prep_minutes: Number(draft.prepMinutes || 0),
      cook_hours: Number(draft.cookHours || 0),
      cook_minutes: Number(draft.cookMinutes || 0),
      notes: draft.notes.trim() || null,
      source_url: draft.sourceUrl.trim() || null,
    };
    if (ingredientsDirty) {
      payload.ingredients = sectionedIngredientInputs(ingredients, sections);
      payload.ingredient_sections = sections.map(({ name }) => ({ name }));
    }
    if (stepsDirty) payload.steps = cleanSteps;
    return payload;
  };

  const isRecipeSaved = (saved: Recipe, payload: SavePayload): boolean => {
    if (saved.name !== payload.name) return false;
    if ('cover_kind' in payload && saved.cover_kind !== payload.cover_kind) return false;
    if ('cover_emoji' in payload && saved.cover_emoji !== (payload.cover_emoji ?? null)) return false;
    if ('servings' in payload && saved.servings !== (payload.servings ?? null)) return false;
    const prep = (payload.prep_hours ?? 0) * 60 + (payload.prep_minutes ?? 0);
    const cook = (payload.cook_hours ?? 0) * 60 + (payload.cook_minutes ?? 0);
    if ('prep_hours' in payload && saved.prep_minutes !== prep) return false;
    if ('cook_hours' in payload && saved.cook_minutes !== cook) return false;
    if ('notes' in payload && saved.notes !== (payload.notes ?? null)) return false;
    if ('source_url' in payload && saved.source_url !== (payload.source_url ?? null)) return false;
    if (payload.ingredient_sections && !sectionsMatchSaved(saved, payload.ingredient_sections, payload.ingredients)) return false;
    if (payload.ingredients) {
      const submitted = payload.ingredients;
      const current = saved.ingredients ?? [];
      if (submitted.length !== current.length) return false;
      for (let index = 0; index < submitted.length; index += 1) {
        const left = submitted[index]; const right = current[index];
        if (left.catalog_item_id !== right.catalog_item_id
          || Number(left.amount ?? 0) !== Number(right.amount ?? 0)
          || (left.unit_code ?? null) !== (right.unit_code ?? null)
          || (left.custom_unit_label ?? null) !== (right.custom_unit_label ?? null)
          || (left.note ?? null) !== (right.note ?? null)) return false;
      }
    }
    if (payload.steps && JSON.stringify(payload.steps) !== JSON.stringify((saved.steps ?? []).map((step) => step.instruction))) return false;
    return true;
  };

  const finishSaved = (saved: Recipe, requestScope: string) => {
    if (!mounted.current || scopeRef.current !== requestScope) return;
    if (!leaveGuard.allowSavedExit()) return;
    if (householdId) markRecipeChanged(householdId);
    setSaveUnknown(false);
    setSaving(false);
    setError(null);
    if (editing) router.back();
    else {
      const returnIntent = mealPlanContext.completeRecipeCreate(saved);
      if (returnIntent) {
        router.back();
      } else router.replace(`/(app)/(tabs)/recipes/${saved.id}` as never);
    }
  };

  const checkUnknownSave = async () => {
    if (dragInProgress()) return;
    if (!householdId || !pendingSave.current) return;
    const requestScope = scopeRef.current;
    const generation = requestGeneration.current;
    setSaving(true);
    setError(null);
    try {
      if (!editing) {
        const result = await api.createRecipe(() => latestGetToken.current(), householdId, pendingSave.current as RecipeInput);
        if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
        const payload = pendingSave.current;
        if (payload.ingredient_sections && !sectionsMatchSaved(result.recipe, payload.ingredient_sections, payload.ingredients)) {
          setSaveUnknown(true); setError('The server did not confirm the ingredient sections. Your draft is kept; check the saved recipe before retrying.'); return;
        }
        finishSaved(result.recipe, requestScope);
        return;
      }
      const result = await api.recipe(() => latestGetToken.current(), householdId, recipeId!);
      if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
      const payload = pendingSave.current;
      if (isRecipeSaved(result.recipe, payload)) {
        finishSaved(result.recipe, requestScope);
      } else if (result.recipe.edit_revision === pendingUpdateBase.current) {
        setSaveUnknown(false);
        setError('The latest recipe is unchanged. You can safely try saving again.');
      } else {
        setConflictNeedsReload(true);
        setError('This recipe changed on another device. Reload the latest version before saving your draft.');
      }
    } catch (reason) {
      if (mounted.current && scopeRef.current === requestScope && requestGeneration.current === generation) {
        setError(reason instanceof ApiError ? reason.message : 'We couldn’t check the saved recipe. Please try again.');
      }
    } finally {
      if (mounted.current && scopeRef.current === requestScope && requestGeneration.current === generation) setSaving(false);
    }
  };

  const save = async () => {
    if (!canNow(permission)) return;
    if (dragInProgress() || loading) return;
    if (saveUnknown) { await checkUnknownSave(); return; }
    if (!householdId || !editorLoaded || !canSave || saving) {
      if (!draft.name.trim()) setError('Enter a recipe name.');
      else if (ingredients.length === 0) setError('Add at least one Food Catalog ingredient.');
      else if (ingredients.some((ingredient) => amountError(ingredient.amount))) setError('Check the ingredient amounts.');
      else if (optionalFieldsError) setError(optionalFieldsError);
      return;
    }
    const requestScope = scopeRef.current;
    const generation = requestGeneration.current;
    const payload: SavePayload = editing ? buildUpdatePayload() : buildCreatePayload();
    pendingSave.current = payload;
    pendingUpdateBase.current = editing ? originalRevision.current : null;
    setSaving(true);
    setError(null);
    Keyboard.dismiss();
    try {
      const result = editing
        ? await api.updateRecipe(() => latestGetToken.current(), householdId, recipeId!, payload as RecipeUpdateInput, originalCalendarName.current === null ? undefined : { name: originalCalendarName.current })
        : await api.createRecipe(() => latestGetToken.current(), householdId, payload as RecipeInput);
      if (!mounted.current || scopeRef.current !== requestScope || requestGeneration.current !== generation) return;
      if (payload.ingredient_sections && !sectionsMatchSaved(result.recipe, payload.ingredient_sections, payload.ingredients)) {
        setSaveUnknown(true); setError('The server did not confirm the ingredient sections. Your draft is kept; check the saved recipe before retrying.'); return;
      }
      finishSaved(result.recipe, requestScope);
    } catch (reason) {
      if (mounted.current && scopeRef.current === requestScope && requestGeneration.current === generation) {
        if (reason instanceof ApiError && reason.code === 'RECIPE_REVISION_CONFLICT') {
          setSaveUnknown(false);
          setConflictNeedsReload(true);
          setError(reason.message);
        } else if (reason instanceof ApiError && reason.status < 500) {
          setSaveUnknown(false);
          setError(reason.message);
        } else {
          setSaveUnknown(true);
          setError('We couldn’t confirm whether this recipe saved. Check its latest version before trying again.');
        }
      }
    } finally {
      if (mounted.current && scopeRef.current === requestScope && requestGeneration.current === generation) setSaving(false);
    }
  };

  const getCurrentToken = useCallback(() => latestGetToken.current(), []);
  const isCurrentEditorScope = useCallback(() => mounted.current && scopeRef.current === scope, [scope]);
  const pushNativeSheet = useCallback((kind: 'food' | 'details' | 'cover' | 'emoji', content: React.ReactNode, detents: number[], initialDetent = 0) => {
    const sheetId = sheetFlow.present(content, { detents, initialDetent });
    router.push({ pathname: `${editorRouteBase}/sheet/${kind}`, params: { sheetId } } as never);
    return sheetId;
  }, [editorRouteBase, router, sheetFlow]);

  const saveIngredient = useCallback((ingredient: RecipeIngredientDraft, key: string | null) => {
    if (!canNow(permission) || dragInProgress()) return false;
    if (ingredient.sectionKey && !sectionsRef.current.some((s) => s.key === ingredient.sectionKey)) return false;
    if (key !== null && !ingredientsRef.current.some((item) => item.key === key)) return false;
    changeIngredients((current) => {
      const old = current.find((item) => item.key === key);
      if (old && (old.sectionKey ?? null) !== (ingredient.sectionKey ?? null)) return [...current.filter((item) => item.key !== key), { ...ingredient, key: key! }];
      return saveIngredientByKey(current, ingredient, key);
    });
    return true;
  }, [canNow, permission, changeIngredients, dragInProgress]);

  const openIngredientDetails = useCallback((food: RecipeFoodChoice, existing: RecipeIngredientDraft | undefined, key: string | null, returnToSearch: boolean, units: CatalogUnits | null = null) => {
    Keyboard.dismiss();
    if (dragInProgress()) return;
    const openedGeneration = requestGeneration.current;
    const isCurrentIngredient = () => isCurrentEditorScope() && requestGeneration.current === openedGeneration;
    const initialDraft = existing ?? {
      key: newCreateRequestId(),
      sectionKey: targetSection.current,
      catalogItemId: food.id,
      catalogItemName: food.name,
      categoryEmoji: food.categoryEmoji,
      amount: '',
      unitCode: food.recipeUnitCode ?? '',
      unitLabel: food.recipeUnitLabel ?? '',
      customUnitLabel: '',
      note: '',
    };
    pushNativeSheet(
      'details',
      <RecipeIngredientDetailsSheet
        requiredPermission={permission}
        food={food}
        initialDraft={initialDraft}
        sections={sectionsRef.current}
        sectionSheetRoute={`${editorRouteBase}/sheet/sections`}
        catalogItemRoute={`${editorRouteBase}/ingredient-catalog/item`}
        existingKey={key}
        returnToSearch={returnToSearch}
        householdId={householdId!}
        expectedFlowScope={sheetFlow.scope}
        getToken={getCurrentToken}
        isCurrent={isCurrentIngredient}
        initialUnits={units}
        unitSheetRoute={`${editorRouteBase}/sheet/unit`}
        onSave={(ingredient, targetKey) => isCurrentIngredient() ? saveIngredient(ingredient, targetKey) : false}
      />,
      [0.52, 0.92],
      sectionsRef.current.length > 0 ? 1 : 0,
    );
  }, [permission, dragInProgress, editorRouteBase, getCurrentToken, householdId, isCurrentEditorScope, pushNativeSheet, saveIngredient, sheetFlow.scope]);

  const startIngredient = useCallback((food: RecipeFoodChoice, existing?: RecipeIngredientDraft) => {
    if (!householdId || dragInProgress()) return;
    openIngredientDetails(food, existing, existing?.key ?? null, false);
  }, [dragInProgress, householdId, openIngredientDetails]);

  const openFoodCreate = useCallback((query: string) => {
    if (!householdId || !isCurrentEditorScope()) return;
    router.replace({ pathname: `${editorRouteBase}/catalog-food`, params: {
      originScope: `${scope}:${createRequestId.current}`,
      ...namePrefillParams(query, namePrefillScope(userId, sessionId, householdId)),
    } } as never);
  }, [editorRouteBase, householdId, isCurrentEditorScope, router, scope, sessionId, userId]);

  const openRecipeImport = (sectionKey: string | null, foodSheetId: string) => {
    if (!householdId || !isCurrentEditorScope() || !sheetFlow.get(foodSheetId) || importFlow.current || dragInProgress()) return;
    const generation = requestGeneration.current;
    const token = newCreateRequestId();
    const isCurrent = () => isCurrentEditorScope() && requestGeneration.current === generation
      && sheetFlow.get(foodSheetId) !== null && importFlow.current?.token === token
      && sheetFlow.get(importFlow.current.id) !== null;
    Keyboard.dismiss();
    const id = sheetFlow.present(<RecipeImportSheet
      requiredPermission={permission}
      householdId={householdId} expectedFlowScope={sheetFlow.scope} getToken={getCurrentToken}
      excludedRecipeId={editing ? recipeId : undefined}
      destinationName={sectionsRef.current.find((section) => section.key === sectionKey)?.name ?? null}
      isCurrent={isCurrent}
      onImport={(source, selection, activeFoodIds) => {
        if (!canNow(permission) || !isCurrent() || dragInProgress()) return 'This editor changed. Close Import and try again.';
        try {
          const next = buildRecipeImport({ draft: draftRef.current, ingredients: ingredientsRef.current, sections: sectionsRef.current, steps: stepsRef.current }, source, selection, {
            householdId, destinationRecipeId: editing ? recipeId : undefined, sectionKey, activeFoodIds,
          });
          // Commit one fully validated addition; no source or destination API writes.
          draftRef.current = next.draft; sectionsRef.current = next.sections;
          ingredientsRef.current = next.ingredients; stepsRef.current = next.steps;
          setDraft(next.draft); setSections(next.sections); setIngredients(next.ingredients); setSteps(next.steps);
          setIngredientsDirty(true); if (next.directionCount > 0) setStepsDirty(true);
          setImportNotice(`${next.ingredientCount} ingredient${next.ingredientCount === 1 ? '' : 's'}${next.directionCount ? ` and ${next.directionCount} direction${next.directionCount === 1 ? '' : 's'}` : ''} imported from ${next.label}.`);
          return null;
        } catch (reason) { return reason instanceof Error ? reason.message : 'This recipe could not be imported.'; }
      }}
    />, { detents: [0.58, 0.94], initialDetent: 1, onDismiss: () => { if (importFlow.current?.token === token) importFlow.current = null; } });
    importFlow.current = { token, id };
    router.push({ pathname: `${editorRouteBase}/sheet/import`, params: { sheetId: id } } as never);
  };

  const openIngredientSearch = (sectionKey: string | null = null) => {
    if (sectionKey !== null && !sectionsRef.current.some((s) => s.key === sectionKey)) return;
    targetSection.current = sectionKey;
    if (!householdId || !editorLoaded || loading || saving || saveUnknown || dragInProgress()) return;
    Keyboard.dismiss();
    const token = newCreateRequestId();
    const foodSheetId = pushNativeSheet(
      'food',
      <RecipeFoodSheet
        requiredPermission={permission}
        householdId={householdId}
        expectedFlowScope={sheetFlow.scope}
        getToken={getCurrentToken}
        isCurrent={isCurrentEditorScope}
        onSelect={(food, units) => openIngredientDetails(food, undefined, null, true, units)}
        onCreate={openFoodCreate}
        onImport={() => { if (foodFlow.current?.token === token) openRecipeImport(sectionKey, foodFlow.current.id); }}
      />,
      [0.58, 0.94],
    );
    foodFlow.current = { token, id: foodSheetId };
  };

  const changeSections = (next: RecipeSectionDraft[], removedKey?: string) => {
    if (!canNow(permission) || !isCurrentEditorScope() || dragInProgress() || next.length > 20) return false;
    sectionsRef.current = next; setSections(next); setIngredientsDirty(true);
    const current = removedKey ? removeRecipeSection(ingredientsRef.current, removedKey) : ingredientsRef.current;
    const ordered = orderedSectionIngredients(current, next); ingredientsRef.current = ordered; setIngredients(ordered);
    return true;
  };
  const openSectionName = () => {
    if (!isCurrentEditorScope() || dragInProgress() || sectionsRef.current.length >= 20) return;
    const generation = requestGeneration.current;
    let id = '';
    const isCurrent = () => isCurrentEditorScope() && requestGeneration.current === generation && sheetFlow.get(id) !== null;
    id = sheetFlow.present(<RecipeSectionNameSheet requiredPermission={permission} isCurrent={isCurrent} onSave={(name) => changeSections([...sectionsRef.current, { key: `section-${newCreateRequestId()}`, name }])} />, { detents: [0.42, 0.78] });
    router.push({ pathname: `${editorRouteBase}/sheet/sections`, params: { sheetId: id } } as never);
  };
  const manageSections = () => {
    if (!isCurrentEditorScope() || dragInProgress()) return;
    const generation = requestGeneration.current; let id = '';
    const isCurrent = () => isCurrentEditorScope() && requestGeneration.current === generation && sheetFlow.get(id) !== null;
    id = sheetFlow.present(<RecipeSectionsSheet requiredPermission={permission} nameSheetRoute={`${editorRouteBase}/sheet/sections`} initialSections={sectionsRef.current} isCurrent={isCurrent} onChange={changeSections} />, { detents: [0.58, 0.94] });
    router.push({ pathname: `${editorRouteBase}/sheet/sections`, params: { sheetId: id } } as never);
  };

  const openRecipeEmojiEntry = () => {
    pushNativeSheet(
      'emoji',
      <RecipeEmojiSheet
        value={draft.coverEmoji}
        onUse={(emoji) => setDraft((current) => ({ ...current, coverKind: 'emoji', coverEmoji: emoji }))}
        onClear={() => setDraft((current) => ({ ...current, coverKind: 'initials', coverEmoji: '' }))}
      />,
      [0.46, 0.78],
    );
  };

  const openRecipeCover = () => pushNativeSheet(
    'cover',
    <RecipeCoverSheet
      draft={draft}
      onChooseInitials={() => setDraft((current) => ({ ...current, coverKind: 'initials', coverEmoji: '' }))}
      onChooseEmoji={openRecipeEmojiEntry}
    />,
    [0.48, 0.76],
  );

  useFocusEffect(useCallback(() => {
    if (!createdFood) return;
    setCreatedFood(null);
    if (createdFood.originScope !== `${scope}:${createRequestId.current}` || createdFood.item.household_id !== householdId) return;
    startIngredient({ id: createdFood.item.id, name: createdFood.item.name, categoryEmoji: null, recipeUnitCode: createdFood.item.recipe_measurement_unit_code, recipeUnitLabel: createdFood.item.recipe_measurement_unit_label });
  }, [createdFood, householdId, scope, setCreatedFood, startIngredient]));
  const saveLabel = saveUnknown ? (editing ? 'Check saved version' : 'Retry save') : saving ? 'Saving…' : 'Save';
  const saveDisabled = !allowed || !editorLoaded || loading || saving || dragging;
  const saveAction = () => <Pressable accessibilityLabel={saveLabel} accessibilityRole="button" accessibilityState={{ disabled: saveDisabled }} disabled={saveDisabled} hitSlop={10} onPress={() => void save()} style={styles.headerAction}>
    <ThemedText themeColor={saveDisabled ? 'textSecondary' : 'link'} style={styles.headerActionText}>{saveLabel}</ThemedText>
  </Pressable>;
  useLayoutEffect(() => {
    if (Platform.OS !== 'ios') navigation.setOptions({ title: editing ? 'Edit recipe' : 'New recipe', headerRight: allowed ? saveAction : undefined });
  });

  const sortableEnabled = allowed && editorLoaded && !loading && !saving && !saveUnknown;
  const editable = sortableEnabled && !dragging;

  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Edit recipe' : 'New recipe', headerRight: Platform.OS === 'ios' || !allowed ? undefined : saveAction }} />
      {Platform.OS === 'ios' && allowed ? <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button accessibilityLabel={saveLabel} disabled={saveDisabled} hidesSharedBackground onPress={() => void save()} tintColor={saveDisabled ? theme.textSecondary : theme.link} variant="plain">{saveLabel}</Stack.Toolbar.Button>
      </Stack.Toolbar> : null}
      <Screen layout="tab-stack" contentAlignment="top" animatedScrollRef={scrollRef} testID="recipe-editor-screen"
        inlineKeyboardActive={keyboardVisible}
        footer={focusedDirection && keyboardVisible ? <View collapsable={false} testID="direction-keyboard-actions" style={{ alignItems: 'flex-end', backgroundColor: theme.surface, borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Save direction step" onPress={finishDirection} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}><ThemedText themeColor="link" style={{ fontWeight: '600' }}>Save</ThemedText></Pressable>
        </View> : undefined}>
        <View style={styles.content}>
          {editing && loading ? <ActivityIndicator accessibilityLabel="Loading recipe for editing" color={theme.activity} /> : null}
          {editing && error && !editorLoaded ? <View style={styles.errorBlock}>
            <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText>
            <PrimaryButton disabled={loading} onPress={() => void loadExistingRecipe()} title="Retry loading recipe" />
          </View> : null}
          <PermissionNotice allowed={allowed} />
          {editorLoaded ? <>
            <View style={styles.coverHeader}>
              <RecipeCover recipe={{ name: draft.name || 'Recipe', cover_kind: draft.coverKind, cover_emoji: draft.coverEmoji || null }} size="hero" />
              <Pressable accessibilityRole="button" disabled={!editable} onPress={openRecipeCover} style={styles.coverAction}>
                <ThemedText themeColor="link">Change cover</ThemedText>
              </Pressable>
            </View>

            <View style={styles.field}>
              <ThemedText style={styles.fieldLabel}>Recipe name <ThemedText themeColor="error">*</ThemedText></ThemedText>
              <ThemedInput accessibilityLabel="Recipe name" editable={editable} onChangeText={(name) => { setDraft((current) => ({ ...current, name })); if (name.trim()) setError((current) => current === 'Enter a recipe name.' ? null : current); }} placeholder="Recipe name" returnKeyType="next" value={draft.name} />
              {!draft.name.trim() ? <ThemedText themeColor="textSecondary">Recipe name is required.</ThemedText> : null}
              {error === 'Enter a recipe name.' ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeadingRow}>
                <ThemedText accessibilityRole="header" style={[visualStyles.sectionTitle, styles.sectionHeadingText]}>Ingredients <ThemedText themeColor="error">*</ThemedText></ThemedText>
                <View style={styles.headingLinks}>
                  {sections.length === 0 ? <Pressable accessibilityRole="button" disabled={!editable || sections.length >= 20} onPress={openSectionName} style={[styles.headingAction, styles.headingLink]}><ThemedText themeColor={editable && sections.length < 20 ? 'link' : 'textSecondary'}>Add section</ThemedText></Pressable> : null}
                  {sections.length > 0 ? <Pressable accessibilityRole="button" disabled={!editable} onPress={manageSections} style={[styles.headingAction, styles.headingLink]}><ThemedText themeColor={editable ? 'link' : 'textSecondary'}>Manage sections</ThemedText></Pressable> : null}
                </View>
              </View>
              {importNotice ? <ThemedText accessibilityLiveRegion="polite" themeColor="link">{importNotice}</ThemedText> : null}
              <RecipeIngredientSections key={`${scope}:${dragEpoch}`} ingredients={ingredients} sections={sections}
                enabled={sortableEnabled} busy={dragging} scrollRef={scrollRef} dragBlocked={dragBlocked} interactionId={interactionId}
                onStart={startDrag} onFinish={finishDrag}
                onAdd={(sectionKey) => { void openIngredientSearch(sectionKey); }}
                onEdit={(ingredient) => startIngredient({ id: ingredient.catalogItemId, name: ingredient.catalogItemName, categoryEmoji: ingredient.categoryEmoji }, ingredient)}
                onRemove={(key) => { if (!dragInProgress()) changeIngredients((current) => current.some((item) => item.key === key) ? current.filter((item) => item.key !== key) : current); }}
                onMove={(key, direction, sectionKey) => {
                  if (!sortableEnabled || dragInProgress()) return null;
                  const current = sectionIngredients(ingredientsRef.current, sectionKey);
                  const next = moveIngredient(current, key, direction); if (next === current) return null;
                  changeIngredients((items) => reorderSectionIngredients(items, sectionKey, next.map((item) => item.key)));
                  return next.findIndex((item) => item.key === key) + 1;
                }} />
              {error === 'Add at least one Food Catalog ingredient.' ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
              <Pressable accessibilityRole="button" disabled={!editable} onPress={() => void openIngredientSearch()} style={styles.inlineAction}>
                <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus', android: 'add', web: 'add' }} size={21} tintColor={theme.link} />
                <ThemedText themeColor="link">Add ingredient</ThemedText>
              </Pressable>
              {sections.length > 0 ? <Pressable accessibilityRole="button" disabled={!editable || sections.length >= 20} onPress={openSectionName} style={styles.inlineAction}><ThemedText themeColor={editable && sections.length < 20 ? 'link' : 'textSecondary'}>Add section</ThemedText></Pressable> : null}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionTitleRow}><ThemedText accessibilityRole="header" style={visualStyles.sectionTitle}>Directions</ThemedText><ThemedText themeColor="textSecondary">Optional</ThemedText></View>
              {steps.map((step, index) => <View key={step.key} style={[styles.stepCard, { backgroundColor: theme.surface }]}>
                <View style={styles.stepHeader}>
                  <View style={[styles.stepNumber, { backgroundColor: theme.surfaceSelected }]}><ThemedText themeColor="link" style={styles.stepNumberText}>{index + 1}</ThemedText></View>
                  <ThemedText themeColor="textSecondary">Step {index + 1}</ThemedText>
                </View>
                <ThemedInput ref={(input) => { if (input) directionInputs.current.set(step.key, input); else directionInputs.current.delete(step.key); }} accessibilityLabel={`Direction step ${index + 1}`} editable={editable} multiline
                  onFocus={() => setFocusedDirection(step.key)} onBlur={() => setFocusedDirection((current) => current === step.key ? null : current)}
                  onChangeText={(instruction) => { setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, instruction } : item)); setStepsDirty(true); }} placeholder="Describe this step" textAlignVertical="top" value={step.instruction} style={styles.stepInput} />
                <View style={styles.stepActions}>
                  {focusedDirection === step.key && !keyboardVisible ? <Pressable accessibilityRole="button" accessibilityLabel="Save direction step" onPress={finishDirection} style={styles.stepAction}><ThemedText themeColor="link">Save</ThemedText></Pressable> : null}
                  <Pressable accessibilityLabel={`Move step ${index + 1} up`} accessibilityState={{ disabled: index === 0 || !editable }} disabled={index === 0 || !editable} onPress={() => { setSteps((current) => moveDirectionStep(current, index, -1)); setStepsDirty(true); }} style={styles.stepAction}><ThemedText themeColor={index === 0 ? 'textSecondary' : 'link'}>↑ Up</ThemedText></Pressable>
                  <Pressable accessibilityLabel={`Move step ${index + 1} down`} accessibilityState={{ disabled: index === steps.length - 1 || !editable }} disabled={index === steps.length - 1 || !editable} onPress={() => { setSteps((current) => moveDirectionStep(current, index, 1)); setStepsDirty(true); }} style={styles.stepAction}><ThemedText themeColor={index === steps.length - 1 ? 'textSecondary' : 'link'}>↓ Down</ThemedText></Pressable>
                  <Pressable accessibilityLabel={`Remove step ${index + 1}`} accessibilityRole="button" disabled={!editable} onPress={() => { setSteps((current) => current.filter((_item, itemIndex) => itemIndex !== index)); setStepsDirty(true); }} style={styles.stepAction}><ThemedText themeColor="error">Remove</ThemedText></Pressable>
                </View>
              </View>)}
              <Pressable accessibilityRole="button" disabled={!editable} onPress={() => { setSteps((current) => [...current, localStep()]); setStepsDirty(true); }} style={styles.inlineAction}>
                <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus', android: 'add', web: 'add' }} size={21} tintColor={theme.link} />
                <ThemedText themeColor="link">Add a step</ThemedText>
              </Pressable>
            </View>

            <MoreDetailsToggle disabled={!editable} expanded={moreDetails} onPress={() => setMoreDetails((current) => !current)} />
            {moreDetails ? <View style={styles.optionalFields}>
              <View style={styles.field}><ThemedText style={styles.fieldLabel}>Servings</ThemedText><ThemedInput accessibilityLabel="Servings" editable={editable} keyboardType="number-pad" onChangeText={(servings) => setDraft((current) => ({ ...current, servings: servings.replace(/[^0-9]/gu, '') }))} placeholder="Optional" value={draft.servings} /></View>
              <TimeFields label="Prep time" hours={draft.prepHours} minutes={draft.prepMinutes} editable={editable} onHours={(prepHours) => setDraft((current) => ({ ...current, prepHours: prepHours.replace(/[^0-9]/gu, '') }))} onMinutes={(prepMinutes) => setDraft((current) => ({ ...current, prepMinutes: prepMinutes.replace(/[^0-9]/gu, '').slice(0, 2) }))} />
              <TimeFields label="Cook time" hours={draft.cookHours} minutes={draft.cookMinutes} editable={editable} onHours={(cookHours) => setDraft((current) => ({ ...current, cookHours: cookHours.replace(/[^0-9]/gu, '') }))} onMinutes={(cookMinutes) => setDraft((current) => ({ ...current, cookMinutes: cookMinutes.replace(/[^0-9]/gu, '').slice(0, 2) }))} />
              <View style={styles.field}><ThemedText style={styles.fieldLabel}>Notes</ThemedText><ThemedInput accessibilityLabel="Recipe notes" editable={editable} multiline onChangeText={(notes) => setDraft((current) => ({ ...current, notes }))} placeholder="Tips or substitutions" textAlignVertical="top" value={draft.notes} style={styles.notesInput} /></View>
              <View style={styles.field}><ThemedText style={styles.fieldLabel}>Source link</ThemedText><ThemedInput accessibilityLabel="Recipe source link" autoCapitalize="none" editable={editable} keyboardType="url" onChangeText={(sourceUrl) => setDraft((current) => ({ ...current, sourceUrl }))} placeholder="https://" value={draft.sourceUrl} /></View>
            </View> : null}
          </> : null}

          {error && editorLoaded && error !== 'Enter a recipe name.' && error !== 'Add at least one Food Catalog ingredient.' ? <ThemedText accessibilityRole="alert" themeColor="error">{error}</ThemedText> : null}
          {optionalFieldsError && editorLoaded ? <ThemedText accessibilityRole="alert" themeColor="error">{optionalFieldsError}</ThemedText> : null}
          {saveUnknown && editorLoaded ? <PrimaryButton disabled={saving} onPress={() => void checkUnknownSave()} title={editing ? 'Check saved version' : 'Retry save safely'} /> : null}
          {conflictNeedsReload && editing ? <PrimaryButton disabled={saving} onPress={() => void loadExistingRecipe()} title="Reload latest recipe" /> : null}
        </View>
      </Screen>
      {leaveGuard.confirmation}
    </>
  );
}

function TimeFields({ label, hours, minutes, editable, onHours, onMinutes }: { label: string; hours: string; minutes: string; editable: boolean; onHours: (value: string) => void; onMinutes: (value: string) => void }) {
  return <View style={styles.timeFields}>
    <ThemedText style={styles.fieldLabel}>{label}</ThemedText>
    <View style={styles.splitFields}>
      <View style={[styles.field, styles.splitField]}><ThemedText themeColor="textSecondary">Hours</ThemedText><ThemedInput accessibilityLabel={`${label} hours`} editable={editable} keyboardType="number-pad" onFocus={() => { if (hours === '0') onHours(''); }} onChangeText={onHours} value={hours} /></View>
      <View style={[styles.field, styles.splitField]}><ThemedText themeColor="textSecondary">Minutes</ThemedText><ThemedInput accessibilityLabel={`${label} minutes`} editable={editable} keyboardType="number-pad" onFocus={() => { if (minutes === '0') onMinutes(''); }} onChangeText={onMinutes} value={minutes} /></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 24, paddingBottom: 32 },
  headerAction: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 56 },
  headerActionText: { fontSize: 16, fontWeight: '600' },
  coverHeader: { alignItems: 'center', gap: 14, paddingTop: 6, paddingBottom: 4 },
  coverAction: { alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  field: { gap: 8 },
  fieldLabel: { fontWeight: '600' },
  section: { gap: 12 },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingLinks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', columnGap: 8, maxWidth: '70%' },
  headingLink: { flexShrink: 1, paddingHorizontal: 0 },
  sectionHeadingText: { flex: 1, flexShrink: 1, minWidth: 0 },
  headingAction: { alignItems: 'center', justifyContent: 'center', flexShrink: 0, minHeight: 44, minWidth: 44, paddingHorizontal: 4 },
  sectionTitleRow: { alignItems: 'baseline', flexDirection: 'row', gap: 8 },
  inlineAction: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 10, minHeight: 44, paddingHorizontal: 4 },
  stepCard: { borderRadius: 16, gap: 12, padding: 14 },
  stepHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  stepNumber: { alignItems: 'center', borderRadius: 16, height: 32, justifyContent: 'center', width: 32 },
  stepNumberText: { fontWeight: '700' },
  stepInput: { minHeight: 88, lineHeight: 24 },
  stepActions: { alignItems: 'center', flexDirection: 'row', justifyContent: 'flex-end', gap: 14 },
  stepAction: { alignItems: 'center', justifyContent: 'center', minHeight: 42, paddingHorizontal: 4 },
  optionalFields: { gap: 20 },
  timeFields: { gap: 8 },
  splitFields: { flexDirection: 'row', gap: 12 },
  splitField: { flex: 1 },
  notesInput: { minHeight: 90 },
  errorBlock: { gap: 8 },
});
