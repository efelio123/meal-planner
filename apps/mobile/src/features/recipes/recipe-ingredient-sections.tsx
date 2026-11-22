import { useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import Sortable from 'react-native-sortables';
import { scheduleOnRN } from 'react-native-worklets';
import { SymbolView } from 'expo-symbols';
import { ThemedText } from '@/components/themed-text';
import { visualStyles } from '@/components/visual-roles';
import { useTheme } from '@/hooks/use-theme';
import type { RecipeIngredientDraft } from './recipe-form-utils';
import { RecipeIngredientList, type RecipeDragLock } from './recipe-ingredient-list';
import { sectionIngredients, type RecipeSectionDraft } from './recipe-sections';
import type { IngredientTransfer } from './recipe-ingredient-transfer';

type Props = {
  ingredients: RecipeIngredientDraft[]; sections: RecipeSectionDraft[];
  enabled: boolean; busy: boolean; interactionId: string;
  scrollRef: AnimatedRef<ComponentRef<typeof ScrollView>>; dragBlocked: SharedValue<RecipeDragLock>;
  onStart: (key: string) => void;
  onFinish: (keys: string[], completed: boolean, sectionKey: string | null, transfer?: IngredientTransfer | null) => void;
  onMove: (key: string, direction: -1 | 1, sectionKey: string | null) => number | null;
  onEdit: (ingredient: RecipeIngredientDraft) => void; onRemove: (key: string) => void;
  onAdd: (sectionKey: string | null) => void;
};

export function RecipeIngredientSections(props: Props) {
  const transfer = useSharedValue<IngredientTransfer | null>(null);
  return <Sortable.MultiZoneProvider>
    {[...props.sections, { key: null, name: props.sections.length ? 'Other ingredients' : '' }].map((section) => (
      <IngredientSection key={section.key ?? 'unassigned'} {...props} section={section} transfer={transfer} />
    ))}
  </Sortable.MultiZoneProvider>;
}

function IngredientSection({ section, transfer, ...props }: Props & {
  section: { key: string | null; name: string }; transfer: SharedValue<IngredientTransfer | null>;
}) {
  const theme = useTheme();
  const [highlighted, setHighlighted] = useState(false);
  const rows = sectionIngredients(props.ingredients, section.key);
  const key = section.key;
  const appendTarget = () => {
    'worklet';
    const active = transfer.get();
    if (!active || active.frozen) return;
    transfer.set({ ...active, overSource: active.sourceSectionKey === key, target: active.sourceSectionKey === key ? null : { sectionKey: key, beforeKey: null } });
  };
  useAnimatedReaction(() => {
    const active = transfer.get();
    return Boolean(active?.target && active.target.sectionKey === key && active.sourceSectionKey !== key);
  }, (next, previous) => { if (next !== previous) scheduleOnRN(setHighlighted, next); });
  const targetStyle = useAnimatedStyle(() => {
    const active = transfer.get();
    const hover = active?.target?.sectionKey === key && active.sourceSectionKey !== key;
    return { backgroundColor: hover ? theme.dropTargetBackground : 'transparent', borderColor: hover ? theme.dropTargetBorder : 'transparent' };
  });
  const endIndicator = useAnimatedStyle(() => {
    const active = transfer.get();
    return { opacity: active?.target?.sectionKey === key && active.target.beforeKey === null ? 1 : 0 };
  });
  return <Sortable.BaseZone collapsable={false} onItemEnter={appendTarget} onItemLeave={() => {
    'worklet';
    const active = transfer.get();
    if (!active || active.frozen) return;
    if (active.sourceSectionKey === key) transfer.set({ ...active, overSource: false });
    else if (active.target?.sectionKey === key) transfer.set({ ...active, target: null });
  }} testID={`ingredient-section-${key ?? 'unassigned'}`}>
    <Animated.View style={[styles.group, targetStyle]}>
      {section.name ? <Sortable.BaseZone collapsable={false} onItemEnter={appendTarget}>
        <View style={styles.heading}>
          <ThemedText accessibilityRole="header" style={[visualStyles.sectionTitle, styles.title, highlighted && { color: theme.dropTargetText }]}>{section.name}</ThemedText>
          {key !== null ? <Pressable accessibilityRole="button" accessibilityLabel={`Add ingredient to ${section.name}`} disabled={!props.enabled || props.busy} onPress={() => props.onAdd(key)} style={styles.add}>
            <SymbolView accessibilityElementsHidden importantForAccessibility="no" name={{ ios: 'plus', android: 'add', web: 'add' }} size={21} tintColor={highlighted ? theme.dropTargetText : theme.link} />
          </Pressable> : null}
        </View>
      </Sortable.BaseZone> : null}
      {rows.length ? <RecipeIngredientList ingredients={rows} enabled={props.enabled} busy={props.busy} scrollRef={props.scrollRef}
        dragBlocked={props.dragBlocked} interactionId={props.interactionId} onStart={props.onStart}
        onFinish={(keys, complete, destination) => props.onFinish(keys, complete, key, destination)}
        onEdit={props.onEdit} onRemove={props.onRemove} onMove={(row, direction) => props.onMove(row, direction, key)}
        transfer={props.sections.length ? { state: transfer, sectionKey: key } : undefined} />
        : <ThemedText themeColor="textSecondary" style={highlighted && { color: theme.dropTargetText }}>{props.sections.length ? 'No ingredients in this section yet.' : 'Add at least one Food Catalog item to save this recipe.'}</ThemedText>}
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.endIndicator, { backgroundColor: theme.dropTargetBorder }, endIndicator]} />
    </Animated.View>
  </Sortable.BaseZone>;
}

const styles = StyleSheet.create({
  group: { gap: 10, borderRadius: 16, borderWidth: 2, padding: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, flexShrink: 1, minWidth: 0 },
  add: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  endIndicator: { height: 3, borderRadius: 2 },
});
