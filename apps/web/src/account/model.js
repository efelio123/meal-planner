export const choiceDefaults = preview => preview.households.map(home => ({ household_id: home.id, handoff: false, successor_membership_id: null, delete_household_acknowledged: false }));
export function canDelete(preview, choices, acknowledged) {
  return acknowledged && preview.households.every(home => {
    const choice = choices.find(row => row.household_id === home.id);
    return choice && (!home.delete_household || choice.delete_household_acknowledged) && (!home.requires_successor || home.successors.some(member => member.id === choice.successor_membership_id));
  });
}
export class AccountError extends Error {
  constructor(detail = {}) { super(detail.message || 'We couldn’t complete this request. Please try again.'); this.code = detail.code; this.level = detail.level || 'first_factor'; }
}
export function createAccountApi(origin, getToken, request = fetch) {
  async function call(path, data, authenticated = true) {
    const token = authenticated ? await getToken() : null;
    if (authenticated && !token) throw new AccountError({ message: 'Please sign in again to continue.' });
    const response = await request(`${origin}/v1/account/deletion${path}`, { method: data === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000), headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: data === undefined ? undefined : JSON.stringify(data) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new AccountError(result.detail);
    return result;
  }
  return { preview: () => call('/preview'), confirm: (preview, choices) => call('', { request_id: preview.request_id, preview_token: preview.preview_token, choices, acknowledged: true }), status: receipt => call('/status', { receipt }, false) };
}
// Only a limited, read-only status receipt is retained across reloads. No tokens,
// choices, emails or household content are saved in website/demo storage.
export function saveReceipt(storage, config, preview, userId, accepted = false) {
  storage.setItem('mp-account-deletion-status-v1', JSON.stringify({ origin: config.apiOrigin, receipt: preview.status_receipt, userId, accepted }));
}
export function loadReceipt(storage, config) {
  try {
    const value = JSON.parse(storage.getItem('mp-account-deletion-status-v1'));
    return value?.origin === config.apiOrigin && /^[a-f0-9]{64}$/u.test(value.receipt) && typeof value.userId === 'string' ? value : null;
  } catch { return null; }
}
