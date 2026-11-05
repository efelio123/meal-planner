import { apiOrigin } from '@/auth-config';
import type { GetToken } from '@/lib/api';

export type DeletionHousehold = {
  id: string; name: string; is_active_member: boolean; delete_household: boolean; requires_successor: boolean;
  successors: { id: string; name: string }[]; contributions: Record<string, number>; affected_recipes: number;
  dependent_meals: number; dependent_shopping: number; household_totals: Record<string, number> | null;
};
export type DeletionPreview = { actor_id: string; request_id: string; email: string; households: DeletionHousehold[]; preview_token: string; status_receipt: string };
export type DeletionChoice = { household_id: string; handoff: boolean; successor_membership_id: string | null; delete_household_acknowledged: boolean };
export type DeletionStatus = { state: 'pending' | 'completed'; created_at: string; completed_at: string | null };
export class DeletionError extends Error {
  constructor(public code: string, message: string, public level: 'first_factor' | 'second_factor' = 'first_factor') { super(message); }
}
async function call<T>(path: string, token: GetToken | null, body?: unknown): Promise<T> {
  const bearer = token ? await token() : null;
  const response = await fetch(`${apiOrigin}/v1/account/deletion${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = result.detail;
    throw new DeletionError(typeof detail?.code === 'string' ? detail.code : 'UNAVAILABLE',
      typeof detail?.message === 'string' ? detail.message : 'We couldn’t complete this request. Please try again.',
      detail?.level === 'second_factor' ? 'second_factor' : 'first_factor');
  }
  return result as T;
}
export const deletionApi = {
  preview: (token: GetToken) => call<DeletionPreview>('/preview', token),
  confirm: (token: GetToken, preview: DeletionPreview, choices: DeletionChoice[]) => call<DeletionStatus>('', token, {
    request_id: preview.request_id, preview_token: preview.preview_token, choices, acknowledged: true,
  }),
  status: (receipt: string) => call<DeletionStatus>('/status', null, { receipt }),
};
export const newChoices = (preview: DeletionPreview): DeletionChoice[] => preview.households.map(home => ({
  household_id: home.id, handoff: false, successor_membership_id: null, delete_household_acknowledged: false,
}));
export function readyToDelete(preview: DeletionPreview, choices: DeletionChoice[], acknowledged: boolean) {
  return acknowledged && preview.households.every(home => {
    const choice = choices.find(c => c.household_id === home.id);
    return choice && (!home.delete_household || choice.delete_household_acknowledged)
      && (!home.requires_successor || home.successors.some(s => s.id === choice.successor_membership_id));
  });
}
