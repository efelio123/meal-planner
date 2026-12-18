import type { Recipe, RecipeIngredientInput } from '@/lib/api';
import type { RecipeIngredientDraft } from './recipe-form-utils';
import { loadRecipeSections, sectionedIngredientInputs } from './recipe-sections';
import { transferIngredient, type IngredientTransfer } from './recipe-ingredient-transfer';

const sections = [{ key: 'chicken', name: 'Chicken' }, { key: 'sauce', name: 'Sauce' }, { key: 'empty', name: 'Empty' }];
const row = (key: string, sectionKey: string | null): RecipeIngredientDraft => ({ key, sectionKey, catalogItemId: 'butter', catalogItemName: 'Butter', amount: '2 2/3', unitCode: 'tbsp', unitLabel: 'Tablespoon', customUnitLabel: '', note: key, categoryEmoji: null });
const rows = [row('a', 'chicken'), row('b', 'sauce'), row('c', 'sauce'), row('other', null)];
const drop = (overrides: Partial<IngredientTransfer> = {}): IngredientTransfer => ({ key: 'a', sourceSectionKey: 'chicken', target: { sectionKey: 'sauce', beforeKey: 'c' }, frozen: true, overSource: false, ...overrides });

it('moves only one duplicate occurrence before the hovered row and preserves live field values', () => {
  const live = rows.map((item) => item.key === 'a' ? { ...item, note: 'latest draft note', customUnitLabel: 'heaped spoon' } : item);
  const next = transferIngredient(live, sections, drop());
  expect(next.filter((item) => item.sectionKey === 'sauce').map((item) => item.key)).toEqual(['b', 'a', 'c']);
  expect(next.find((item) => item.key === 'a')).toEqual({ ...live[0], sectionKey: 'sauce' });
  expect(next.find((item) => item.key === 'b')).toBe(live[1]);
  expect(live[0].sectionKey).toBe('chicken');
  expect(new Set(next.map((item) => item.key)).size).toBe(rows.length);
});

it('accepts empty sections, one-ingredient recipes and Other ingredients in either direction', () => {
  const single = [rows[0]];
  const empty = transferIngredient(single, sections, drop({ target: { sectionKey: 'empty', beforeKey: null } }));
  expect(empty).toEqual([{ ...single[0], sectionKey: 'empty' }]);
  const unassigned = transferIngredient(empty, sections, drop({ sourceSectionKey: 'empty', target: { sectionKey: null, beforeKey: null } }));
  expect(unassigned[0].sectionKey).toBeNull();
  expect(transferIngredient(unassigned, sections, drop({ sourceSectionKey: null, target: { sectionKey: 'chicken', beforeKey: null } }))).toEqual(single);
});

it('rejects deleted rows, stale source/target/anchor, duplicate keys and within-section transfers', () => {
  for (const state of [drop({ key: 'deleted' }), drop({ sourceSectionKey: 'sauce' }), drop({ target: { sectionKey: 'deleted', beforeKey: null } }), drop({ target: { sectionKey: 'sauce', beforeKey: 'other' } }), drop({ target: { sectionKey: 'chicken', beforeKey: null } }), drop({ target: null })]) {
    expect(transferIngredient(rows, sections, state)).toBe(rows);
  }
  const duplicateKeys = [...rows, rows[0]];
  expect(transferIngredient(duplicateKeys, sections, drop())).toBe(duplicateKeys);
});

it('round-trips transferred section assignment and order through existing save/load fields', () => {
  const next = transferIngredient(rows, sections, drop());
  const inputs = sectionedIngredientInputs(next, sections);
  const saved = {
    ingredient_sections: sections.map((section, position) => ({ id: section.key, name: section.name, position })),
    ingredients: inputs.map((item: RecipeIngredientInput, position) => ({ ...item, id: String(position), catalog_item_name: 'Butter', unit_label: 'Tablespoon', position })),
  } as Recipe;
  const reloaded = loadRecipeSections(saved);
  expect(sectionedIngredientInputs(reloaded.ingredients, reloaded.sections)).toEqual(inputs);
  expect(inputs.filter((item) => item.section_position === 1).map((item) => item.note)).toEqual(['b', 'a', 'c']);
});
