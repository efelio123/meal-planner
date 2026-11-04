import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { IngredientAmountInput } from './ingredient-amount-input';
import { isValidRecipeAmount } from './recipe-form-utils';
function Field({ initial = '', editable = true }: { initial?: string; editable?: boolean }) {
  const [value, setValue] = useState(initial);
  return <IngredientAmountInput editable={editable} value={value} onChangeText={setValue} />;
}
it('uses native decimal keys and builds a mixed fraction without opening alphabetic keys', async () => {
  await render(<Field />);
  expect(screen.getByLabelText('Ingredient amount').props.keyboardType).toBe('decimal-pad');
  await fireEvent.changeText(screen.getByLabelText('Ingredient amount'), '2');
  await fireEvent.press(screen.getByRole('button', { name: 'Insert space for mixed fraction' }));
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('2 ');
  await fireEvent.changeText(screen.getByLabelText('Ingredient amount'), '2 2');
  await fireEvent.press(screen.getByRole('button', { name: 'Insert fraction slash' }));
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('2 2/');
  await fireEvent.changeText(screen.getByLabelText('Ingredient amount'), '2 2/3');
  expect(isValidRecipeAmount(screen.getByLabelText('Ingredient amount').props.value)).toBe(true);
});
it('inserts at the cursor and replaces selected text instead of appending', async () => {
  await render(<Field initial="23" />);
  await fireEvent(screen.getByLabelText('Ingredient amount'), 'selectionChange', { nativeEvent: { selection: { start: 1, end: 1 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Insert fraction slash' }));
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('2/3');
  await fireEvent(screen.getByLabelText('Ingredient amount'), 'selectionChange', { nativeEvent: { selection: { start: 1, end: 2 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Insert space for mixed fraction' }));
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('2 3');
});
it('preserves decimals and blank To taste input without adding tokens automatically', async () => {
  await render(<Field initial="0.5" />);
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('0.5');
  await fireEvent.changeText(screen.getByLabelText('Ingredient amount'), '');
  expect(screen.getByLabelText('Ingredient amount').props.value).toBe('');
  expect(isValidRecipeAmount('')).toBe(true);
});
it('does not offer mutation controls for a read-only ingredient', async () => {
  await render(<Field initial="1/2" editable={false} />);
  expect(screen.getByLabelText('Ingredient amount').props.editable).toBe(false);
  expect(screen.queryByRole('button', { name: 'Insert fraction slash' })).toBeNull();
});
