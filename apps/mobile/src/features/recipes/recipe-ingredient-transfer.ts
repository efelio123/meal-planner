import type { RecipeIngredientDraft } from './recipe-form-utils';
import { orderedSectionIngredients, type RecipeSectionDraft } from './recipe-sections';

export type IngredientDropTarget = { sectionKey: string | null; beforeKey: string | null };
export type IngredientTransfer = { key: string; sourceSectionKey: string | null; target: IngredientDropTarget | null; frozen: boolean; overSource: boolean };

/** Validate against live occurrences, never replace their values from a drag snapshot. */
export function transferIngredient(items: RecipeIngredientDraft[], sections: RecipeSectionDraft[], transfer: IngredientTransfer) {
  const { key, sourceSectionKey, target } = transfer;
  if (!target || target.sectionKey === sourceSectionKey || new Set(items.map((item) => item.key)).size !== items.length) return items;
  const row = items.find((item) => item.key === key);
  if (!row || (row.sectionKey ?? null) !== sourceSectionKey) return items;
  if (target.sectionKey !== null && !sections.some((section) => section.key === target.sectionKey)) return items;
  const rest = items.filter((item) => item.key !== key);
  const destination = rest.filter((item) => (item.sectionKey ?? null) === target.sectionKey);
  const index = target.beforeKey === null ? destination.length : destination.findIndex((item) => item.key === target.beforeKey);
  if (index < 0) return items;
  destination.splice(index, 0, { ...row, sectionKey: target.sectionKey });
  return orderedSectionIngredients([...rest.filter((item) => (item.sectionKey ?? null) !== target.sectionKey), ...destination], sections);
}
