// Independent fictional sandbox. Never import the mobile API/auth/storage modules here.
export const STORAGE_KEY = 'meal-planner-public-demo:v1';
export const UNITS = {
  pound: { label: 'pound', plural: 'pounds', kind: 'weight', factor: 453.59237 },
  ounce: { label: 'ounce', plural: 'ounces', kind: 'weight', factor: 28.349523125 },
  gram: { label: 'gram', plural: 'grams', kind: 'weight', factor: 1 },
  kilogram: { label: 'kilogram', plural: 'kilograms', kind: 'weight', factor: 1000 },
  cup: { label: 'cup', plural: 'cups', kind: 'volume', factor: 48 },
  tablespoon: { label: 'tablespoon', plural: 'tablespoons', kind: 'volume', factor: 3 },
  teaspoon: { label: 'teaspoon', plural: 'teaspoons', kind: 'volume', factor: 1 },
  each: { label: 'item', plural: 'items', kind: 'count', factor: 1 },
  bag: { label: 'bag', plural: 'bags', kind: 'bag', factor: 1 },
  can: { label: 'can', plural: 'cans', kind: 'can', factor: 1 },
};
export const STORES = ['Costco', 'Market', 'No store'];
export const SLOTS = ['Breakfast', 'Lunch', 'Dinner'];
export function canonical(value) { return String(value).normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US'); }
export function text(value, label, max = 120) {
  const result = String(value ?? '').trim();
  if (!result || result.length > max || /[\u0000-\u001f\u007f]/u.test(result)) throw new Error(`${label} must be 1–${max} characters.`);
  return result;
}
export function parseAmount(value, optional = false) {
  const raw = String(value ?? '').trim();
  if (!raw && optional) return null;
  let number;
  if (/^\d+(?:\.\d+)?$/u.test(raw)) number = Number(raw);
  else {
    const mixed = raw.match(/^(\d+)\s+(\d+)\/(\d+)$/u);
    const fraction = raw.match(/^(\d+)\/(\d+)$/u);
    if (!mixed && !fraction) throw new Error('Enter a positive number or fraction, such as 2 2/3.');
    const whole = mixed ? Number(mixed[1]) : 0;
    const numerator = Number(mixed ? mixed[2] : fraction[1]);
    const denominator = Number(mixed ? mixed[3] : fraction[2]);
    if (!(numerator > 0 && denominator > 0)) throw new Error('Enter an amount greater than zero.');
    number = whole + numerator / denominator;
  }
  if (!Number.isFinite(number) || number <= 0 || number >= 1e12) throw new Error('Enter an amount greater than zero and less than 1 trillion.');
  return number;
}
export function amountText(value) { return value == null ? '' : Number(value.toPrecision(12)).toString(); }
export function quantity(value, unit) {
  if (value == null) return 'Amount not specified';
  const u = UNITS[unit];
  const display = value >= .01 ? Number(value.toFixed(2)).toString() : amountText(value);
  return `${display}${u ? ` ${Number(display) === 1 ? u.label : u.plural}` : ''}`;
}
export function convert(value, from, to) {
  if (!UNITS[from] || !UNITS[to] || UNITS[from].kind !== UNITS[to].kind) throw new Error('These units cannot be combined. Choose a replacement unit explicitly.');
  return Number((value * UNITS[from].factor / UNITS[to].factor).toPrecision(12));
}
export function seed() {
  return {
    version: 1, nextId: 20,
    catalog: [
      { id: 'chicken', name: 'Chicken', category: 'Meat & seafood', unit: 'pound', store: 'Costco' },
      { id: 'rice', name: 'Rice', category: 'Pantry', unit: 'bag', store: 'Market' },
      { id: 'lemons', name: 'Lemons', category: 'Produce', unit: 'each', store: 'Market' },
      { id: 'tomatoes', name: 'Tomatoes', category: 'Produce', unit: 'can', store: 'Market' },
      { id: 'pasta', name: 'Pasta', category: 'Pantry', unit: 'pound', store: 'Market' },
    ],
    recipes: [
      { id: 'lemon-chicken', name: 'Lemon chicken', servings: 4, ingredients: [{ itemId: 'chicken', amount: 2, unit: 'pound' }, { itemId: 'lemons', amount: 2, unit: 'each' }], instructions: 'Season the chicken with lemon and your favorite seasonings. Cook using your usual method, then serve with vegetables.' },
      { id: 'rice-bowls', name: 'Chicken rice bowls', servings: 4, ingredients: [{ itemId: 'chicken', amount: 1, unit: 'pound' }, { itemId: 'rice', amount: 1, unit: 'bag' }], instructions: 'Prepare the rice and chicken using your usual method. Divide into bowls and add the toppings you like.' },
      { id: 'tomato-pasta', name: 'Tomato pasta', servings: 2, ingredients: [{ itemId: 'tomatoes', amount: 1, unit: 'can' }, { itemId: 'pasta', amount: 0.5, unit: 'pound' }], instructions: 'Make a tomato sauce, prepare the pasta, and toss together before serving.' },
    ],
    meals: [{ id: 'm1', week: 0, day: 0, slot: 'Dinner', recipeId: 'lemon-chicken' }, { id: 'm2', week: 0, day: 2, slot: 'Dinner', recipeId: 'rice-bowls' }, { id: 'm3', week: 0, day: 4, slot: 'Dinner', recipeId: 'tomato-pasta' }],
    shopping: [],
  };
}
function unitCheck(unit) { if (!Object.hasOwn(UNITS, unit)) throw new Error('Choose a listed unit.'); return unit; }
function storeCheck(store) { if (!STORES.includes(store)) throw new Error('Choose a listed store.'); return store; }
function findItem(state, id) { const item = state.catalog.find(i => i.id === id); if (!item) throw new Error('Choose a Catalog item.'); return item; }
function id(state, prefix) {
  let result;
  const used = new Set([...state.catalog, ...state.recipes, ...state.meals, ...state.shopping].map(i => i.id));
  do { result = `${prefix}-${state.nextId++}`; } while (used.has(result));
  return result;
}
export function addCatalog(state, draft, editId = null) {
  if (!editId && state.catalog.length >= 500) throw new Error('This sample supports up to 500 Catalog items. Reset it to start over.');
  const name = text(draft.name, 'Item name');
  if (state.catalog.some(i => i.id !== editId && canonical(i.name) === canonical(name))) throw new Error('That item is already in the Catalog. Select the existing item.');
  const value = { name, category: text(draft.category || 'Other', 'Category'), unit: unitCheck(draft.unit), store: storeCheck(draft.store) };
  if (editId) Object.assign(findItem(state, editId), value);
  else state.catalog.push({ id: id(state, 'item'), ...value });
  return editId || state.catalog.at(-1).id;
}
export function saveRecipe(state, draft, editId = null) {
  if (!editId && state.recipes.length >= 500) throw new Error('This sample supports up to 500 recipes.');
  const name = text(draft.name, 'Recipe name');
  const servings = draft.servings === '' || draft.servings == null ? 1 : Number(draft.servings);
  if (!Number.isInteger(servings) || servings < 1 || servings > 10000) throw new Error('Servings must be a positive whole number up to 10,000.');
  if (!Array.isArray(draft.ingredients) || !draft.ingredients.length || draft.ingredients.length > 100) throw new Error('Add 1–100 Catalog ingredients.');
  const ingredients = draft.ingredients.map(i => ({ itemId: findItem(state, i.itemId).id, amount: parseAmount(i.amount, true), unit: unitCheck(i.unit) }));
  const instructions = String(draft.instructions || '').trim();
  if (instructions.length > 10000) throw new Error('Keep instructions under 10,000 characters.');
  const value = { name, servings, ingredients, instructions };
  const existing = editId && state.recipes.find(r => r.id === editId);
  if (editId && !existing) throw new Error('That recipe is no longer available.');
  if (existing) Object.assign(existing, value);
  else state.recipes.push({ id: id(state, 'recipe'), ...value });
  return editId || state.recipes.at(-1).id;
}
export function assignMeal(state, draft) {
  if (!state.recipes.some(r => r.id === draft.recipeId)) throw new Error('Choose a recipe.');
  if (!Number.isInteger(draft.day) || draft.day < 0 || draft.day > 6 || !Number.isInteger(draft.week) || Math.abs(draft.week) > 520 || !SLOTS.includes(draft.slot)) throw new Error('Choose a day and meal.');
  const meal = state.meals.find(m => m.week === draft.week && m.day === draft.day && m.slot === draft.slot);
  if (meal) meal.recipeId = draft.recipeId;
  else { if (state.meals.length >= 500) throw new Error('This sample supports up to 500 meals.'); state.meals.push({ id: id(state, 'meal'), ...draft }); }
}
export function reviewNeeds(state, week = 0) {
  const needs = new Map();
  for (const meal of state.meals.filter(m => m.week === week)) {
    const recipe = state.recipes.find(r => r.id === meal.recipeId);
    for (const ingredient of recipe.ingredients) {
      const item = findItem(state, ingredient.itemId);
      const unit = UNITS[item.unit].kind === UNITS[ingredient.unit].kind ? item.unit : ingredient.unit;
      const key = `${item.id}:${UNITS[unit].kind}`;
      if (!needs.has(key)) needs.set(key, { key, itemId: item.id, unit, amount: 0, unknown: false, sources: [] });
      const need = needs.get(key);
      if (ingredient.amount == null) need.unknown = true;
      else need.amount += convert(ingredient.amount, ingredient.unit, need.unit);
      need.sources.push({ mealId: meal.id, recipeId: recipe.id, name: recipe.name, day: meal.day });
    }
  }
  return [...needs.values()].map(n => ({ ...n, amount: n.unknown ? null : Number(n.amount.toPrecision(12)) }));
}
export function addShopping(state, itemId, draft = {}, mode = 'reject') {
  const item = findItem(state, itemId);
  const unit = unitCheck(draft.unit || item.unit);
  const store = storeCheck(draft.store || item.store);
  const amount = Object.hasOwn(draft, 'amount') ? parseAmount(draft.amount, true) : 1;
  const existing = state.shopping.find(s => s.itemId === itemId);
  if (existing) {
    if (mode === 'reject') return false;
    if (mode === 'replace') Object.assign(existing, { amount, unit, store, purchased: false });
    else if (mode === 'combine') {
      if (existing.amount == null || amount == null) throw new Error('An unspecified amount needs an explicit replacement, not addition.');
      const total = existing.amount + convert(amount, unit, existing.unit);
      parseAmount(amountText(total));
      existing.amount = total; existing.purchased = false;
    } else throw new Error('Choose how to update the existing item.');
  } else { if (state.shopping.length >= 500) throw new Error('This sample supports up to 500 Shopping entries.'); state.shopping.push({ id: id(state, 'shopping'), itemId, amount, unit, store, purchased: false }); }
  return true;
}
export function updateShopping(state, shoppingId, draft) {
  const existing = state.shopping.find(s => s.id === shoppingId);
  if (!existing) throw new Error('This item has already been removed.');
  const next = { amount: parseAmount(draft.amount, true), unit: unitCheck(draft.unit), store: storeCheck(draft.store) };
  Object.assign(existing, next);
}
export function addNeeds(state, selections, mode = 'reject') {
  // Validate on a clone: incompatible units must not leave a half-added list.
  const next = structuredClone(state);
  const items = new Set();
  for (const selected of selections) {
    if (items.has(selected.itemId)) throw new Error('The same item has incompatible requirements. Choose one unit/amount before adding.');
    items.add(selected.itemId);
    if (!addShopping(next, selected.itemId, selected, mode)) throw new Error('Some items are already on Shopping. Choose Add anyway to combine compatible amounts.');
  }
  state.shopping = next.shopping; state.nextId = next.nextId;
}
export function validState(value) {
  // Storage is visitor-controlled. Reject malformed, stale, oversized, or unsafe graphs.
  try {
    if (!value || value.version !== 1 || !Number.isSafeInteger(value.nextId) || value.nextId < 20 || value.nextId > 1e8) return false;
    for (const key of ['catalog', 'recipes', 'meals', 'shopping']) if (!Array.isArray(value[key]) || value[key].length > 500) return false;
    const ids = new Set();
    for (const collection of [value.catalog, value.recipes, value.meals, value.shopping]) for (const entry of collection) {
      if (!entry || typeof entry.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/u.test(entry.id) || ids.has(entry.id)) return false;
      ids.add(entry.id);
    }
    if (value.catalog.length < 1 || new Set(value.catalog.map(i => canonical(i.name))).size !== value.catalog.length) return false;
    for (const i of value.catalog) { if (typeof i.name !== 'string' || typeof i.category !== 'string') return false; text(i.name, 'Item'); text(i.category, 'Category'); unitCheck(i.unit); storeCheck(i.store); }
    for (const r of value.recipes) {
      if (typeof r.name !== 'string') return false;
      text(r.name, 'Recipe');
      if (!Number.isInteger(r.servings) || r.servings < 1 || r.servings > 10000 || typeof r.instructions !== 'string' || r.instructions.length > 10000 || !Array.isArray(r.ingredients) || !r.ingredients.length || r.ingredients.length > 100) return false;
      for (const i of r.ingredients) { findItem(value, i.itemId); unitCheck(i.unit); if (i.amount !== null && !(typeof i.amount === 'number' && Number.isFinite(i.amount) && i.amount > 0 && i.amount < 1e12)) return false; }
    }
    const slots = new Set();
    for (const m of value.meals) { const key = `${m.week}:${m.day}:${m.slot}`; if (slots.has(key) || !Number.isInteger(m.week) || Math.abs(m.week) > 520 || !Number.isInteger(m.day) || m.day < 0 || m.day > 6 || !SLOTS.includes(m.slot) || !value.recipes.some(r => r.id === m.recipeId)) return false; slots.add(key); }
    if (new Set(value.shopping.map(s => s.itemId)).size !== value.shopping.length) return false;
    for (const s of value.shopping) { findItem(value, s.itemId); unitCheck(s.unit); storeCheck(s.store); if (typeof s.purchased !== 'boolean' || (s.amount !== null && !(typeof s.amount === 'number' && Number.isFinite(s.amount) && s.amount > 0 && s.amount < 1e12))) return false; }
    return true;
  } catch { return false; }
}
export function load(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { state: seed(), notice: '' };
    if (raw.length > 1_000_000) throw new Error();
    const parsed = JSON.parse(raw);
    if (!validState(parsed)) throw new Error();
    return { state: parsed, notice: '' };
  } catch { return { state: seed(), notice: 'Saved demo data was unavailable or incompatible. A fresh sample is open; changes may not persist.' }; }
}
export function persist(storage, state) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); return ''; }
  catch { return 'Browser storage is unavailable or full. You can keep trying the demo, but changes will not survive a reload.'; }
}
