import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useFocusEffect, useRouter } from 'expo-router';

import { PrimaryButton, ThemedInput } from '@/components/themed-controls';
import { KeyboardAwareSheet } from '@/components/keyboard-aware-sheet';
import { ThemedText } from '@/components/themed-text';
import { EmojiText } from '@/components/emoji-text';
import { DisclosureChevron, visualStyles } from '@/components/visual-roles';
import { useTheme } from '@/hooks/use-theme';
import { useNativeSheetFlow } from '@/features/native-sheets/native-sheet-context';

export type ChoiceOption = { id: string; label: string; group?: string; emoji?: string | null };

type ChoiceData = { choices: ChoiceOption[]; selectedId?: string };

// Native-sheet content is registered outside the field's React subtree. Keep
// its choices live without remounting (and losing search) when Manage returns.
function createChoiceData(initial: ChoiceData) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    update: (next: ChoiceData) => {
      if (snapshot.choices === next.choices && snapshot.selectedId === next.selectedId) return;
      snapshot = next;
      listeners.forEach((listener) => listener());
    },
  };
}

type MultipleChoice = {
  selected: string[];
  resetId: string;
  onApply: (ids: string[]) => void;
};

type ChoiceSheetProps = {
  multiple?: MultipleChoice;
  expectedScope: string;
  label: string;
  data: ReturnType<typeof createChoiceData>;
  emptyChoiceLabel?: string;
  searchable: boolean;
  createActionLabel?: string;
  manageActionLabel?: string;
  customValue?: string;
  onSelect?: (id: string) => void;
  onCreate?: (query: string) => void;
  onManage?: () => void;
  onCustomSelect?: (value: string) => void;
};

function ChoiceSheet({ multiple, expectedScope, label, data, emptyChoiceLabel, searchable, createActionLabel, manageActionLabel, customValue, onSelect, onCreate, onManage, onCustomSelect }: ChoiceSheetProps) {
  const theme = useTheme();
  const router = useRouter();
  const flow = useNativeSheetFlow();
  const leaving = useRef(false);
  const { choices, selectedId } = useSyncExternalStore(data.subscribe, data.getSnapshot, data.getSnapshot);
  useFocusEffect(useCallback(() => { leaving.current = false; }, []));
  const [draft, setDraft] = useState(multiple?.selected ?? []);
  const checked = (id: string) => multiple
    ? (id === multiple.resetId ? draft.length === 0 : draft.includes(id))
    : selectedId === id;
  const [search, setSearch] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState(customValue ?? '');
  const searchInput = useRef<TextInputInstance>(null);
  const results = useRef<ScrollViewInstance>(null);
  const filtered = choices.filter((choice) => choice.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const canLeave = () => {
    if (leaving.current || flow.scope !== expectedScope) return false;
    leaving.current = true;
    searchInput.current?.blur();
    Keyboard.dismiss();
    return true;
  };
  const close = () => { if (canLeave()) router.back(); };
  const choose = (id: string) => { if (canLeave()) { onSelect?.(id); router.back(); } };
  const toggle = (id: string) => {
    if (!multiple) return choose(id);
    setDraft((current) => id === multiple.resetId ? [] : current.includes(id)
      ? current.filter((entry) => entry !== id) : [...current, id]);
  };
  const runRouteAction = (action?: () => void) => {
    // Route atomically on the owner stack. Shopping presents a full-screen
    // modal above this picker; card destinations elsewhere replace it.
    if (action && canLeave()) action();
  };

  return <KeyboardAwareSheet bottomAnchored={Boolean(onCustomSelect)} testID="catalog-choice-keyboard-area" style={styles.keyboardArea}>
    <View collapsable={false} accessibilityViewIsModal testID="catalog-choice-sheet" style={[styles.sheet, { backgroundColor: theme.elevatedSurface }]}>
    <View collapsable={false} testID="catalog-choice-header" style={styles.sheetHeading}>
      <ThemedText accessibilityRole="header" style={visualStyles.sheetTitle}>{customMode ? 'Custom unit' : label}</ThemedText>
      <Pressable accessibilityLabel={`Close ${label} choices`} accessibilityRole="button" onPress={close} style={styles.closeButton}><ThemedText themeColor="link" style={visualStyles.sheetActionText}>{multiple ? 'Cancel' : customMode ? 'Back' : 'Done'}</ThemedText></Pressable>
    </View>
    {customMode ? <>
      <ScrollView testID="catalog-custom-unit-scroll" contentContainerStyle={styles.customEntry} keyboardShouldPersistTaps="handled" automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" style={styles.choices}>
        <ThemedText themeColor="textSecondary">For this ingredient only</ThemedText>
        <ThemedInput accessibilityLabel="Custom recipe unit" autoFocus maxLength={40} onChangeText={setCustomText} placeholder="e.g. pinch" value={customText} />
      </ScrollView>
      <View collapsable={false} testID="catalog-custom-unit-footer" style={styles.footer}>
        <PrimaryButton disabled={!customText.trim()} onPress={() => { if (canLeave()) { onCustomSelect?.(customText.trim()); router.back(); } }} title="Use custom unit" />
      </View>
    </> : <>
      {searchable ? <ThemedInput ref={searchInput} accessibilityLabel={`Search ${label}`} onChangeText={(value) => { setSearch(value); results.current?.scrollTo({ y: 0, animated: false }); }} placeholder={`Search ${label.toLocaleLowerCase()}`} value={search} returnKeyType="search" /> : null}
      <ScrollView ref={results} testID="catalog-choice-scroll" automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.list} keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} keyboardShouldPersistTaps="handled" style={styles.choices}>
        <View style={[styles.choiceCard, { backgroundColor: theme.surface, borderColor: theme.surfaceSelected }]}>
          {emptyChoiceLabel ? <Pressable accessibilityLabel={emptyChoiceLabel} accessibilityRole="button" accessibilityState={{ selected: !selectedId }} onPress={() => choose('')} style={styles.choice}><SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'circle.slash', android: 'block', web: 'block' }} size={24} tintColor={theme.textSecondary} /><ThemedText style={styles.choiceLabel}>{emptyChoiceLabel}</ThemedText>{!selectedId ? <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={20} tintColor={theme.link} /> : null}</Pressable> : null}
          {filtered.map((choice, index) => <View key={choice.id} style={(index > 0 || Boolean(emptyChoiceLabel)) && { borderTopColor: theme.border, ...visualStyles.groupedDivider }}>
            {choice.group && (index === 0 || filtered[index - 1]?.group !== choice.group) ? <ThemedText style={styles.groupHeading} themeColor="textSecondary">{choice.group}</ThemedText> : null}
            <Pressable accessibilityLabel={choice.label} accessibilityRole={multiple ? "checkbox" : "button"} accessibilityState={multiple ? { checked: checked(choice.id) } : { selected: checked(choice.id) }} onPress={() => toggle(choice.id)} style={styles.choice}>
              {choice.emoji ? <EmojiText style={styles.choiceEmoji}>{choice.emoji}</EmojiText> : null}
              <ThemedText style={styles.choiceLabel}>{choice.label}</ThemedText>
              {multiple && !checked(choice.id) && <SymbolView accessibilityElementsHidden importantForAccessibility="no"
                name={{ ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' }} size={20} tintColor={theme.textSecondary} />}
              {checked(choice.id) ? <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={20} tintColor={theme.link} /> : null}
            </Pressable>
          </View>)}
          {filtered.length === 0 ? <ThemedText themeColor="textSecondary" style={styles.noChoices}>No matching choices.</ThemedText> : null}
        </View>
      </ScrollView>
      {multiple && <View collapsable={false} style={styles.footer}>
        <PrimaryButton title="Done" onPress={() => {
          if (canLeave()) {
            multiple.onApply(draft.filter((id) => choices.some((choice) => choice.id === id)));
            router.back();
          }
        }} />
      </View>}
      {onCustomSelect ? <View collapsable={false} testID="catalog-custom-unit-action" style={styles.footer}>
        <Pressable accessibilityRole="button" onPress={() => { searchInput.current?.blur(); Keyboard.dismiss(); setCustomMode(true); }} style={[styles.customAction, { borderTopColor: theme.border }]}>
          <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'pencil', android: 'edit', web: 'edit' }} size={24} tintColor={theme.link} />
          <ThemedText themeColor="link" style={styles.choiceLabel}>Use custom unit</ThemedText><DisclosureChevron variant="action" />
        </Pressable>
      </View> : null}
      {onCreate || onManage ? <View collapsable={false} testID="catalog-choice-footer" style={styles.footer}>
      {onCreate || onManage ? <View style={[styles.actions, { borderColor: theme.surfaceSelected, backgroundColor: theme.surfaceSelected }]}>
        {onCreate ? <Pressable accessibilityLabel={createActionLabel} accessibilityRole="button" onPress={() => runRouteAction(() => onCreate(search.trim()))} style={styles.action}><SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus.circle', android: 'add_circle', web: 'add_circle' }} size={26} tintColor={theme.link} /><ThemedText themeColor="link">{createActionLabel}</ThemedText></Pressable> : null}
        {onManage ? <Pressable accessibilityLabel={manageActionLabel} accessibilityRole="button" onPress={() => runRouteAction(onManage)} style={[styles.action, { borderTopColor: theme.border }]}><SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'gearshape', android: 'settings', web: 'settings' }} size={26} tintColor={theme.link} /><ThemedText themeColor="link">{manageActionLabel}</ThemedText></Pressable> : null}
      </View> : null}
      </View> : null}
    </>}
    </View>
  </KeyboardAwareSheet>;
}

export function ChoicePicker({ multiple, accessibilityValueLabel, label, value, selectedId, choices, onSelect, onCreate, onManage, onOpen, onCustomSelect, emptyChoiceLabel, searchable: searchableOverride, createLabel, manageLabel, sheetRoute, sheetDetents, sheetInitialDetentIndex, disabled = false, compact = false }: (
  { multiple: MultipleChoice; onSelect?: never } | { multiple?: undefined; onSelect: (id: string) => void }
) & {
  label: string;
  value: string;
  selectedId?: string;
  choices: ChoiceOption[];
  accessibilityValueLabel?: string;
  /** Open a destination in the same stack, retaining the picker for modal flows. */
  onCreate?: (query: string) => void;
  /** Open a destination in the same stack, retaining the picker for modal flows. */
  onManage?: () => void;
  onOpen?: () => void;
  /** Optional per-field value; does not create a household Catalog choice. */
  onCustomSelect?: (value: string) => void;
  emptyChoiceLabel?: string;
  searchable?: boolean;
  createLabel?: string;
  manageLabel?: string;
  /** Use the owning stack for a sheet that must sit above another sheet. */
  sheetRoute?: string;
  /** Override the opening height when an owning flow needs a compact picker. */
  sheetDetents?: number[];
  /** Start at a taller detent while preserving the native drag range. */
  sheetInitialDetentIndex?: number;
  disabled?: boolean;
  compact?: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  const { present, scope } = useNativeSheetFlow();
  const [data] = useState(() => createChoiceData({ choices, selectedId }));
  useLayoutEffect(() => { data.update({ choices, selectedId }); }, [choices, data, selectedId]);
  const searchable = searchableOverride ?? choices.length > 6;
  const createActionLabel = createLabel ?? `Create ${label.toLocaleLowerCase().replace(/ \(optional\)/, '')}`;
  const manageActionLabel = manageLabel ?? `Manage ${label.toLocaleLowerCase().replace(/ \(optional\)/, '')}s`;

  const open = () => {
    onOpen?.();
    const sheetId = present(
      <ChoiceSheet
        multiple={multiple}
        expectedScope={scope}
        label={label}
        data={data}
        emptyChoiceLabel={emptyChoiceLabel}
        searchable={searchable}
        createActionLabel={onCreate ? createActionLabel : undefined}
        manageActionLabel={onManage ? manageActionLabel : undefined}
        customValue={selectedId === '__custom__' ? value : ''}
        onSelect={onSelect}
        onCreate={onCreate}
        onManage={onManage}
        onCustomSelect={onCustomSelect}
      />,
      { direct: true, detents: sheetDetents ?? (onCustomSelect || choices.length > 3 ? [0.58, 0.94] : [0.38, 0.76]), ...((sheetInitialDetentIndex !== undefined || onCustomSelect) ? { initialDetent: sheetInitialDetentIndex ?? 1 } : {}) },
    );
    router.push({ pathname: sheetRoute ?? '/native-sheet/[sheetId]', params: { sheetId } } as never);
  };

  return <View style={[styles.field, compact && styles.compactField]}>
    {compact ? <Pressable testID="choice-picker-field" accessibilityLabel={`${label}: ${accessibilityValueLabel || value || 'Not selected'}`} accessibilityRole="button" disabled={disabled} onPress={open} style={[styles.select, styles.compactSelect, { backgroundColor: theme.inputBackground, borderColor: theme.border, opacity: disabled ? 0.6 : 1 }]}>
      <View style={styles.selectCopy}><ThemedText themeColor="textSecondary">{label}</ThemedText><ThemedText style={styles.selectedValue}>{value || 'Select…'}</ThemedText></View><DisclosureChevron />
    </Pressable> : <>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <Pressable testID="choice-picker-field" accessibilityLabel={`${label}: ${accessibilityValueLabel || value || 'Not selected'}`} accessibilityRole="button" disabled={disabled} onPress={open} style={[styles.select, { backgroundColor: theme.inputBackground, borderColor: theme.border, opacity: disabled ? 0.6 : 1 }]}>
        <ThemedText>{value || 'Select…'}</ThemedText><ThemedText themeColor="textSecondary">⌄</ThemedText>
      </Pressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  keyboardArea: { flex: 1, minHeight: 0 },
  field: { gap: 8 },
  compactField: { gap: 0 },
  label: { fontWeight: '600' },
  select: { alignItems: 'center', borderRadius: 10, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 14 },
  compactSelect: { minHeight: 76, paddingVertical: 10 },
  selectCopy: { flex: 1, gap: 2 },
  selectedValue: { fontSize: 17 },
  sheet: { flex: 1, minHeight: 0, gap: 12, paddingBottom: 12, paddingHorizontal: 22, paddingTop: 12 },
  sheetHeading: { flexShrink: 0, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 },
  closeButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 50 },
  choices: { flex: 1, flexShrink: 1, minHeight: 0 },
  footer: { flexShrink: 0, gap: 12 },
  list: { gap: 2, paddingBottom: 8 },
  choiceCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  choice: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between', minHeight: 58, paddingHorizontal: 16 },
  choiceEmoji: { width: 32 },
  choiceLabel: { flex: 1 },
  groupHeading: { fontSize: 13, fontWeight: '600', paddingBottom: 4, paddingHorizontal: 16, paddingTop: 14 },
  noChoices: { padding: 16 },
  customAction: { alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, minHeight: 58, paddingTop: 8 },
  customEntry: { gap: 14, paddingBottom: 8 },
  actions: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  action: { alignItems: 'center', flexDirection: 'row', gap: 18, minHeight: 64, paddingHorizontal: 20 },
});
