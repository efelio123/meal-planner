import { ThemedInput } from '@/components/themed-controls';

type Props = { editable: boolean; value: string; onChangeText: (value: string) => void };

/** Shared amount field; fraction-keypad trial can be reverted independently. */
export function IngredientAmountInput({ editable, value, onChangeText }: Props) {
  return <ThemedInput editable={editable} accessibilityLabel="Ingredient amount" autoCapitalize="none" autoCorrect={false}
    keyboardType="default" onChangeText={onChangeText} placeholder="e.g. 2 or 1/2" value={value} />;
}
