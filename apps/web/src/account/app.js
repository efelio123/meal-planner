import config from './config.js';
import { AccountError, createAccountApi, choiceDefaults, canDelete, saveReceipt, loadReceipt } from './model.js';

const root = document.querySelector('#account-flow');
const receiptKey = 'mp-account-deletion-status-v1';
let clerk, api, preview, choices, acknowledged = false, busy = false, generation = 0, verification = null;
const node = (tag, text, attributes = {}) => {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, String(value));
  return item;
};
const button = (title, action, destructive = false) => {
  const item = node('button', title, { type: 'button', class: destructive ? 'mp-button mp-delete-button' : 'mp-button', disabled: busy ? '' : undefined });
  if (!busy) item.removeAttribute('disabled');
  item.addEventListener('click', () => void action()); return item;
};
function reset(...items) { root.replaceChildren(...items); root.setAttribute('aria-busy', String(busy)); }
function error(message) { const item = node('p', message, { role: 'alert', class: 'mp-account-error' }); root.append(item); }
function checkbox(title, value, change) {
  const label = node('label', '', { class: 'mp-account-check' });
  const input = node('input', '', { type: 'checkbox' }); input.checked = value; input.disabled = busy;
  input.addEventListener('change', () => { change(input.checked); updateDeleteAction(); }); label.append(node('span', title), input); return label;
}
async function loadScript(src, attributes = {}) {
  await new Promise((resolve, reject) => { const script = node('script', '', { src, crossorigin: 'anonymous', ...attributes }); script.onload = resolve; script.onerror = () => reject(new Error('Could not load sign-in.')); document.head.append(script); });
}
function current(userId, version) { return version === generation && clerk.user?.id === userId; }
async function signOut() {
  generation++; preview = null; choices = []; acknowledged = false; verification = null;
  reset(node('p', 'Signing out…'));
  try { await clerk.signOut(); location.reload(); } catch { reset(node('p', 'We couldn’t finish signing out.'), button('Try signing out again', signOut)); }
}
async function finishDeletion() {
  try { await clerk.signOut(); sessionStorage.removeItem(receiptKey); location.assign('/'); }
  catch { error('Please retry signing out. Account access stays removed.'); }
}
async function showStatus(receipt) {
  generation++; busy = true; preview = null; choices = []; acknowledged = false;
  reset(node('h2', 'Account deletion'), node('p', 'Checking deletion status…'));
  try {
    const result = await api.status(receipt.receipt);
    // Persist acceptance before attempting sign-out; no failure can reopen content.
    try { sessionStorage.setItem(receiptKey, JSON.stringify({ ...receipt, accepted: true })); } catch { /* The pre-submit receipt is already saved. Never postpone sign-out for this update. */ }
    if (clerk.session && (!clerk.user || clerk.user.id === receipt.userId)) await clerk.signOut().catch(() => undefined);
    busy = false;
    reset(node('h2', result.state === 'completed' ? 'Account deleted' : 'Deletion is processing'), node('p', result.state === 'completed' ? 'Your Meal Planner account and sign-in have been deleted.' : 'Your access has been removed. Sign-in cleanup will continue on the server; you can return here to check its status.'), node('p', 'Previously exported calendar events remain in Calendar. Offline devices clear their cached data when they reconnect.'));
    if (result.state !== 'completed') root.append(button('Check status', () => showStatus(receipt)));
    root.append(button('Finish', finishDeletion));
  } catch (reason) {
    busy = false;
    if (!receipt.accepted && reason instanceof AccountError && reason.code === 'ACCOUNT_DELETION_RECEIPT_INVALID') { await loadReview(); return; }
    reset(node('p', 'We couldn’t check deletion status. If your request was accepted, it will continue on the server.'), button('Check status', () => showStatus(receipt)), button('Finish', finishDeletion));
  }
}
function updateDeleteAction() {
  const action = root.querySelector('[data-delete-account]');
  if (action) action.disabled = busy || !preview || !canDelete(preview, choices, acknowledged);
}
function renderReview() {
  if (!preview) return;
  const account = node('p', `Signed in as ${preview.email}`);
  const body = node('div', '', { class: 'mp-account-content' });
  for (const home of preview.households) {
    const choice = choices.find(row => row.household_id === home.id);
    const card = node('section', '', { class: 'mp-account-card' }); card.append(node('h2', home.name));
    if (home.delete_household) {
      card.append(node('p', 'No active members will remain. This household and all its content will be deleted.'), checkbox('Delete this household and its content', choice.delete_household_acknowledged, value => { choice.delete_household_acknowledged = value; }));
    } else {
      const counts = home.contributions;
      card.append(node('p', 'The household stays available to its other members. Your contributions are removed unless you explicitly hand them over.'), node('p', `${counts.household_recipes} recipes · ${counts.catalog_items} Catalog items · ${counts.household_meal_plan_entries} meals · ${counts.shopping_list_items} Shopping rows`), node('p', `Removing your content affects ${home.affected_recipes} other recipes, ${home.dependent_meals} linked meals and ${home.dependent_shopping} linked Shopping rows. Affected recipes will need review.`), checkbox('Leave my contributions with this household', choice.handoff, value => { choice.handoff = value; }));
      if (home.requires_successor) {
        const label = node('label', 'Next household owner'); const select = node('select', '', { 'aria-label': `Next owner of ${home.name}` });
        select.append(node('option', 'Choose an owner', { value: '' }));
        for (const person of home.successors) select.append(node('option', person.name, { value: person.id }));
        select.value = choice.successor_membership_id || ''; select.disabled = busy;
        select.addEventListener('change', () => { choice.successor_membership_id = select.value || null; updateDeleteAction(); }); label.append(select); card.append(label);
      }
    }
    body.append(card);
  }
  body.append(node('p', 'Your profile, memberships and device access are deleted. Widgets and calendar sync lose access. Exported calendar events remain and can be removed in Calendar. Offline devices clear local copies when they reconnect.'), node('p', 'Minimal security and recovery records expire after 90 days. Private testing backups may contain earlier data; backup expiry must be finalized before public release. Deletion is reapplied before restored data is used.'), checkbox('I understand account deletion is permanent', acknowledged, value => { acknowledged = value; }));
  const remove = button(busy ? 'Deleting account…' : 'Delete my account', () => {
    if (!canDelete(preview, choices, acknowledged)) return;
    const dialog = node('dialog', '', { class: 'mp-account-confirm', 'aria-labelledby': 'deletion-confirm-title' });
    const title = node('h2', 'Delete your account?', { id: 'deletion-confirm-title' });
    const cancel = button('Cancel', () => { dialog.close(); dialog.remove(); });
    dialog.append(title, node('p', 'Permanently delete your account and apply the household choices shown? This cannot be undone.'), cancel,
      button('Delete my account', () => { dialog.close(); dialog.remove(); void submit(); }, true));
    dialog.addEventListener('cancel', () => dialog.remove());
    root.append(dialog); dialog.showModal(); cancel.focus();
  }, true); remove.setAttribute('data-delete-account', ''); remove.disabled = busy || !canDelete(preview, choices, acknowledged);
  reset(account, body, remove, button('Refresh review', loadReview), button('Use a different account', signOut));
}
async function loadReview() {
  if (!clerk.user || !clerk.session) return showSignIn();
  const version = ++generation, user = clerk.user.id; busy = true; reset(node('p', 'Loading your deletion review…'));
  try { const result = await api.preview(); if (!current(user, version)) return; preview = result; choices = choiceDefaults(result); acknowledged = false; busy = false; renderReview(); }
  catch (reason) { if (!current(user, version)) return; busy = false; reset(node('p', 'We couldn’t load your deletion review.'), button('Retry', loadReview), button('Sign out', signOut)); error(reason instanceof AccountError ? reason.message : 'Check your connection and retry.'); }
}
async function submit() {
  if (busy || !preview || !clerk.user || !canDelete(preview, choices, acknowledged)) return;
  const version = generation, user = clerk.user.id; busy = true; renderReview();
  try {
    saveReceipt(sessionStorage, config, preview, user); // Must succeed before deletion.
    if (!current(user, version)) return;
    await api.confirm(preview, choices);
    if (!current(user, version)) return;
    saveReceipt(sessionStorage, config, preview, user, true);
    await showStatus(loadReceipt(sessionStorage, config));
  } catch (reason) {
    if (!current(user, version)) return;
    busy = false;
    if (reason instanceof AccountError && reason.code === 'ACCOUNT_DELETED') { await signOut(); return; }
    if (reason instanceof AccountError && reason.code === 'ACCOUNT_REVERIFICATION_REQUIRED') { await startVerification(reason.level); return; }
    // A timeout can occur after acceptance. Check the saved receipt before
    // offering another request; confirmations remain server-idempotent.
    const receipt = loadReceipt(sessionStorage, config);
    try { if (receipt) { await api.status(receipt.receipt); await showStatus(receipt); return; } } catch { /* Preserve the same preview/request for retry. */ }
    renderReview(); error(reason instanceof AccountError ? reason.message : 'We couldn’t confirm deletion. Check your connection and retry. Your choices are kept.');
  }
}
async function startVerification(level) {
  const session = clerk.session, user = clerk.user?.id, version = generation;
  if (!session || !user) return;
  busy = true; reset(node('h2', 'Verify your identity'), node('p', 'Preparing account verification…'));
  try {
    const flow = await session.startVerification({ level });
    if (!current(user, version)) return;
    if (level === 'first_factor') {
      const factor = flow.supportedFirstFactors?.find(item => item.strategy === 'email_code');
      if (!factor) throw new Error();
      await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId: factor.emailAddressId });
      verification = { level, strategy: 'email_code' };
    } else {
      const factors = flow.supportedSecondFactors || [];
      const factor = factors.find(item => item.strategy === 'totp') || factors.find(item => item.strategy === 'phone_code') || factors.find(item => item.strategy === 'backup_code');
      if (!factor) throw new Error();
      if (factor.strategy === 'phone_code') await session.prepareSecondFactorVerification({ strategy: 'phone_code', phoneNumberId: factor.phoneNumberId });
      verification = { level, strategy: factor.strategy };
    }
    if (!current(user, version)) return;
    busy = false;
    const form = node('form'); const label = node('label', verification.strategy === 'totp' ? 'Authenticator code' : verification.strategy === 'backup_code' ? 'Backup code' : 'Verification code');
    const input = node('input', '', { autocomplete: 'one-time-code', 'aria-label': 'Verification code', required: '' }); label.append(input);
    const verify = node('button', 'Verify and delete account', { type: 'submit', class: 'mp-button mp-delete-button' });
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (busy || !input.value.trim()) return; busy = true; verify.disabled = true;
      const version = generation, user = clerk.user?.id;
      try {
        const result = verification.level === 'first_factor' ? await session.attemptFirstFactorVerification({ strategy: 'email_code', code: input.value.trim() }) : await session.attemptSecondFactorVerification({ strategy: verification.strategy, code: input.value.trim() });
        if (!current(user, version)) return;
        if (result.status !== 'complete') throw new Error();
        verification = null; busy = false; await submit();
      } catch { if (!current(user, version)) return; busy = false; verify.disabled = false; error('Verification could not be completed. Check the code and try again.'); }
    });
    form.append(label, verify); reset(node('h2', 'Verify your identity'), form, button('Restart verification', () => startVerification(level)), button('Cancel', () => { verification = null; renderReview(); })); input.focus();
  } catch { if (!current(user, version)) return; busy = false; reset(node('p', 'Verification is unavailable for this method. Sign in again using your existing account method, then retry.'), button('Back to review', renderReview), button('Sign out', signOut)); }
}
function showSignIn() {
  reset(node('h2', 'Sign in to your existing account'), node('p', 'Use the same account as the app. Signing in here will not delete anything.'));
  const mount = node('div'); root.append(mount);
  clerk.mountSignIn(mount, { withSignUp: false, transferable: false, appearance: { elements: { footerAction: { display: 'none' } } }, forceRedirectUrl: `${location.origin}/delete-account/` });
}
async function init() {
  root.setAttribute('aria-busy', 'false');
  if (!config.enabled) { reset(node('p', 'Web account deletion is being prepared during private testing. Please use Profile → My account → Delete account in the app. No data has been changed.')); return; }
  try {
    await loadScript(`${config.clerkOrigin}/npm/@clerk/ui@${config.uiVersion}/dist/ui.browser.js`);
    await loadScript(`${config.clerkOrigin}/npm/@clerk/clerk-js@${config.clerkVersion}/dist/clerk.browser.js`, { 'data-clerk-publishable-key': config.publishableKey });
    clerk = window.Clerk; await clerk.load({ telemetry: { disabled: true }, ui: { ClerkUI: window.__internal_ClerkUICtor } });
    api = createAccountApi(config.apiOrigin, () => clerk.session?.getToken({ skipCache: true }));
    const receipt = loadReceipt(sessionStorage, config);
    if (receipt && (!clerk.user || receipt.userId === clerk.user.id)) await showStatus(receipt);
    else if (clerk.user) await loadReview(); else showSignIn();
    let identity = clerk.user?.id || null;
    clerk.addListener(({ user }) => { const next = user?.id || null; if (next === identity) return; const previous = identity; identity = next; generation++; preview = null; choices = []; acknowledged = false; verification = null; const saved = loadReceipt(sessionStorage, config); if (!saved?.accepted || (user ? saved.userId !== user.id : saved.userId !== previous)) { busy = false; if (user) void loadReview(); else showSignIn(); } });
  } catch { busy = false; reset(node('p', 'We couldn’t load secure sign-in. Check your connection, then reload this page.')); }
}
void init();
