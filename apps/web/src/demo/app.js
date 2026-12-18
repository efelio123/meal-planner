import { seed, load, persist, UNITS, STORES, SLOTS, quantity, amountText, addCatalog, saveRecipe, assignMeal, reviewNeeds, addShopping, addNeeds, updateShopping } from './model.js';
import { icon } from '../site/icons.js';

const root = document.querySelector('#demo-app');
const dialog = document.querySelector('#demo-dialog');
const notice = document.querySelector('#storage-notice');
const announcement = document.querySelector('#demo-announcement');
let storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } }; }
let loaded = load(storage);
let state = loaded.state;
notice.textContent = loaded.notice;
const ui = { tab: 'Plan', week: 0, day: 0, screen: '', detail: '', search: '', store: 'All stores', sort: 'recent', dialog: '', review: {}, draftRecipe: null, returnTo: null };
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const e = value => String(value ?? '').replace(/[&<>"']/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const item = id => state.catalog.find(i => i.id === id);
const recipe = id => state.recipes.find(r => r.id === id);
const initials = name => name.split(/\s+/u).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const button = (text, action, cls = '', attrs = '') => `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${text}</button>`;
const selectOptions = (values, selected) => values.map(([value, label]) => `<option value="${e(value)}" ${value === selected ? 'selected' : ''}>${e(label)}</option>`).join('');
const unitOptions = selected => selectOptions(Object.entries(UNITS).map(([value, u]) => [value, u.label]), selected);
const storeOptions = selected => selectOptions(STORES.map(s => [s, s]), selected);
function save(message = '') { notice.textContent = persist(storage, state); if (message) announcement.textContent = message; }
function date(day = ui.day) { return new Date(2026, 9, 12 + ui.week * 7 + day, 12); }
function dayLabel(day = ui.day) { return date(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); }
function weekLabel() { return `${date(0).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}–${date(6).toLocaleDateString('en-US', { day: 'numeric', ...(date(0).getMonth() !== date(6).getMonth() ? { month: 'short' } : {}) })}`; }
function appHead(title, action = '', label = '') { return `<div class="mp-app-head"><h2 tabindex="-1">${e(title)}</h2>${action ? button(icon('plus'), action, 'mp-round-add', `aria-label="${e(label)}"`) : ''}</div>`; }
function row(name, meta, action, id, tile = true) { return button(`${tile ? `<span class="mp-tile">${e(initials(name))}</span>` : ''}<span><strong>${e(name)}</strong><small>${e(meta)}</small></span>${icon('chevron-right')}`, action, 'mp-app-row', `data-id="${e(id)}"`); }
function tabbar() { return `<nav class="mp-tabbar" aria-label="Sample app tabs">${[['Plan', 'calendar-days'], ['Recipes', 'book-open'], ['Shopping', 'shopping-cart'], ['Catalog', 'layout-grid'], ['Profile', 'circle-user-round']].map(([name, glyph]) => button(`${icon(glyph)}<span>${name}</span>`, 'tab', ui.tab === name ? 'selected' : '', `data-tab="${name}" ${ui.tab === name ? 'aria-current="page"' : ''}`)).join('')}</nav>`; }
function plan() {
  if (ui.screen === 'review') return review();
  const meals = state.meals.filter(m => m.week === ui.week && m.day === ui.day);
  return appHead('Plan') + `<div class="mp-app-weeklabel"><span><small>SAMPLE WEEK</small><strong>${e(weekLabel())}</strong></span><span class="week-arrows">${button(icon('chevron-left'), 'previous-week', '', 'aria-label="Previous week"')}${button(icon('chevron-right'), 'next-week', '', 'aria-label="Next week"')}</span></div><div class="mp-week" aria-label="Choose a day">${days.map((d, i) => button(`${d.slice(0, 3)}<b>${date(i).getDate()}</b>`, 'day', ui.day === i ? 'selected' : '', `data-day="${i}" aria-label="${e(dayLabel(i))}" aria-pressed="${ui.day === i}"`)).join('')}</div>` + button(`<span class="mp-tile">${icon('shopping-cart')}</span><span><strong>Review shopping needs</strong><small>Choose ingredients to add to Shopping</small></span>${icon('chevron-right')}`, 'review', 'mp-app-card') + `<div class="mp-app-day"><strong>${e(dayLabel())}</strong><small class="mp-app-small">${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}</small></div>` + SLOTS.map(slot => {
    const meal = meals.find(m => m.slot === slot);
    return `<div class="mp-app-meal-label">${slot}</div>${meal ? `<div class="mp-meal-box">${row(recipe(meal.recipeId).name, `${recipe(meal.recipeId).servings} servings`, 'edit-meal', meal.id)}</div>` : button(`${icon('plus')}Add ${slot.toLowerCase()}`, 'choose-meal', 'mp-add-meal', `data-slot="${slot}"`)}`;
  }).join('');
}
function recipes() {
  const r = recipe(ui.detail);
  if (ui.screen === 'recipe' && r) return button(`${icon('chevron-left')}Recipes`, 'back', 'mp-app-back') + `<h2>${e(r.name)}</h2><p class="mp-app-sub">${r.servings} servings</p><div class="mp-app-section">Ingredients</div><ul class="mp-listplain">${r.ingredients.map(i => `<li>${e(item(i.itemId).name)} · ${e(quantity(i.amount, i.unit))}</li>`).join('')}</ul><div class="mp-app-section">Instructions</div><p class="recipe-directions">${e(r.instructions || 'No instructions added yet.')}</p>` + button('Add to the plan', 'recipe-plan', 'mp-app-primary') + button('Edit recipe', 'recipe-edit', 'mp-text-link');
  return appHead('Recipes', 'recipe-new', 'Create a recipe') + `<p class="mp-app-sub">Your sample household’s recipe collection</p><label class="screen-reader" for="recipe-search">Search recipes</label><input id="recipe-search" class="mp-app-input" data-search placeholder="Search recipes" value="${e(ui.search)}">` + state.recipes.filter(r => r.name.toLowerCase().includes(ui.search.toLowerCase())).map(r => row(r.name, `${r.servings} servings`, 'recipe', r.id)).join('') + (!state.recipes.some(r => r.name.toLowerCase().includes(ui.search.toLowerCase())) ? '<p class="mp-empty">No matching recipes. Use + to create one.</p>' : '');
}
function catalog() { return appHead('Catalog', 'catalog-new', 'Create a Catalog item') + '<p class="mp-app-sub">Canonical items for your sample household</p><label class="screen-reader" for="catalog-search">Search Catalog</label><input id="catalog-search" class="mp-app-input" data-search placeholder="Search Catalog" value="' + e(ui.search) + '">' + state.catalog.filter(i => i.name.toLowerCase().includes(ui.search.toLowerCase())).map(i => row(i.name, `${i.category} · ${UNITS[i.unit].label}`, 'catalog-edit', i.id)).join(''); }
function shopping() {
  const sorted = [...state.shopping].filter(s => ui.store === 'All stores' || s.store === ui.store).sort((a, b) => ui.sort === 'name' ? item(a.itemId).name.localeCompare(item(b.itemId).name) : ui.sort === 'store' ? a.store.localeCompare(b.store) : state.shopping.indexOf(b) - state.shopping.indexOf(a));
  return appHead('Shopping', 'shopping-picker', 'Add item to Shopping') + '<p class="mp-app-sub">Sample household · shared list</p>' + `<div class="shopping-filters"><label>Store<select class="mp-filter" data-store>${selectOptions(['All stores', ...STORES].map(s => [s, s]), ui.store)}</select></label><label>Sort<select class="mp-filter" data-sort>${selectOptions([['recent', 'Recently added'], ['name', 'Name'], ['store', 'Store']], ui.sort)}</select></label></div>` + [false, true].map(purchased => {
    const entries = sorted.filter(s => s.purchased === purchased);
    return `<div class="mp-app-section">${purchased ? 'Purchased' : 'To buy'}<small>${entries.length}</small></div>` + (entries.length ? entries.map(s => `<div class="mp-app-row"><label class="mp-shopping-label"><input type="checkbox" data-check="${s.id}" aria-label="Mark ${e(item(s.itemId).name)} purchased" ${purchased ? 'checked' : ''}><span><strong class="${purchased ? 'purchased' : ''}">${e(item(s.itemId).name)}</strong><small>${e(quantity(s.amount, s.unit))} · ${e(s.store)}</small></span></label>${button(icon('chevron-right'), 'shopping-edit', '', `data-id="${s.id}" aria-label="Edit ${e(item(s.itemId).name)}"`)}</div>`).join('') : `<p class="mp-empty">${purchased ? 'Purchased items will appear here.' : 'Nothing to buy here yet. Add items or review your meal plan.'}</p>`);
  }).join('') + (state.shopping.length ? button('Clear list', 'clear', 'mp-text-link destructive') : '');
}
function review() {
  const needs = reviewNeeds(state, ui.week);
  return button(`${icon('chevron-left')}Plan`, 'back', 'mp-app-back') + '<h2>Shopping needs</h2><p class="mp-app-sub">Review what to buy for this sample week.</p>' + (needs.length ? needs.map(n => {
    const draft = ui.review[n.key] ||= { selected: !state.shopping.some(s => s.itemId === n.itemId), amount: amountText(n.amount) };
    const already = state.shopping.some(s => s.itemId === n.itemId);
    return `<section class="review-item"><label class="mp-shopping-label"><input type="checkbox" data-need="${e(n.key)}" ${draft.selected ? 'checked' : ''}><span><strong>${e(item(n.itemId).name)}</strong><small>${e(quantity(n.amount, n.unit))} needed${already ? ' · Already on Shopping' : ''}</small></span></label><details class="review-sources"><summary>Used in ${n.sources.length} ${n.sources.length === 1 ? 'meal' : 'meals'}</summary>${n.sources.map(s => `<p>${e(s.name)} · ${days[s.day].slice(0, 3)}</p>`).join('')}</details><label class="review-amount">Amount to buy (${e(UNITS[n.unit].plural)})<input class="mp-app-input" data-need-amount="${e(n.key)}" value="${e(draft.amount)}" placeholder="Optional amount, e.g. 2 2/3" inputmode="text"></label></section>`;
  }).join('') + button('Add selected to Shopping', 'needs-add', 'mp-app-primary') : '<p class="mp-empty">No ingredients to review. Add a meal to this week first.</p>');
}
function render() {
  const content = { Plan: plan, Recipes: recipes, Shopping: shopping, Catalog: catalog, Profile: () => appHead('Profile') + '<div class="mp-profile-tile"><strong>Sample household</strong><p>This is a browser-local demo. You do not need an account.</p></div><p class="mp-app-small">Household invitations, account management, and live sharing are not simulated here. Real household data remains separate.</p>' }[ui.tab]();
  root.innerHTML = `<div class="mp-app-body">${content}</div>${tabbar()}`;
}
function dialogHeader(title) { return `<div class="mp-sheet-grab" aria-hidden="true"></div><div class="mp-sheet-head"><h2 id="dialog-title">${e(title)}</h2>${button(ui.returnTo ? `${icon('chevron-left')}Back` : 'Cancel', 'dismiss')}</div><p class="form-error" role="alert"></p>`; }
function show(title, content) {
  dialog.classList.toggle('picker-dialog', ui.dialog === 'picker');
  dialog.innerHTML = dialogHeader(title) + content;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('input,select,textarea,button')?.focus();
}
function close() { dialog.close(); ui.dialog = ''; ui.returnTo = null; root.querySelector('h2')?.focus(); }
function error(message) { const target = dialog.open ? dialog.querySelector('.form-error') : announcement; target.textContent = message; if (!dialog.open) { announcement.className = 'demo-error'; } }
function picker() {
  ui.dialog = 'picker';
  show('Add item', `<label class="screen-reader" for="picker-search">Search Catalog</label><input id="picker-search" class="mp-app-input" placeholder="Search household items" data-picker-search><div id="picker-results">${pickerRows('')}</div><div class="picker-footer">${button(`${icon('plus')}Create item in Catalog`, 'catalog-from-shopping', 'mp-text-link')}</div><p id="picker-message" role="status" class="mp-app-small"></p>`);
}
function pickerRows(query) { return state.catalog.filter(i => i.name.toLowerCase().includes(query.toLowerCase())).map(i => button(`<span class="mp-tile">${e(initials(i.name))}</span><span><strong>${e(i.name)}</strong><small>${e(i.category)}</small></span>${state.shopping.some(s => s.itemId === i.id) ? '<small>On list</small>' : icon('plus')}`, 'quick-add', 'mp-app-row', `data-id="${i.id}" ${state.shopping.some(s => s.itemId === i.id) ? 'disabled' : ''}`)).join('') || '<p class="mp-empty">No matches. Create a Catalog item below.</p>'; }
function catalogForm(id = null) {
  ui.dialog = 'catalog'; ui.editId = id;
  const i = id ? item(id) : { name: '', category: '', unit: 'each', store: 'No store' };
  show(id ? 'Edit Catalog item' : 'Create Catalog item', `<form data-form="catalog"><label>Item name<input class="mp-app-input" name="name" required maxlength="120" value="${e(i.name)}"></label><label>Category<input class="mp-app-input" name="category" maxlength="120" value="${e(i.category)}" placeholder="For example, Produce"></label><label>Typical shopping unit<select name="unit" class="mp-app-input">${unitOptions(i.unit)}</select></label><label>Preferred store<select name="store" class="mp-app-input">${storeOptions(i.store)}</select></label><p class="mp-app-small">These are defaults for future additions. Existing Shopping entries keep their own unit and store.</p><button class="mp-app-primary">${id ? 'Save Catalog item' : ui.returnTo === 'picker' ? 'Create & add to Shopping' : 'Create item'}</button></form>`);
}
function recipeDraftFromForm() {
  const f = new FormData(dialog.querySelector('form'));
  return { ...ui.draftRecipe, name: f.get('name'), servings: f.get('servings'), instructions: f.get('instructions'), ingredients: ui.draftRecipe.ingredients.map((_, i) => ({ itemId: f.get(`item-${i}`), amount: f.get(`amount-${i}`), unit: f.get(`unit-${i}`) })) };
}
function recipeForm(id = null, resume = false) {
  ui.dialog = 'recipe'; ui.recipeEditId = id;
  if (!resume) ui.draftRecipe = id ? structuredClone(recipe(id)) : { name: '', servings: 4, instructions: '', ingredients: [{ itemId: state.catalog[0].id, amount: '', unit: state.catalog[0].unit }] };
  const draft = ui.draftRecipe;
  show(id ? 'Edit recipe' : 'New recipe', `<form data-form="recipe"><label>Recipe name<input name="name" required maxlength="120" class="mp-app-input" value="${e(draft.name)}"></label><label>Servings<input name="servings" type="number" min="1" max="10000" required class="mp-app-input" value="${e(draft.servings)}"></label><h3>Ingredients</h3>${draft.ingredients.map((i, index) => `<fieldset><legend>Ingredient ${index + 1}</legend><label>Catalog item<select name="item-${index}" class="mp-app-input" data-ingredient-item="${index}">${selectOptions(state.catalog.map(c => [c.id, c.name]), i.itemId)}</select></label><label>Amount<input name="amount-${index}" class="mp-app-input" placeholder="Optional, e.g. 2 2/3" value="${e(i.amount)}"></label><label>Unit<select name="unit-${index}" class="mp-app-input">${unitOptions(i.unit)}</select></label>${button('Remove ingredient', 'ingredient-remove', 'mp-text-link', `data-index="${index}"`)}</fieldset>`).join('')}${button(`${icon('plus')}Add ingredient`, 'ingredient-add', 'mp-text-link')}${button('Create a Catalog ingredient', 'catalog-from-recipe', 'mp-text-link')}<label>Instructions<textarea name="instructions" rows="5" maxlength="10000" class="mp-app-input">${e(draft.instructions)}</textarea></label><button class="mp-app-primary">Save recipe</button></form>`);
}
function chooseMeal(slot = 'Dinner', mealId = null, recipeId = null) {
  ui.dialog = 'meal'; ui.mealId = mealId;
  const m = mealId && state.meals.find(m => m.id === mealId);
  show(m ? 'Edit planned meal' : 'Add meal', `<form data-form="meal"><label>Day<select name="day" class="mp-app-input">${selectOptions(days.map((d, i) => [String(i), d]), String(m?.day ?? ui.day))}</select></label><label>Meal<select name="slot" class="mp-app-input">${selectOptions(SLOTS.map(s => [s, s]), m?.slot || slot)}</select></label><label>Recipe<select name="recipeId" class="mp-app-input">${selectOptions(state.recipes.map(r => [r.id, r.name]), m?.recipeId || recipeId || state.recipes[0]?.id)}</select></label><button class="mp-app-primary" ${state.recipes.length ? '' : 'disabled'}>Save meal</button></form>${m ? button('Remove from plan', 'meal-remove', 'mp-text-link destructive') : ''}`);
}
function shoppingEdit(id, resume = false) {
  ui.dialog = 'shopping'; ui.shoppingId = id;
  const stored = state.shopping.find(s => s.id === id);
  if (!resume) ui.shoppingDraft = { amount: amountText(stored.amount), unit: stored.unit, store: stored.store };
  const s = { ...stored, ...ui.shoppingDraft };
  const sources = state.recipes.filter(r => r.ingredients.some(i => i.itemId === s.itemId));
  show('Edit shopping item', `<h3>${e(item(s.itemId).name)}</h3><form data-form="shopping"><label>Amount<input class="mp-app-input" name="amount" value="${e(s.amount)}" placeholder="Optional, e.g. 2 2/3"></label><label>Unit<select name="unit" class="mp-app-input">${unitOptions(s.unit)}</select></label><label>Store<select name="store" class="mp-app-input">${storeOptions(s.store)}</select></label><details><summary>Used in recipes</summary><p>${e(sources.map(r => r.name).join(', ') || 'Not used in a recipe yet.')}</p></details><button class="mp-app-primary">Save changes</button></form>${button('Edit Catalog item', 'catalog-from-edit', 'mp-text-link')}${button('Remove from Shopping', 'shopping-remove', 'mp-text-link destructive')}`);
}
function confirmation(kind, title, message, actionLabel) { ui.dialog = kind; show(title, `<p>${e(message)}</p>${button(actionLabel, 'confirm', 'mp-app-primary')}`); }
function selectedNeeds() { return reviewNeeds(state, ui.week).filter(n => ui.review[n.key]?.selected).map(n => ({ itemId: n.itemId, unit: n.unit, amount: ui.review[n.key].amount })); }
function finishNeeds(mode) { addNeeds(state, ui.pendingNeeds, mode); close(); ui.tab = 'Shopping'; ui.screen = ''; ui.review = {}; ui.store = 'All stores'; save('Selected ingredients added to Shopping.'); render(); }
function action(action, b) {
  if (action === 'tab') { ui.tab = b.dataset.tab; ui.screen = ''; ui.detail = ''; ui.search = ''; render(); return; }
  if (action === 'day') { ui.day = Number(b.dataset.day); render(); return; }
  if (action === 'previous-week' || action === 'next-week') { ui.week = Math.max(-520, Math.min(520, ui.week + (action === 'previous-week' ? -1 : 1))); ui.review = {}; render(); return; }
  if (action === 'back') { ui.screen = ''; render(); return; }
  if (action === 'review') { ui.screen = 'review'; render(); return; }
  if (action === 'choose-meal') return chooseMeal(b.dataset.slot);
  if (action === 'edit-meal') return chooseMeal('Dinner', b.dataset.id);
  if (action === 'meal-remove') return confirmation('remove-meal', 'Remove this meal from the plan?', 'This removes only this planned meal, not the saved recipe.', 'Remove from plan');
  if (action === 'recipe') { ui.screen = 'recipe'; ui.detail = b.dataset.id; render(); return; }
  if (action === 'recipe-new') return recipeForm();
  if (action === 'recipe-edit') return recipeForm(ui.detail);
  if (action === 'recipe-plan') return chooseMeal('Dinner', null, ui.detail);
  if (action === 'ingredient-add' || action === 'ingredient-remove') {
    ui.draftRecipe = recipeDraftFromForm();
    if (action === 'ingredient-add') ui.draftRecipe.ingredients.push({ itemId: state.catalog[0].id, amount: '', unit: state.catalog[0].unit });
    else ui.draftRecipe.ingredients.splice(Number(b.dataset.index), 1);
    return recipeForm(ui.recipeEditId, true);
  }
  if (action === 'catalog-new') { ui.returnTo = null; return catalogForm(); }
  if (action === 'catalog-edit') { ui.returnTo = null; return catalogForm(b.dataset.id); }
  if (action === 'catalog-from-recipe') { ui.draftRecipe = recipeDraftFromForm(); ui.returnTo = 'recipe'; return catalogForm(); }
  if (action === 'catalog-from-shopping') { ui.returnTo = 'picker'; return catalogForm(); }
  if (action === 'catalog-from-edit') { ui.shoppingDraft = Object.fromEntries(new FormData(dialog.querySelector('form'))); ui.returnTo = 'shopping'; return catalogForm(state.shopping.find(s => s.id === ui.shoppingId).itemId); }
  if (action === 'shopping-picker') return picker();
  if (action === 'quick-add') {
    addShopping(state, b.dataset.id); save(`${item(b.dataset.id).name} added to Shopping.`);
    const query = dialog.querySelector('[data-picker-search]').value;
    dialog.querySelector('#picker-results').innerHTML = pickerRows(query);
    dialog.querySelector('#picker-message').textContent = `${item(b.dataset.id).name} added. Keep adding items, or close this sheet.`;
    render(); return;
  }
  if (action === 'shopping-edit') return shoppingEdit(b.dataset.id);
  if (action === 'shopping-remove') { state.shopping = state.shopping.filter(s => s.id !== ui.shoppingId); close(); save('Item removed from Shopping.'); render(); return; }
  if (action === 'needs-add') {
    ui.pendingNeeds = selectedNeeds();
    if (!ui.pendingNeeds.length) throw new Error('Select at least one ingredient.');
    if (ui.pendingNeeds.some(n => state.shopping.some(s => s.itemId === n.itemId))) return confirmation('duplicate-needs', 'Some items are already on Shopping', 'Add anyway combines compatible amounts without creating duplicate Catalog items. Incompatible units require editing the existing item first.', 'Add anyway');
    return finishNeeds('reject');
  }
  if (action === 'clear') return confirmation('clear', 'Clear the shopping list?', 'This empties only this browser’s demo shopping list, including purchased items.', 'Clear list');
  if (action === 'reset') return confirmation('reset', 'Reset the sample week?', 'Your sample recipes, Catalog items, meal plans, and Shopping changes in this browser will be replaced with the starting example.', 'Reset demo');
  if (action === 'confirm') {
    if (ui.dialog === 'duplicate-needs') return finishNeeds('combine');
    if (ui.dialog === 'remove-meal') state.meals = state.meals.filter(m => m.id !== ui.mealId);
    if (ui.dialog === 'clear') state.shopping = [];
    if (ui.dialog === 'reset') { state = seed(); Object.assign(ui, { tab: 'Plan', screen: '', day: 0, week: 0, detail: '', search: '', store: 'All stores', review: {} }); }
    close(); save('Demo updated.'); render(); return;
  }
  if (action === 'dismiss') {
    if (ui.returnTo === 'recipe') { ui.returnTo = null; return recipeForm(ui.recipeEditId, true); }
    if (ui.returnTo === 'shopping') { ui.returnTo = null; return shoppingEdit(ui.shoppingId, true); }
    if (ui.returnTo === 'picker') { ui.returnTo = null; return picker(); }
    close();
  }
}
document.addEventListener('click', event => {
  const reset = event.target.closest('[data-demo-action="reset"]');
  const b = event.target.closest('#demo-app [data-action],#demo-dialog [data-action]');
  if (!b && !reset) return;
  try { announcement.className = 'screen-reader'; action(reset ? 'reset' : b.dataset.action, b); }
  catch (err) { error(err.message); }
});
document.addEventListener('submit', event => {
  const form = event.target.closest('#demo-dialog form'); if (!form) return;
  event.preventDefault();
  try {
    if (form.dataset.form === 'catalog') {
      const back = ui.returnTo;
      const id = addCatalog(state, Object.fromEntries(new FormData(form)), ui.editId);
      save('Catalog item saved.');
      if (back === 'recipe') { ui.returnTo = null; ui.draftRecipe.ingredients.push({ itemId: id, amount: '', unit: item(id).unit }); return recipeForm(ui.recipeEditId, true); }
      if (back === 'shopping') { ui.returnTo = null; render(); return shoppingEdit(ui.shoppingId, true); }
      if (back === 'picker') { addShopping(state, id); save('Catalog item created and added to Shopping.'); ui.returnTo = null; render(); return picker(); }
    }
    if (form.dataset.form === 'recipe') { ui.detail = saveRecipe(state, recipeDraftFromForm(), ui.recipeEditId); ui.screen = 'recipe'; ui.review = {}; save('Recipe saved.'); }
    if (form.dataset.form === 'meal') {
      const draft = Object.fromEntries(new FormData(form)); const target = { week: ui.week, day: Number(draft.day), slot: draft.slot, recipeId: draft.recipeId };
      assignMeal(state, target);
      if (ui.mealId) state.meals = state.meals.filter(m => m.id !== ui.mealId || (m.week === target.week && m.day === target.day && m.slot === target.slot));
      ui.tab = 'Plan'; ui.screen = ''; ui.day = target.day; ui.review = {}; save('Meal saved to your sample week.');
    }
    if (form.dataset.form === 'shopping') { updateShopping(state, ui.shoppingId, Object.fromEntries(new FormData(form))); save('Shopping item saved.'); }
    close(); render();
  } catch (err) { error(err.message); }
});
document.addEventListener('change', event => {
  const t = event.target;
  if (t.matches('[data-check]')) { const s = state.shopping.find(s => s.id === t.dataset.check); if (s) { s.purchased = t.checked; save(`${item(s.itemId).name} ${s.purchased ? 'purchased' : 'returned to list'}.`); render(); } }
  if (t.matches('[data-store]')) { ui.store = t.value; render(); }
  if (t.matches('[data-sort]')) { ui.sort = t.value; render(); }
  if (t.matches('[data-need]')) ui.review[t.dataset.need].selected = t.checked;
  if (t.matches('[data-ingredient-item]')) { ui.draftRecipe = recipeDraftFromForm(); const i = ui.draftRecipe.ingredients[Number(t.dataset.ingredientItem)]; i.unit = item(i.itemId).unit; recipeForm(ui.recipeEditId, true); }
});
document.addEventListener('input', event => {
  const t = event.target;
  if (t.matches('[data-need-amount]')) ui.review[t.dataset.needAmount].amount = t.value;
  if (t.matches('[data-picker-search]')) dialog.querySelector('#picker-results').innerHTML = pickerRows(t.value);
  if (t.matches('[data-search]')) { const start = t.selectionStart; ui.search = t.value; render(); const input = root.querySelector('[data-search]'); input.focus(); input.setSelectionRange(start, start); }
});
dialog.addEventListener('cancel', event => { if (ui.returnTo) { event.preventDefault(); action('dismiss'); } });
function keyboardSpace() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  dialog.style.setProperty('--dialog-height', `${Math.max(160, viewport.height - 24)}px`);
  dialog.style.bottom = `${Math.max(12, window.innerHeight - viewport.height - viewport.offsetTop + 12)}px`;
}
window.visualViewport?.addEventListener('resize', keyboardSpace);
window.visualViewport?.addEventListener('scroll', keyboardSpace);
keyboardSpace();
render();
