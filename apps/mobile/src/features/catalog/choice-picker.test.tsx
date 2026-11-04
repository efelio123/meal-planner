import React from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { ChoicePicker } from './choice-picker';

const mockPresent = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockMode: 'light' | 'dark' = 'light';
let mockScope = 'test-scope';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useFocusEffect: (callback: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(callback, [callback]);
  },
}));
jest.mock('@/features/native-sheets/native-sheet-context', () => ({ useNativeSheetFlow: () => ({ present: mockPresent, scope: mockScope }) }));
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: () => mockMode }));
jest.mock('expo-symbols', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: Record<string, unknown>) => ReactModule.createElement(View, props) };
});

async function openPicker(choices: { id: string; label: string; emoji?: string | null; group?: string }[], options: { label?: string; createLabel?: string; manageLabel?: string; searchable?: boolean } = {}) {
  const onSelect = jest.fn();
  const onOpen = jest.fn();
  const onCreate = jest.fn();
  const onManage = jest.fn();
  const label = options.label ?? 'Category';
  const field = await render(<ChoicePicker
    label={label}
    choices={choices}
    value=""
    selectedId=""
    searchable={options.searchable}
    createLabel={options.createLabel ?? 'Create category'}
    manageLabel={options.manageLabel ?? 'Manage categories'}
    onSelect={onSelect}
    onOpen={onOpen}
    onCreate={onCreate}
    onManage={onManage}
  />);
  await fireEvent.press(field.getByTestId('choice-picker-field'));
  const [content, sheetOptions] = mockPresent.mock.calls.at(-1)!;
  const sheet = await render(content as React.ReactElement);
  return { ...field, ...sheet, content, onSelect, onOpen, onCreate, onManage, sheetOptions };
}

describe('Catalog choice native sheet', () => {
  beforeEach(() => {
    mockPresent.mockClear();
    mockPush.mockClear();
    mockBack.mockClear();
    mockMode = 'light';
    mockScope = 'test-scope';
  });


  it('preserves a bounded native frame for long calendar choices and can select the final option', async () => {
    const onSelect = jest.fn();
    const field = await render(<ChoicePicker label="Calendar" value="Create a Meal Planner calendar" selectedId="create" choices={[{ id: 'create', label: 'Create a Meal Planner calendar' }, ...Array.from({ length: 30 }, (_, index) => ({ id: `calendar-${index}`, label: `Family calendar ${index}` }))]} onSelect={onSelect} />);
    await fireEvent.press(field.getByTestId('choice-picker-field'));
    const [content, options] = mockPresent.mock.calls.at(-1)!;
    expect(options).toEqual({ direct: true, detents: [0.58, 0.94] });
    const sheet = await render(content as React.ReactElement);
    expect(sheet.getByTestId('catalog-choice-sheet').props.collapsable).toBe(false);
    expect(sheet.getByTestId('catalog-choice-header').props.collapsable).toBe(false);
    expect(StyleSheet.flatten(sheet.getByTestId('catalog-choice-scroll').props.style)).toMatchObject({ flex: 1, minHeight: 0 });
    expect(sheet.queryByTestId('catalog-choice-footer')).toBeNull();
    await fireEvent.changeText(sheet.getByLabelText('Search Calendar'), 'Family calendar 29');
    await fireEvent.press(sheet.getByRole('button', { name: 'Family calendar 29' }));
    expect(onSelect).toHaveBeenCalledWith('calendar-29'); expect(mockBack).toHaveBeenCalledTimes(1);
  });
  it('preserves native footer actions below the scrolling list in related Catalog pickers', async () => {
    const view = await openPicker(Array.from({ length: 30 }, (_, index) => ({ id: `store-${index}`, label: `Store ${index}` })), { label: 'Store', createLabel: 'Create store', manageLabel: 'Manage stores' });
    const footer = view.getByTestId('catalog-choice-footer');
    expect(footer.props.collapsable).toBe(false);
    expect(within(footer).getByRole('button', { name: 'Create store' })).toBeTruthy();
    expect(within(view.getByTestId('catalog-choice-scroll')).queryByRole('button', { name: 'Manage stores' })).toBeNull();
  });
  it('anchors a plain custom-unit action after search results and retains a fixed custom-entry save', async () => {
    const onCustomSelect = jest.fn();
    const field = await render(<ChoicePicker label="Unit" choices={Array.from({ length: 40 }, (_, index) => ({ id: `unit-${index}`, label: `Unit ${index}` }))} value="" searchable onSelect={jest.fn()} onCustomSelect={onCustomSelect} />);
    await fireEvent.press(field.getByTestId('choice-picker-field'));
    const [content, options] = mockPresent.mock.calls.at(-1)!;
    expect(options).toMatchObject({ initialDetent: 1, detents: [0.58, 0.94] });
    const sheet = await render(content as React.ReactElement);
    await fireEvent(sheet.getByLabelText('Search Unit'), 'focus');
    await fireEvent.changeText(sheet.getByLabelText('Search Unit'), 'Unit 39');
    expect(sheet.getByTestId('catalog-custom-unit-action').props.collapsable).toBe(false);
    expect(within(sheet.getByTestId('catalog-custom-unit-action')).getByRole('button', { name: 'Use custom unit' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Unit 39' })).toBeTruthy();
    expect(within(sheet.getByTestId('catalog-choice-scroll')).queryByRole('button', { name: 'Use custom unit' })).toBeNull();
    const action = sheet.getByRole('button', { name: 'Use custom unit' });
    const actionStyle = StyleSheet.flatten(action.props.style);
    expect(actionStyle.borderTopWidth).toBe(StyleSheet.hairlineWidth);
    expect(actionStyle.backgroundColor).toBeUndefined();
    expect(actionStyle.borderRadius).toBeUndefined();
    const siblings = sheet.getByTestId('catalog-choice-sheet').children;
    expect(siblings.indexOf(sheet.getByTestId('catalog-custom-unit-action'))).toBeGreaterThan(siblings.indexOf(sheet.getByTestId('catalog-choice-scroll')));

    await fireEvent.press(sheet.getByRole('button', { name: 'Use custom unit' }));
    expect(within(sheet.getByTestId('catalog-custom-unit-scroll')).queryByRole('button', { name: 'Use custom unit' })).toBeNull();
    expect(sheet.getByTestId('catalog-custom-unit-footer').props.collapsable).toBe(false);
    await fireEvent.changeText(sheet.getByLabelText('Custom recipe unit'), 'pinch');
    await fireEvent.press(sheet.getByRole('button', { name: 'Use custom unit' }));
    expect(onCustomSelect).toHaveBeenCalledWith('pinch');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it.each(['Create category', 'Manage categories'])('hands off %s once without issuing a separate Back', async (action) => {
    const view = await openPicker([{ id: 'produce', label: 'Produce' }]);
    const button = view.getByRole('button', { name: action });
    await fireEvent.press(button);
    await fireEvent.press(button);
    const callback = action === 'Create category' ? view.onCreate : view.onManage;
    expect(callback).toHaveBeenCalledTimes(1);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('ignores a route action from a previous household/session', async () => {
    const view = await openPicker([{ id: 'produce', label: 'Produce' }]);
    mockScope = 'new-household-session';
    await view.rerender(React.cloneElement(view.content as React.ReactElement));
    await fireEvent.press(view.getByRole('button', { name: 'Create category' }));
    expect(view.onCreate).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it.each(['  cost  ', 'Cup & Spoon + 🥬?', '', '   '])('hands the latest query %j to Create, even with partial results', async (query) => {
    const view = await openPicker([{ id: 'costco', label: 'Costco' }], { label: 'Store', searchable: true, createLabel: 'Create store' });
    await fireEvent.changeText(view.getByLabelText('Search Store'), 'old query');
    await fireEvent.changeText(view.getByLabelText('Search Store'), query);
    if (query.trim() === 'cost') expect(view.getByRole('button', { name: 'Costco' })).toBeTruthy();
    const create = view.getByRole('button', { name: 'Create store' });
    await fireEvent.press(create);
    await fireEvent.press(create);
    expect(view.onCreate).toHaveBeenCalledTimes(1);
    expect(view.onCreate).toHaveBeenCalledWith(query.trim());
    expect(view.onManage).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('does not turn Manage into a Create or carry its selector query', async () => {
    const view = await openPicker([], { searchable: true });
    await fireEvent.changeText(view.getByLabelText('Search Category'), 'Baking');
    await fireEvent.press(view.getByRole('button', { name: 'Manage categories' }));
    expect(view.onManage).toHaveBeenCalledTimes(1);
    expect(view.onManage).toHaveBeenCalledWith();
    expect(view.onCreate).not.toHaveBeenCalled();
  });

  it('keeps a long searchable list and query filtering inside the native route content', async () => {
    const view = await openPicker(Array.from({ length: 10 }, (_value, index) => ({ id: `category-${index}`, label: `Category ${index}` })));
    expect(view.sheetOptions).toEqual({ direct: true, detents: [0.58, 0.94] });
    expect(view.getByTestId('catalog-choice-keyboard-area')).toBeTruthy();
    expect(view.getByTestId('catalog-choice-sheet')).toBeTruthy();
    await fireEvent.changeText(view.getByLabelText('Search Category'), 'Category 9');
    expect(view.getByText('Category 9')).toBeTruthy();
    expect(view.queryByText('Category 1')).toBeNull();
    expect(view.getByTestId('catalog-choice-scroll').props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('keeps short lists compact and displays category emoji and separate Create/Manage actions', async () => {
    const view = await openPicker([{ id: 'produce', label: 'Produce', emoji: '🥬' }]);
    expect(view.sheetOptions).toEqual({ direct: true, detents: [0.38, 0.76] });
    expect(view.queryByLabelText('Search Category')).toBeNull();
    expect(view.getByText('🥬')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Create category' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Manage categories' })).toBeTruthy();
    await fireEvent.press(view.getByRole('button', { name: 'Produce' }));
    expect(view.onSelect).toHaveBeenCalledWith('produce');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('shows distinct Food and Household group labels in the same sheet', async () => {
    const view = await openPicker([
      { id: 'food', label: 'Pantry', group: 'Food' },
      { id: 'household', label: 'Pantry', group: 'Household' },
    ]);
    expect(view.getAllByText('Pantry')).toHaveLength(2);
    expect(view.getByText('Food')).toBeTruthy();
    expect(view.getByText('Household')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByText('Category').props.style)).toMatchObject({ fontSize: 20, lineHeight: 26 });
    expect(StyleSheet.flatten(view.getByRole('button', { name: 'Close Category choices' }).props.style)).toMatchObject({ minHeight: 44 });
    expect(StyleSheet.flatten(view.getAllByRole('button', { name: 'Pantry' })[0].props.style).borderBottomWidth).toBeUndefined();
  });

  it('uses platform-appropriate keyboard dismissal and theme action colors', async () => {
    mockMode = 'dark';
    const view = await openPicker(Array.from({ length: 8 }, (_value, index) => ({ id: `store-${index}`, label: `Store ${index}` })), {
      label: 'Preferred store (optional)', createLabel: 'Create store', manageLabel: 'Manage stores',
    });
    expect(view.getByTestId('catalog-choice-scroll').props.keyboardDismissMode).toBe(Platform.OS === 'ios' ? 'interactive' : 'on-drag');
    expect(StyleSheet.flatten(view.getByText('Done').props.style)).toMatchObject({ color: Colors.dark.link });
    expect(view.getByRole('button', { name: 'Create store' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Manage stores' })).toBeTruthy();
  });

  it('notifies the form to dismiss its prior focus and opens a root sheet route with no value in route params', async () => {
    const view = await openPicker([{ id: 'produce', label: 'Produce' }]);
    expect(view.onOpen).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/native-sheet/[sheetId]' }));
    expect(view.getByTestId('catalog-choice-sheet')).toBeTruthy();
  });

  it('keeps the Add unit action outside the scroll list and opens at the tall native detent', async () => {
    const field = await render(<ChoicePicker
      label="Unit" choices={[{ id: 'pound', label: 'Pound' }]} value="" selectedId=""
      searchable sheetRoute="/shopping/sheet/choice" sheetDetents={[0.58, 0.94]}
      sheetInitialDetentIndex={1} createLabel="Add unit" onSelect={jest.fn()} onCreate={jest.fn()}
    />);
    await fireEvent.press(field.getByTestId('choice-picker-field'));
    const [content, options] = mockPresent.mock.calls.at(-1)!;
    expect(options).toEqual({ direct: true, detents: [0.58, 0.94], initialDetent: 1 });
    const sheet = await render(content as React.ReactElement);
    expect(sheet.getByRole('button', { name: 'Add unit' })).toBeTruthy();
    expect(within(sheet.getByTestId('catalog-choice-scroll')).queryByRole('button', { name: 'Add unit' })).toBeNull();
    expect(sheet.getByTestId('catalog-choice-keyboard-area')).toBeTruthy();
  });
});
