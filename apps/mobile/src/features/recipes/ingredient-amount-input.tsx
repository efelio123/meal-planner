import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { SecondaryButton, ThemedInput } from '@/components/themed-controls';

type Props = { editable: boolean; value: string; onChangeText: (value: string) => void };

/** Trial numeric entry: native decimal keys plus explicit mixed-fraction controls. */
export function IngredientAmountInput({ editable, value, onChangeText }: Props) {
  const input = useRef<TextInputInstance>(null);
  const selection = useRef({ start: value.length, end: value.length });
  const [forcedSelection, setForcedSelection] = useState<{ start: number; end: number } | undefined>();
  const insert = (text: string) => {
    if (!editable) return;
    const start = Math.min(selection.current.start, value.length);
    const end = Math.min(Math.max(selection.current.end, start), value.length);
    onChangeText(value.slice(0, start) + text + value.slice(end));
    selection.current = { start: start + text.length, end: start + text.length };
    setForcedSelection(selection.current);
    input.current?.focus();
  };
  return <View style={styles.field}>
    <ThemedInput ref={input} editable={editable} accessibilityLabel="Ingredient amount" autoCapitalize="none" autoCorrect={false}
      keyboardType="decimal-pad" selection={forcedSelection} onSelectionChange={(event) => { selection.current = event.nativeEvent.selection; setForcedSelection(undefined); }}
      onChangeText={(next) => {
        const cursor = Math.max(0, Math.min(next.length, selection.current.end + next.length - value.length));
        selection.current = { start: cursor, end: cursor };
        setForcedSelection(undefined); onChangeText(next);
      }} placeholder="e.g. 2 or 1/2" value={value} />
    {editable ? <View style={styles.actions}>
      <SecondaryButton title="/" accessibilityLabel="Insert fraction slash" onPress={() => insert('/')} />
      <SecondaryButton title="Space" accessibilityLabel="Insert space for mixed fraction" onPress={() => insert(' ')} />
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({ field: { gap: 8 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
