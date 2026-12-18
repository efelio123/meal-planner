import { calendarSettings } from '@/features/calendar-sync/settings';
import type { CalendarRunInput, CalendarSettings, CalendarSnapshot, CalendarStatus } from '@/features/calendar-sync/types';
import { calendarMutation, notifyCalendarRefresh } from './calendar-refresh-events';
import type { HouseholdAccess, MemberPermissions, PermissionAction } from './household-permissions';
import { notifyHouseholdAccessRefresh } from './household-access-events';
import { apiOrigin } from '@/auth-config';
import type { StartupDiagnostics } from '@/lib/startup-diagnostics';

export type GetToken = () => Promise<string | null>;

export type Household = HouseholdAccess & { id: string; name: string; time_zone: string };
export type Me = { user: { id: string; email: string; display_name: string }; households: Household[] };
export type ShoppingListItem = {
  store_section_id?: string | null;
  store_section_name?: string | null;
  id: string; name: string; is_checked: boolean; check_version?: number; checked_at: string | null; checked_by_user_id: string | null;
  created_by_user_id: string | null; created_at: string; catalog_item_id?: string | null; catalog_item_type?: CatalogItemType;
  category_id?: string | null; category_name?: string | null; category_emoji?: string | null; updated_at?: string;
  catalog_item_archived?: boolean; catalog_preferred_shopping_unit_code?: string | null;
  catalog_preferred_custom_shopping_unit_id?: string | null; catalog_preferred_store_id?: string | null;
  amount?: string | null; unit_kind?: 'built_in' | 'household' | 'recipe' | null; unit_label?: string | null;
  shopping_unit_code?: string | null; custom_shopping_unit_id?: string | null;
  store_id?: string | null; store_name?: string | null;
  recipe_unit_code?: string | null; recipe_unit_dimension?: 'volume' | 'mass' | 'count' | null;
  custom_unit_label?: string | null; meal_plan_source?: boolean;
  used_in_meals?: { recipe_name: string; planned_for: string }[];
};
export type ShoppingList = { id: string; household_id: string; items: ShoppingListItem[] };
export type ClearPurchasedShoppingItemsResult = { removed_count: number; removed_item_ids: string[] };
export type ShoppingListItemInput = {
  amount?: string | null; shopping_unit_code?: string | null;
  custom_shopping_unit_id?: string | null; store_id?: string | null;
};
export type CreatedInvitation = { id: string; expires_at: string; code: string };
export type HouseholdMember = { membership_id: string; display_name: string; avatar_url: string | null; role: 'owner' | 'member'; joined_at: string; is_self: boolean; email?: string };
export type PendingInvitation = { id: string; normalized_email: string; expires_at: string };
export type ApiErrorCode = 'ACCOUNT_DELETED' | 'RECIPE_NEEDS_REVIEW' | 'CALENDAR_SYNC_CONFLICT' | 'CALENDAR_MANAGER_REQUIRED' | 'HOUSEHOLD_ACTION_FORBIDDEN' | 'MEMBER_PERMISSIONS_CONFLICT' | 'OWNER_FULL_ACCESS' | 'DISPLAY_NAME_REQUIRED' | 'HOUSEHOLD_MEMBER_ALREADY_EXISTS' | 'INVITATION_ALREADY_PENDING' | 'LAST_OWNER' | 'CATALOG_ITEM_ALREADY_EXISTS' | 'CATALOG_CHOICE_ALREADY_EXISTS' | 'CATALOG_CHOICE_IN_USE' | 'CATALOG_REFERENCE_ARCHIVED' | 'CATALOG_CATEGORY_COUNT_CHANGED' | 'RECIPE_REVISION_CONFLICT' | 'RECIPE_CATALOG_ITEM_ARCHIVED' | 'RECIPE_CREATE_REQUEST_ALREADY_USED' | 'MEAL_PLAN_SLOT_OCCUPIED' | 'MEAL_PLAN_REVISION_CONFLICT' | 'MEAL_PLAN_RECIPE_ARCHIVED' | 'MEAL_PLAN_REVIEW_STALE' | 'MEAL_PLAN_REQUEST_REUSED' | 'SHOPPING_ITEM_ALREADY_EXISTS';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';
export type MealEntryType = 'recipe' | 'leftovers' | 'eating_out';
type MealEntryIdentity = { id: string; planned_for: string; meal_slot: MealSlot; edit_revision: number;
  needs_review?: boolean; recipe_name?: string | null; cover_kind?: Recipe['cover_kind'] | null; cover_emoji?: string | null;
  archived_at?: string | null; ingredient_count?: number };
export type MealPlanEntry = MealEntryIdentity & (
  | { entry_type?: 'recipe'; recipe_id: string; detail?: null }
  | { entry_type: 'leftovers' | 'eating_out'; recipe_id: null; detail: string | null }
);
export type MealPlanEntryInput = { planned_for: string; meal_slot: MealSlot } & (
  | { entry_type?: 'recipe'; recipe_id: string; detail?: null }
  | { entry_type: 'leftovers' | 'eating_out'; recipe_id: null; detail: string | null }
);
export type MealPlanWeek = { time_zone: string; local_today: string; week_start: string; week_end: string; week_offset: number | null; entries: MealPlanEntry[] };
export type MealPlanNeed = {
  need_key: string; catalog_item_id: string; name: string; amount: string | null;
  recipe_unit_code: string | null; recipe_unit_dimension: 'volume' | 'mass' | 'count' | null;
  unit_label: string | null; custom_unit_label: string | null;
  sources: { planned_for: string; meal_slot: MealSlot; recipe_name: string; amount: string | null; unit_label: string | null; note: string | null }[];
  existing_matches: { kind: 'exact' | 'possible'; item_id: string; name: string }[]; default_selected: boolean;
};
export type MealPlanShoppingReview = { week_start: string; week_end: string; review_token: string; needs: MealPlanNeed[] };
export type AddReviewedMealPlanNeedsInput = {
  week_start: string;
  week_end?: string;
  review_token: string;
  request_id: string;
  selected_need_keys: string[];
  amount_overrides?: Record<string, string>;
};

export type CatalogItemType = 'food' | 'household';
export type CatalogChoice = { id: string; name: string; created_at: string; updated_at: string };
export type CatalogCategory = CatalogChoice & { item_type: CatalogItemType; emoji: string | null; active_item_count: number };
export type CatalogShoppingUnit = { code?: string; id?: string; label: string; unit_group?: 'package_count' | 'measured' };
export type RecipeMeasurementUnit = { code: string; label: string; dimension: 'volume' | 'mass' | 'count' };
export type CatalogUnits = {
  shopping_units: { built_in: CatalogShoppingUnit[]; household: CatalogShoppingUnit[] };
  recipe_measurement_units: RecipeMeasurementUnit[];
};
export type CatalogItem = {
  store_section_id?: string | null;
  store_section_name?: string | null;
  id: string;
  household_id: string;
  item_type: CatalogItemType;
  name: string;
  category_id: string | null;
  category_name: string | null;
  shopping_unit_code: string | null;
  shopping_unit_label: string | null;
  shopping_unit_source: 'built_in' | 'household' | null;
  custom_shopping_unit_id: string | null;
  preferred_store_id: string | null;
  preferred_store_name: string | null;
  recipe_measurement_dimension: RecipeMeasurementUnit['dimension'] | null;
  recipe_measurement_unit_code: string | null;
  recipe_measurement_unit_label: string | null;
  created_at: string;
  updated_at: string;
};
export type CatalogItemInput = {
  store_section_id?: string | null;
  name: string;
  item_type: CatalogItemType;
  category_id?: string | null;
  shopping_unit_code?: string | null;
  custom_shopping_unit_id?: string | null;
  preferred_store_id?: string | null;
  recipe_measurement_dimension?: RecipeMeasurementUnit['dimension'] | null;
  recipe_measurement_unit_code?: string | null;
};

export type RecipeSection = { id: string; position: number; name: string };
export type RecipeIngredientInput = {
  section_position?: number | null;
  catalog_item_id: string;
  amount?: string | null;
  unit_code?: string | null;
  custom_unit_label?: string | null;
  note?: string | null;
};
export type RecipeStep = { id: string; position: number; instruction: string };
export type RecipeIngredient = RecipeIngredientInput & {
  id: string;
  catalog_item_name: string;
  category_emoji: string | null;
  position: number;
  unit_label: string | null;
};
export type Recipe = {
  id: string;
  household_id: string;
  name: string;
  cover_kind: 'initials' | 'emoji';
  cover_emoji: string | null;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  notes: string | null;
  source_url: string | null;
  edit_revision: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null; needs_review?: boolean;
  ingredient_count: number;
  ingredient_section_count?: number;
  ingredient_sections?: RecipeSection[];
  ingredients?: RecipeIngredient[];
  steps?: RecipeStep[];
};
export type RecipeInput = {
  create_request_id: string;
  name: string;
  cover_kind: 'initials' | 'emoji';
  cover_emoji?: string | null;
  servings?: number | null;
  prep_hours?: number | null;
  prep_minutes?: number | null;
  cook_hours?: number | null;
  cook_minutes?: number | null;
  notes?: string | null;
  source_url?: string | null;
  ingredient_sections?: { name: string }[];
  ingredients: RecipeIngredientInput[];
  steps?: string[];
};
export type RecipeUpdateInput = Partial<Omit<RecipeInput, 'create_request_id' | 'ingredients'>> & {
  expected_revision: number;
  ingredients?: RecipeIngredientInput[];
};

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: ApiErrorCode) {
    super(message);
  }
}

const apiErrorMessages: Partial<Record<ApiErrorCode, string>> = {
  CALENDAR_MANAGER_REQUIRED: 'Only the household calendar manager can change this connection.',
  CALENDAR_SYNC_CONFLICT: 'Calendar settings changed or the linked phone has unfinished work. Refresh and retry on the linked phone before reconnecting.',
  HOUSEHOLD_ACTION_FORBIDDEN: 'Your permissions do not allow this action. Ask an owner to update your access.',
  MEMBER_PERMISSIONS_CONFLICT: 'Permissions changed on another device. Reload the latest permissions before saving.',
  OWNER_FULL_ACCESS: 'Owners have full access. Change their role before editing permissions.',

  DISPLAY_NAME_REQUIRED: 'Add a display name to continue.',
  HOUSEHOLD_MEMBER_ALREADY_EXISTS: 'This person is already a member of this household.',
  INVITATION_ALREADY_PENDING: 'An active invitation already exists for that email.',
  LAST_OWNER: 'At least one active owner must remain.',
  CATALOG_ITEM_ALREADY_EXISTS: 'An item with this name already exists in your household.',
  CATALOG_CHOICE_ALREADY_EXISTS: 'A choice with this name already exists.',
  CATALOG_CHOICE_IN_USE: 'This choice is used by an active item.',
  CATALOG_REFERENCE_ARCHIVED: 'That choice is no longer available. Refresh choices and select another.',
  CATALOG_CATEGORY_COUNT_CHANGED: 'The number of active items changed. Review the updated count before deleting this category.',
  RECIPE_REVISION_CONFLICT: 'This recipe changed on another device. Reload it before saving.',
  RECIPE_CATALOG_ITEM_ARCHIVED: 'That Food Catalog item is archived. Refresh and choose an active item.',
  RECIPE_CREATE_REQUEST_ALREADY_USED: 'This recipe draft was already used. Start a new recipe to continue.',
  MEAL_PLAN_SLOT_OCCUPIED: 'That day and meal already has a planned recipe.',
  MEAL_PLAN_REVISION_CONFLICT: 'This planned meal changed on another device. Refresh before saving.',
  MEAL_PLAN_RECIPE_ARCHIVED: 'That recipe is archived. Choose an active recipe.',
  MEAL_PLAN_REVIEW_STALE: 'The plan or Shopping list changed. Refresh this review before adding items.',
  MEAL_PLAN_REQUEST_REUSED: 'This review request was already used. Refresh and try again.',
  SHOPPING_ITEM_ALREADY_EXISTS: 'This item is already on the list. Open it to edit its details.',
};

async function request<T>(getToken: GetToken, path: string, init?: RequestInit, diagnostics?: StartupDiagnostics, calendarBefore?: Record<string, unknown>): Promise<T> {
  const requestDiagnostics = path === '/v1/me' ? diagnostics : undefined;
  const tokenStartedAt = Date.now();
  let token: string | null = null;
  try {
    token = await getToken();
  } finally {
    requestDiagnostics?.record('token_retrieval', Date.now() - tokenStartedAt);
  }
  if (!token) throw new ApiError(401, 'Your session has expired. Please sign in again.');
  const requestHeaders = new Headers(init?.headers);
  requestHeaders.set('Authorization', `Bearer ${token}`);
  requestHeaders.set('Content-Type', 'application/json');
  if (requestDiagnostics) requestHeaders.set('X-Request-ID', requestDiagnostics.requestId);
  const fetchStartedAt = Date.now();
  requestDiagnostics?.record('me_fetch', 0);
  let response: Response;
  try {
    response = await fetch(`${apiOrigin}${path}`, { ...init, headers: requestHeaders });
  } catch (error) {
    requestDiagnostics?.record('me_response', Date.now() - fetchStartedAt);
    throw error;
  }
  requestDiagnostics?.record('me_response', Date.now() - fetchStartedAt, response.status);
  if (!response.ok) {
    let code: ApiErrorCode | undefined;
    let reviewNames: string[] = [];
    try {
      const body = await response.json() as { detail?: { code?: unknown; recipe_names?: unknown } };
      const candidate = body.detail?.code;
      if (candidate === 'RECIPE_NEEDS_REVIEW' && Array.isArray(body.detail?.recipe_names)) {
        reviewNames = body.detail.recipe_names.filter((name): name is string => typeof name === 'string' && name.trim().length > 0 && name.length <= 160).slice(0, 5);
      }
      if (candidate === 'ACCOUNT_DELETED' || candidate === 'RECIPE_NEEDS_REVIEW' || candidate === 'CALENDAR_SYNC_CONFLICT' || candidate === 'CALENDAR_MANAGER_REQUIRED' || candidate === 'HOUSEHOLD_ACTION_FORBIDDEN' || candidate === 'MEMBER_PERMISSIONS_CONFLICT' || candidate === 'OWNER_FULL_ACCESS' || candidate === 'DISPLAY_NAME_REQUIRED' || candidate === 'HOUSEHOLD_MEMBER_ALREADY_EXISTS' || candidate === 'INVITATION_ALREADY_PENDING' || candidate === 'LAST_OWNER' || candidate === 'CATALOG_ITEM_ALREADY_EXISTS' || candidate === 'CATALOG_CHOICE_ALREADY_EXISTS' || candidate === 'CATALOG_CHOICE_IN_USE' || candidate === 'CATALOG_REFERENCE_ARCHIVED' || candidate === 'CATALOG_CATEGORY_COUNT_CHANGED' || candidate === 'RECIPE_REVISION_CONFLICT' || candidate === 'RECIPE_CATALOG_ITEM_ARCHIVED' || candidate === 'RECIPE_CREATE_REQUEST_ALREADY_USED' || candidate === 'MEAL_PLAN_SLOT_OCCUPIED' || candidate === 'MEAL_PLAN_REVISION_CONFLICT' || candidate === 'MEAL_PLAN_RECIPE_ARCHIVED' || candidate === 'MEAL_PLAN_REVIEW_STALE' || candidate === 'MEAL_PLAN_REQUEST_REUSED' || candidate === 'SHOPPING_ITEM_ALREADY_EXISTS') code = candidate;
    } catch { /* Keep error responses safe and generic when their body is not JSON. */ }
    if (code === 'HOUSEHOLD_ACTION_FORBIDDEN') {
      const householdId = path.match(/^\/v1\/households\/([^/]+)/u)?.[1];
      if (householdId) notifyHouseholdAccessRefresh(householdId);
    }
    const message = code === 'ACCOUNT_DELETED' ? 'Your account has been deleted.' : code === 'RECIPE_NEEDS_REVIEW' ? `${reviewNames.length ? `Review ingredients for: ${reviewNames.join(', ')}.` : 'Some planned recipes need their ingredients reviewed.'} Open the recipes and save their corrected ingredients before continuing.` : code === 'DISPLAY_NAME_REQUIRED'
      ? (apiErrorMessages[code] ?? 'Add a display name to continue.')
      : response.status === 410
        ? 'This invitation has expired.'
        : (code && apiErrorMessages[code]) || 'Something went wrong. Please try again.';
    throw new ApiError(response.status, message, code);
  }
  if ((!init?.method || init.method === 'GET') && /^\/v1\/households\/[^/]+\/(shopping-list|recipes|catalog\/items|meal-plan)(?:\?|$)/u.test(path)) {
    const householdId = path.split('/')[3]; if (householdId) notifyHouseholdAccessRefresh(householdId);
  }
  const calendarChange = calendarMutation(path, init, calendarBefore);
  if (calendarChange) { const id = path.split('/')[3]; if (id) notifyCalendarRefresh(id, calendarChange); }
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}

export const api = {
  calendarStatus: (token: GetToken, home: string) => request<CalendarStatus>(token, `/v1/households/${home}/calendar-sync`),
  calendarConfigure: (token: GetToken, home: string, settings: CalendarSettings & { enabled: boolean; expected_revision: number; writer_secret?: string }) => request<CalendarStatus>(token, `/v1/households/${home}/calendar-sync`, { method: 'PUT', body: JSON.stringify({ ...calendarSettings(settings), enabled: settings.enabled, expected_revision: settings.expected_revision, ...(settings.writer_secret !== undefined ? { writer_secret: settings.writer_secret } : {}) }) }),
  calendarRegister: (token: GetToken, home: string, input: { expected_revision: number; writer_secret: string; writer_id: string; writer_label: string; takeover_confirmed: boolean; new_destination_confirmed?: boolean }) => request<CalendarStatus>(token, `/v1/households/${home}/calendar-sync/writer`, { method: 'POST', body: JSON.stringify(input) }),
  calendarTransfer: (token: GetToken, home: string, membership: string, revision: number) => request<CalendarStatus>(token, `/v1/households/${home}/calendar-sync/manager`, { method: 'POST', body: JSON.stringify({ membership_id: membership, expected_revision: revision }) }),
  calendarRun: (token: GetToken, home: string, input: CalendarRunInput) => request<CalendarSnapshot>(token, `/v1/households/${home}/meal-plan/calendar-run`, { method: 'POST', body: JSON.stringify(input) }),
  calendarAuthorize: (token: GetToken, home: string, input: Omit<CalendarRunInput, 'known_ids'> & { operation: 'create' | 'update' | 'delete'; source_id: string }) => request<{ authorized: true }>(token, `/v1/households/${home}/calendar-sync/authorize`, { method: 'POST', body: JSON.stringify(input) }),
  calendarFinish: (token: GetToken, home: string, input: { writer_secret: string; run_id: string; success: boolean; cleanup_complete?: boolean; removed_source_ids?: string[] }) => request<{ finished: true }>(token, `/v1/households/${home}/calendar-sync/finish`, { method: 'POST', body: JSON.stringify(input) }),
  calendarDisconnect: (token: GetToken, home: string, input: { writer_secret: string; expected_revision: number }) => request<CalendarStatus>(token, `/v1/households/${home}/calendar-sync/disconnect`, { method: 'POST', body: JSON.stringify(input) }),

  me: (getToken: GetToken, init?: RequestInit, diagnostics?: StartupDiagnostics) => request<Me>(getToken, '/v1/me', init, diagnostics),
  createHousehold: (getToken: GetToken, name: string, timeZone: string) =>
    request<{ household: Household }>(getToken, '/v1/households', { method: 'POST', body: JSON.stringify({ name, time_zone: timeZone }) }),
  household: (getToken: GetToken, householdId: string) =>
    request<{ household: Household }>(getToken, `/v1/households/${householdId}`, { method: 'GET' }),
  updateHousehold: (getToken: GetToken, householdId: string, values: { name?: string; time_zone?: string }, calendarBefore?: Pick<Household, 'name' | 'time_zone'>) =>
    request<{ household: Household }>(getToken, `/v1/households/${householdId}`, { method: 'PATCH', body: JSON.stringify(values) }, undefined, calendarBefore),
  householdMembers: (getToken: GetToken, householdId: string) =>
    request<{ members: HouseholdMember[] }>(getToken, `/v1/households/${householdId}/members`, { method: 'GET' }),
  householdMember: (getToken: GetToken, householdId: string, membershipId: string) =>
    request<{ member: HouseholdMember }>(getToken, `/v1/households/${householdId}/members/${membershipId}`, { method: 'GET' }),
  memberPermissions: (getToken: GetToken, householdId: string, membershipId: string) =>
    request<MemberPermissions>(getToken, `/v1/households/${householdId}/members/${membershipId}/permissions`),
  setMemberPermissions: (getToken: GetToken, householdId: string, membershipId: string, permissions: PermissionAction[], expectedRevision: number) =>
    request<MemberPermissions>(getToken, `/v1/households/${householdId}/members/${membershipId}/permissions`, { method: 'PATCH', body: JSON.stringify({ permissions, expected_revision: expectedRevision }) }),
  reAddShoppingListItem: (getToken: GetToken, householdId: string, itemId: string) =>
    request<{ item: ShoppingListItem }>(getToken, `/v1/households/${householdId}/shopping-list/items/${itemId}/re-add`, { method: 'POST', body: '{}' }),
  setHouseholdMemberRole: (getToken: GetToken, householdId: string, membershipId: string, role: HouseholdMember['role']) =>
    request<void>(getToken, `/v1/households/${householdId}/members/${membershipId}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  removeHouseholdMember: (getToken: GetToken, householdId: string, membershipId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/members/${membershipId}`, { method: 'DELETE' }),
  leaveHousehold: (getToken: GetToken, householdId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/leave`, { method: 'DELETE' }),
  deleteHousehold: (getToken: GetToken, householdId: string) =>
    request<void>(getToken, `/v1/households/${householdId}`, { method: 'DELETE' }),
  acceptInvitation: (getToken: GetToken, code: string) =>
    request<void>(getToken, '/v1/invitations/accept', { method: 'POST', body: JSON.stringify({ code }) }),
  createInvitation: (getToken: GetToken, householdId: string, email: string) =>
    request<{ invitation: CreatedInvitation }>(getToken, `/v1/households/${householdId}/invitations`, { method: 'POST', body: JSON.stringify({ email }) }),
  householdInvitations: (getToken: GetToken, householdId: string) =>
    request<{ invitations: PendingInvitation[] }>(getToken, `/v1/households/${householdId}/invitations`, { method: 'GET' }),
  revokeInvitation: (getToken: GetToken, householdId: string, invitationId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/invitations/${invitationId}/revoke`, { method: 'POST' }),
  reissueInvitation: (getToken: GetToken, householdId: string, invitationId: string) =>
    request<{ invitation: CreatedInvitation }>(getToken, `/v1/households/${householdId}/invitations/${invitationId}/reissue`, { method: 'POST' }),
  shoppingList: (getToken: GetToken, householdId: string) =>
    request<{ shopping_list: ShoppingList }>(getToken, `/v1/households/${householdId}/shopping-list`, { method: 'GET' }),
  addShoppingListItem: (getToken: GetToken, householdId: string, catalogItemId: string, values: ShoppingListItemInput) =>
    request<{ item: ShoppingListItem }>(getToken, `/v1/households/${householdId}/shopping-list/items`, { method: 'POST', body: JSON.stringify({ catalog_item_id: catalogItemId, ...values }) }),
  shoppingListItem: (getToken: GetToken, householdId: string, itemId: string) =>
    request<{ item: ShoppingListItem }>(getToken, `/v1/households/${householdId}/shopping-list/items/${itemId}`, { method: 'GET' }),
  updateShoppingListItem: (getToken: GetToken, householdId: string, itemId: string, values: ShoppingListItemInput & { is_checked?: boolean }) =>
    request<{ item: ShoppingListItem }>(getToken, `/v1/households/${householdId}/shopping-list/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(values) }),
  deleteShoppingListItem: (getToken: GetToken, householdId: string, itemId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/shopping-list/items/${itemId}`, { method: 'DELETE' }),
  clearShoppingList: (getToken: GetToken, householdId: string) =>
    request<{ removed_count: number }>(getToken, `/v1/households/${householdId}/shopping-list`, { method: 'DELETE' }),
  clearPurchasedShoppingItems: (getToken: GetToken, householdId: string) =>
    request<ClearPurchasedShoppingItemsResult>(getToken, `/v1/households/${householdId}/shopping-list/purchased-items`, { method: 'DELETE' }),
  mealPlan: (getToken: GetToken, householdId: string, window: number | string = 0) =>
    request<MealPlanWeek>(getToken, `/v1/households/${householdId}/meal-plan?${typeof window === 'number' ? `week_offset=${window}` : `start_date=${encodeURIComponent(window)}`}`, { method: 'GET' }),
  createMealPlanEntry: (getToken: GetToken, householdId: string, values: MealPlanEntryInput) =>
    request<{ entry: MealPlanEntry }>(getToken, `/v1/households/${householdId}/meal-plan/entries`, { method: 'POST', body: JSON.stringify(values) }),
  updateMealPlanEntry: (getToken: GetToken, householdId: string, entryId: string, values: MealPlanEntryInput & { expected_revision: number }, calendarBefore?: MealPlanEntry) =>
    request<{ entry: MealPlanEntry }>(getToken, `/v1/households/${householdId}/meal-plan/entries/${entryId}`, { method: 'PATCH', body: JSON.stringify(values) }, undefined, calendarBefore),
  deleteMealPlanEntry: (getToken: GetToken, householdId: string, entryId: string, revision: number) =>
    request<void>(getToken, `/v1/households/${householdId}/meal-plan/entries/${entryId}?expected_revision=${revision}`, { method: 'DELETE' }),
  mealPlanShoppingReview: (getToken: GetToken, householdId: string, weekStart: string, weekEnd?: string) =>
    request<MealPlanShoppingReview>(getToken, `/v1/households/${householdId}/meal-plan/shopping-review?week_start=${encodeURIComponent(weekStart)}${weekEnd ? `&week_end=${encodeURIComponent(weekEnd)}` : ''}`, { method: 'GET' }),
  addMealPlanNeedsToShopping: (getToken: GetToken, householdId: string, values: AddReviewedMealPlanNeedsInput) =>
    request<{ items: { id: string; name: string }[]; replayed: boolean }>(getToken, `/v1/households/${householdId}/meal-plan/shopping`, { method: 'POST', body: JSON.stringify(values) }),
  catalogUnits: (getToken: GetToken, householdId: string) =>
    request<CatalogUnits>(getToken, `/v1/households/${householdId}/catalog/units`, { method: 'GET' }),
  catalogCategories: (getToken: GetToken, householdId: string, itemType?: CatalogItemType) =>
    request<{ categories: CatalogCategory[] }>(getToken, `/v1/households/${householdId}/catalog/categories${itemType ? `?item_type=${itemType}` : ''}`, { method: 'GET' }),
  createCatalogCategory: (getToken: GetToken, householdId: string, itemType: CatalogItemType, name: string, emoji: string | null) =>
    request<{ category: CatalogCategory }>(getToken, `/v1/households/${householdId}/catalog/categories`, { method: 'POST', body: JSON.stringify({ item_type: itemType, name, emoji }) }),
  updateCatalogCategory: (getToken: GetToken, householdId: string, categoryId: string, name: string, emoji: string | null) =>
    request<{ category: CatalogCategory }>(getToken, `/v1/households/${householdId}/catalog/categories/${categoryId}`, { method: 'PATCH', body: JSON.stringify({ name, emoji }) }),
  deleteCatalogCategory: (getToken: GetToken, householdId: string, categoryId: string, expectedActiveItemCount: number) =>
    request<void>(getToken, `/v1/households/${householdId}/catalog/categories/${categoryId}?expected_active_item_count=${expectedActiveItemCount}`, { method: 'DELETE' }),
  catalogStores: (getToken: GetToken, householdId: string) =>
    request<{ stores: CatalogChoice[]; sections?: { id: string; name: string }[] }>(getToken, `/v1/households/${householdId}/catalog/stores`, { method: 'GET' }),
  createStoreSection: (getToken: GetToken, householdId: string, name: string) =>
    request<{ section: { id: string; name: string } }>(getToken, `/v1/households/${householdId}/catalog/store-sections`, { method: 'POST', body: JSON.stringify({ name }) }),
  createCatalogStore: (getToken: GetToken, householdId: string, name: string) =>
    request<{ store: CatalogChoice }>(getToken, `/v1/households/${householdId}/catalog/stores`, { method: 'POST', body: JSON.stringify({ name }) }),
  updateCatalogStore: (getToken: GetToken, householdId: string, storeId: string, name: string) =>
    request<{ store: CatalogChoice }>(getToken, `/v1/households/${householdId}/catalog/stores/${storeId}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteCatalogStore: (getToken: GetToken, householdId: string, storeId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/catalog/stores/${storeId}`, { method: 'DELETE' }),
  createCatalogShoppingUnit: (getToken: GetToken, householdId: string, name: string) =>
    request<{ unit: CatalogChoice }>(getToken, `/v1/households/${householdId}/catalog/shopping-units`, { method: 'POST', body: JSON.stringify({ name }) }),
  updateCatalogShoppingUnit: (getToken: GetToken, householdId: string, unitId: string, name: string) =>
    request<{ unit: CatalogChoice }>(getToken, `/v1/households/${householdId}/catalog/shopping-units/${unitId}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteCatalogShoppingUnit: (getToken: GetToken, householdId: string, unitId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/catalog/shopping-units/${unitId}`, { method: 'DELETE' }),
  catalogItems: (getToken: GetToken, householdId: string) =>
    request<{ items: CatalogItem[] }>(getToken, `/v1/households/${householdId}/catalog/items`, { method: 'GET' }),
  createCatalogItem: (getToken: GetToken, householdId: string, item: CatalogItemInput) =>
    request<{ item: CatalogItem }>(getToken, `/v1/households/${householdId}/catalog/items`, { method: 'POST', body: JSON.stringify(item) }),
  catalogItem: (getToken: GetToken, householdId: string, itemId: string) =>
    request<{ item: CatalogItem }>(getToken, `/v1/households/${householdId}/catalog/items/${itemId}`, { method: 'GET' }),
  updateCatalogItem: (getToken: GetToken, householdId: string, itemId: string, item: Partial<CatalogItemInput>) =>
    request<{ item: CatalogItem }>(getToken, `/v1/households/${householdId}/catalog/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(item) }),
  deleteCatalogItem: (getToken: GetToken, householdId: string, itemId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/catalog/items/${itemId}`, { method: 'DELETE' }),
  recipes: (getToken: GetToken, householdId: string, archived = false, search?: string) => {
    const params = new URLSearchParams();
    if (archived) params.set('archived', 'true');
    if (search?.trim()) params.set('search', search.trim());
    const query = params.toString();
    return request<{ recipes: Recipe[] }>(getToken, `/v1/households/${householdId}/recipes${query ? `?${query}` : ''}`, { method: 'GET' });
  },
  recipe: (getToken: GetToken, householdId: string, recipeId: string) =>
    request<{ recipe: Recipe }>(getToken, `/v1/households/${householdId}/recipes/${recipeId}`, { method: 'GET' }),
  createRecipe: (getToken: GetToken, householdId: string, recipe: RecipeInput) =>
    request<{ recipe: Recipe }>(getToken, `/v1/households/${householdId}/recipes`, { method: 'POST', body: JSON.stringify(recipe) }),
  updateRecipe: (getToken: GetToken, householdId: string, recipeId: string, values: RecipeUpdateInput, calendarBefore?: Pick<Recipe, 'name'>) =>
    request<{ recipe: Recipe }>(getToken, `/v1/households/${householdId}/recipes/${recipeId}`, { method: 'PATCH', body: JSON.stringify(values) }, undefined, calendarBefore),
  archiveRecipe: (getToken: GetToken, householdId: string, recipeId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/recipes/${recipeId}/archive`, { method: 'POST' }),
  restoreRecipe: (getToken: GetToken, householdId: string, recipeId: string) =>
    request<void>(getToken, `/v1/households/${householdId}/recipes/${recipeId}/restore`, { method: 'POST' }),
};
