import AsyncStorage from '@react-native-async-storage/async-storage';
// SDK 58 initializes the full route tree asynchronously; cold imports on Windows
// exceed Jest's unit-test default. This is not an app startup performance check.
import type { PropsWithChildren } from 'react';
import { createElement } from 'react';
import { act, fireEvent, within } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { renderRouter as renderActualRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, Button, Keyboard, Platform, StyleSheet, Text } from 'react-native';
import { ApiError, api, type CatalogItem, type CatalogUnits, type ShoppingList, type ShoppingListItem } from '@/lib/api';
import { catalogEmojiSheetKeyboardBehavior } from '@/features/catalog/catalog-emoji-input-sheet';
import { useResetToHouseholdStartup } from '@/features/profile/use-reset-to-household-startup';

jest.setTimeout(30000);
// Native persistence is outside this routing harness; the preference hook has dedicated storage tests.
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn().mockImplementation(async (key: string) => key === 'meal-planner:appearance:v1' ? JSON.stringify({ version: 1, themeId: 'system', chooserSeenVersion: 1 }) : null), setItem: jest.fn().mockResolvedValue(undefined) }));
// The native tab's system label is not a rendered text node in Jest. Observe
// the real tab consumer; native badge wiring is covered by native-tabs-config.
let mockTabBadge: { accessibilityLabel: string } | null = null;
jest.mock('@/features/shopping-list/shopping-list-provider', () => {
  const actual = jest.requireActual<typeof import('@/features/shopping-list/shopping-list-provider')>('@/features/shopping-list/shopping-list-provider');
  return { ...actual, useShoppingBadge: () => {
    const badge = actual.useShoppingBadge(); mockTabBadge = badge; return badge;
  } };
});
function shoppingTabLabel() { return mockTabBadge?.accessibilityLabel; }


// These router tests cover navigation, not the row's native swipe animation.
jest.mock('@/components/swipe-to-delete-row', () => ({ SwipeToDeleteRow: ({ children }: PropsWithChildren) => children }));

let mockInitialDestination = 'app';
let mockInitialSignedIn = true;
let mockInitialRole = 'owner';
let mockInitialHouseholdId = 'household-a';
let mockHouseholds = [
  { id: 'household-a', name: 'Home', role: 'owner', time_zone: 'UTC' },
  { id: 'household-b', name: 'Cabin', role: 'member', time_zone: 'America/Phoenix' },
];
let mockSetSignedIn: ((value: boolean) => void) | undefined;
let mockSetClerkIdentity: ((userId: string, sessionId: string) => void) | undefined;
let mockSetDestination: ((destination: string) => void) | undefined;
let mockSetSelectedHouseholdId: ((value: string) => void) | undefined;
let mockSelectionOverride: { status: string; reason?: string } | null = null;
let mockSelectCalls: string[] = [];
type MockMe = { user: { id: string; email: string; display_name: string }; households: typeof mockHouseholds };
let mockRefreshResults: (MockMe | null | Promise<MockMe | null>)[] = [];
let useActualRootStartup = false;

function renderRouter(...args: Parameters<typeof renderActualRouter>) {
  const adjusted = [...args] as Parameters<typeof renderActualRouter>;
  if (!useActualRootStartup && adjusted[1]?.initialUrl === '/') {
    adjusted[1] = { ...adjusted[1], initialUrl: '/shopping' };
  }
  return renderActualRouter(...adjusted);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => { resolve = resolvePromise; reject = rejectPromise; });
  return { promise, resolve, reject };
}

function catalogItem(overrides: Partial<CatalogItem> = {}): CatalogItem {
  return {
    id: 'item-1', household_id: 'household-a', item_type: 'food', name: 'Milk',
    category_id: null, category_name: null, shopping_unit_code: null, shopping_unit_label: null,
    shopping_unit_source: null, custom_shopping_unit_id: null, preferred_store_id: null,
    preferred_store_name: null, recipe_measurement_dimension: null, recipe_measurement_unit_code: null,
    recipe_measurement_unit_label: null, created_at: '', updated_at: '', ...overrides,
  };
}

const recipeUnits: CatalogUnits = {
  shopping_units: { built_in: [{ code: 'bag', label: 'Bag', unit_group: 'package_count' }], household: [] },
  recipe_measurement_units: [
    { code: 'dozen', label: 'Dozen', dimension: 'count' },
    { code: 'unit', label: 'Unit', dimension: 'count' },
    { code: 'ounce', label: 'Ounce', dimension: 'mass' },
    { code: 'pound', label: 'Pound', dimension: 'mass' },
    { code: 'cup', label: 'Cup', dimension: 'volume' },
    { code: 'fluid_ounce', label: 'Fluid ounce', dimension: 'volume' },
  ],
};

jest.mock('@clerk/expo', () => ({
  ...(() => {
    const React = jest.requireActual<typeof import('react')>('react');
    const AuthContext = React.createContext<{
      isLoaded: boolean;
      isSignedIn: boolean;
      sessionId: string | null;
      userId: string | null;
      getToken: () => Promise<string | null>;
    }>({
      isLoaded: true,
      isSignedIn: mockInitialSignedIn,
      sessionId: mockInitialSignedIn ? 'session-a' : null,
      userId: mockInitialSignedIn ? 'user-a' : null,
      getToken: async () => 'session-token',
    });
    return {
      ClerkProvider: ({ children }: PropsWithChildren) => {
        const [isSignedIn, setIsSignedIn] = React.useState(mockInitialSignedIn);
        const [identity, setIdentity] = React.useState({ userId: 'user-a', sessionId: 'session-a' });
        mockSetSignedIn = setIsSignedIn;
        mockSetClerkIdentity = (userId, sessionId) => setIdentity({ userId, sessionId });
        return React.createElement(AuthContext.Provider, {
          value: {
            isLoaded: true,
            isSignedIn,
            sessionId: isSignedIn ? identity.sessionId : null,
            userId: isSignedIn ? identity.userId : null,
            getToken: async () => 'session-token',
          },
        }, children);
      },
      useAuth: () => React.useContext(AuthContext),
      useUser: () => ({ user: { imageUrl: null } }),
    };
  })(),
}));
jest.mock('@clerk/expo/token-cache', () => ({ tokenCache: {} }));
jest.mock('@/hooks/use-household-state', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const HouseholdContext = React.createContext<unknown>(null);

  return {
    HouseholdStateProvider: ({ children }: PropsWithChildren) => {
      const [destination, setDestination] = React.useState(mockInitialDestination);
      const [selectedHouseholdId, setSelectedHouseholdId] = React.useState(mockInitialHouseholdId);
      const [, setHouseholdRevision] = React.useState(0);
      mockSetDestination = setDestination;
      mockSetSelectedHouseholdId = setSelectedHouseholdId;
      const households = mockHouseholds.map((item) => ({
        ...item,
        role: item.id === 'household-a' ? mockInitialRole : item.role,
      }));
      const selectedHousehold = households.find((item) => item.id === selectedHouseholdId) ?? null;
      const state = {
        destination,
        getToken: jest.fn().mockResolvedValue('session-token'),
        households,
        isSigningOut: false,
        isSwitchingHousehold: false,
        me: { user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' }, households },
        refresh: jest.fn(async () => {
          const next = mockRefreshResults.shift() ?? null;
          const refreshed = await next;
          if (refreshed) {
            mockHouseholds = refreshed.households;
            setHouseholdRevision((revision) => revision + 1);
          }
          return refreshed;
        }),
        selectedHousehold,
        select: async (id: string) => {
          mockSelectCalls.push(id);
          if (mockSelectionOverride) return mockSelectionOverride;
          const target = households.find((item) => item.id === id);
          if (!target) return { status: 'cancelled', reason: 'not-a-member' };
          setSelectedHouseholdId(id);
          return { status: 'selected', household: target };
        },
        signOut: async () => {
          mockSetSignedIn?.(false);
          setDestination('signed-out');
        },
        signOutError: null,
      };
      return React.createElement(HouseholdContext.Provider, { value: state }, children);
    },
    useHouseholdState: () => React.useContext(HouseholdContext),
  };
});
jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn() }));
jest.mock('@/lib/api', () => ({
  ApiError: jest.requireActual<typeof import('@/lib/api')>('@/lib/api').ApiError,
  api: {
    shoppingList: jest.fn(),
    mealPlan: jest.fn(),
    createInvitation: jest.fn(),
    householdInvitations: jest.fn(),
    householdMember: jest.fn(),
    revokeInvitation: jest.fn(),
    reissueInvitation: jest.fn(),
    householdMembers: jest.fn(),
    createHousehold: jest.fn(),
    updateHousehold: jest.fn(),
    setHouseholdMemberRole: jest.fn(),
    removeHouseholdMember: jest.fn(),
    leaveHousehold: jest.fn(),
    deleteHousehold: jest.fn(),
    addShoppingListItem: jest.fn(),
    reAddShoppingListItem: jest.fn(),
    shoppingListItem: jest.fn(),
    updateShoppingListItem: jest.fn(),
    clearShoppingList: jest.fn(),
    clearPurchasedShoppingItems: jest.fn(),
    deleteShoppingListItem: jest.fn(),
    catalogUnits: jest.fn(),
    catalogCategories: jest.fn(),
    catalogStores: jest.fn(),
    catalogItems: jest.fn(),
    catalogItem: jest.fn(),
    createCatalogItem: jest.fn(),
    updateCatalogItem: jest.fn(),
    updateRecipe: jest.fn(),
    deleteCatalogItem: jest.fn(),
    createCatalogCategory: jest.fn(),
    updateCatalogCategory: jest.fn(),
    deleteCatalogCategory: jest.fn(),
    createStoreSection: jest.fn(),
    createCatalogStore: jest.fn(),
    updateCatalogStore: jest.fn(),
    deleteCatalogStore: jest.fn(),
    createCatalogShoppingUnit: jest.fn(),
    updateCatalogShoppingUnit: jest.fn(),
    deleteCatalogShoppingUnit: jest.fn(),
  },
}));
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: () => 'mealplanner:///',
}));
jest.mock('expo-symbols', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: Record<string, unknown>) => React.createElement(View, props) };
});

type NavigationState = {
  type?: string;
  index?: number;
  routeNames?: string[];
  routes?: { name: string; state?: NavigationState }[];
};

function findTabState(state?: NavigationState): NavigationState | undefined {
  if (state?.type === 'tab') return state;
  for (const route of state?.routes ?? []) {
    const found = findTabState(route.state);
    if (found) return found;
  }
  return undefined;
}

async function navigateTo(renderResult: { getPathname: () => string }, path: string) {
  await act(async () => {
    router.navigate(path as Href);
    await jest.runOnlyPendingTimersAsync();
  });
  expect(renderResult.getPathname()).toBe(path);
}

function CompleteOnboarding() {
  return createElement(Button, {
    title: 'Finish onboarding',
    onPress: () => {
      mockSetDestination?.('app');
      // Return through the real root dispatcher after onboarding state changes.
      const expoRouter = jest.requireActual<typeof import('expo-router')>('expo-router');
      expoRouter.router.replace('/');
    },
  });
}

function SignInAgainFixture() {
  return createElement(Button, {
    title: 'Sign in again',
    onPress: () => {
      mockSetSignedIn?.(true);
      mockSetDestination?.('app');
      const expoRouter = jest.requireActual<typeof import('expo-router')>('expo-router');
      expoRouter.router.replace('/');
    },
  });
}

function ShoppingDetailsFixture() {
  return createElement(Text, null, 'Shopping details fixture');
}

function ResetTabsFixture() {
  const resetToStartup = useResetToHouseholdStartup();
  return createElement(Button, {
    title: 'Reset to Plan',
    onPress: resetToStartup,
  });
}

function shoppingListResponse(): { shopping_list: ShoppingList } {
  return { shopping_list: { id: 'list-a', household_id: 'household-a', items: [] } };
}

function shoppingRow(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'shopping-milk', catalog_item_id: 'item-1', catalog_item_type: 'food',
    name: 'Milk', amount: '1', is_checked: false, checked_at: null,
    checked_by_user_id: null, created_by_user_id: 'user-a', created_at: '2026-10-09T12:00:00Z',
    ...overrides,
  };
}

describe('signed-in startup routing', () => {
  beforeEach(() => {
    mockTabBadge = null;
    jest.resetAllMocks();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => key === 'meal-planner:appearance:v1' ? JSON.stringify({ version: 1, themeId: 'system', chooserSeenVersion: 1 }) : null);
    jest.mocked(AsyncStorage.setItem).mockResolvedValue();
    mockInitialDestination = 'app';
    mockInitialSignedIn = true;
    mockInitialRole = 'owner';
    mockInitialHouseholdId = 'household-a';
    mockHouseholds = [
      { id: 'household-a', name: 'Home', role: 'owner', time_zone: 'UTC' },
      { id: 'household-b', name: 'Cabin', role: 'member', time_zone: 'America/Phoenix' },
    ];
    mockSetSignedIn = undefined;
    mockSetClerkIdentity = undefined;
    mockSetDestination = undefined;
    mockSetSelectedHouseholdId = undefined;
    mockSelectionOverride = null;
    mockSelectCalls = [];
    mockRefreshResults = [];
    useActualRootStartup = false;
    jest.mocked(api.shoppingList).mockResolvedValue(shoppingListResponse());
    jest.mocked(api.mealPlan).mockResolvedValue({ time_zone: 'UTC', local_today: '2026-10-05', week_start: '2026-10-05', week_end: '2026-10-11', week_offset: 0, entries: [] });
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [] });
    jest.mocked(api.catalogItem).mockResolvedValue({ item: catalogItem() });
    jest.mocked(api.catalogUnits).mockResolvedValue({ shopping_units: { built_in: [], household: [] }, recipe_measurement_units: [] });
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [] });
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [] });
    jest.mocked(api.householdMembers).mockResolvedValue({ members: [] });
    jest.mocked(api.householdInvitations).mockResolvedValue({ invitations: [] });
    jest.mocked(api.householdMember).mockResolvedValue({ member: {
      membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
      role: 'member', joined_at: '2026-09-01T00:00:00Z', is_self: false,
    } });
  });
  afterEach(() => { jest.restoreAllMocks(); });

  it('loads the badge on Plan before Shopping mounts and shares rapid checkbox changes with the tab', async () => {
    const rows = [shoppingRow(), shoppingRow({ id: 'soap', name: 'Soap', catalog_item_id: 'soap', catalog_item_type: 'household' }), shoppingRow({ id: 'checked', name: 'Bread', is_checked: true })];
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { ...shoppingListResponse().shopping_list, items: rows } });
    jest.mocked(api.updateShoppingListItem).mockImplementation(async (_token, _home, id, values) => ({ item: { ...rows.find((row) => row.id === id)!, ...values } }));
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/plan' });
    await waitFor(() => expect(shoppingTabLabel()).toBe('Shopping, 2 items to buy'));
    expect(rendered.getPathname()).toBe('/plan');
    expect(jest.mocked(api.shoppingList)).toHaveBeenCalledTimes(1);
    await act(async () => { router.navigate('/shopping' as Href); });
    await screen.findByRole('checkbox', { name: 'Mark Milk purchased' });
    expect(jest.mocked(api.shoppingList)).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Milk purchased' }));
    await waitFor(() => expect(shoppingTabLabel()).toBe('Shopping, 1 item to buy'));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Soap purchased' }));
    await waitFor(() => expect(shoppingTabLabel()).toBe('Shopping, 0 items to buy'));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Milk not purchased' }));
    await waitFor(() => expect(shoppingTabLabel()).toBe('Shopping, 1 item to buy'));
  });

  it('does not fetch Shopping data from a signed-out route', async () => {
    mockInitialSignedIn = false; mockInitialDestination = 'signed-out';
    await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/welcome' });
    await act(async () => {});
    expect(jest.mocked(api.shoppingList)).not.toHaveBeenCalled();
  });


  it.each([
    '/profile/my-account', '/profile/my-households', '/profile/my-households/create',
    '/profile/my-households/household-a', '/profile/my-households/household-a/edit',
    '/profile/my-households/household-a/members/membership-b',
    '/profile/my-households/household-a/invitations', '/profile/my-households/household-a/archived-recipes',
    '/catalog/manage', '/catalog/add', '/catalog/item/food-1',
    '/catalog/choices/category', '/catalog/choices/store', '/catalog/choices/shopping-unit',
  ])('reserves the native bottom bar on the pushed page %s without double top padding', async (path) => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const result = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(result, path);
    // Native tab roots stay mounted in this router fixture. Only the pushed
    // page should reserve bottom chrome without also owning the top inset.
    const pages = screen.getAllByTestId('screen').filter((candidate) => candidate.parent?.props.edges?.top === false);
    expect(pages).toHaveLength(1);
    const page = pages[0];
    expect(page.parent?.props.edges).toEqual({ top: false, right: true, bottom: true, left: true });
    expect(page.props.contentInsetAdjustmentBehavior).toBe('never');
  });

  it.each(['/catalog/add', '/shopping/catalog-item'])('hides empty Household More details on %s and preserves the Food fields', async (path) => {
    const result = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(result, path);
    await fireEvent.press(await screen.findByRole('button', { name: 'More details' }));
    expect(screen.getByRole('button', { name: 'Default unit for recipes (optional): Not selected' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Preserved item name');
    await fireEvent.press(screen.getByRole('radio', { name: 'Household' }));
    expect(screen.queryByRole('button', { name: 'More details' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Default unit for recipes (optional): Not selected' })).toBeNull();
    expect(screen.getByLabelText('Item name').props.value).toBe('Preserved item name');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    expect(screen.getByRole('button', { name: 'More details' })).toBeTruthy();
  });

  it.each([
    { code: 'cup', label: 'Cup', dimension: 'volume' },
    { code: 'pound', label: 'Pound', dimension: 'mass' },
    { code: 'dozen', label: 'Dozen', dimension: 'count' },
  ] as const)('chooses $label directly from the complete recipe-unit list and saves its matching type', async (unit) => {
    jest.mocked(api.catalogUnits).mockResolvedValue(recipeUnits);
    jest.mocked(api.createCatalogItem).mockResolvedValue({ item: catalogItem({ recipe_measurement_dimension: unit.dimension, recipe_measurement_unit_code: unit.code, recipe_measurement_unit_label: unit.label }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(rendered, '/catalog/add');
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Family ingredient');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'More details' }));
    expect(screen.queryByRole('button', { name: 'Recipe measurement: Not selected' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Base unit for recipes: Not selected' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Default unit for recipes (optional): Not selected' }));
    for (const available of recipeUnits.recipe_measurement_units) expect(screen.getByRole('button', { name: available.label })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bag' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use custom unit' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search Default unit for recipes (optional)'), unit.label);
    await fireEvent.press(screen.getByRole('button', { name: unit.label }));
    expect(rendered.getPathname()).toBe('/catalog/add');
    expect(screen.getByRole('button', { name: `Default unit for recipes (optional): ${unit.label}` })).toBeTruthy();
    expect(screen.getByLabelText('Item name').props.value).toBe('Family ingredient');
    await fireEvent.press(screen.getByRole('button', { name: 'Add to catalog' }));
    await waitFor(() => expect(api.createCatalogItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', expect.objectContaining({
      name: 'Family ingredient', recipe_measurement_dimension: unit.dimension, recipe_measurement_unit_code: unit.code,
      shopping_unit_code: null, custom_shopping_unit_id: null, preferred_store_id: null,
    })));
  });

  it.each(['unchanged', 'cancel', 'replace', 'clear'] as const)('preserves existing shopping preferences when its recipe default is %s', async (action) => {
    const original = catalogItem({ shopping_unit_code: 'bag', shopping_unit_label: 'Bag', preferred_store_id: 'market', preferred_store_name: 'Market', recipe_measurement_dimension: 'volume', recipe_measurement_unit_code: 'cup', recipe_measurement_unit_label: 'Cup' });
    let savedItem = original;
    jest.mocked(api.catalogUnits).mockResolvedValue(recipeUnits);
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [{ id: 'market', name: 'Market', created_at: '', updated_at: '' }] });
    jest.mocked(api.catalogItem).mockImplementation(async () => ({ item: savedItem }));
    jest.mocked(api.updateCatalogItem).mockImplementation(async (_token, _householdId, _id, values) => {
      savedItem = { ...original, ...values, recipe_measurement_unit_label: recipeUnits.recipe_measurement_units.find((unit) => unit.code === values.recipe_measurement_unit_code)?.label ?? null };
      return { item: savedItem };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(rendered, '/catalog/item/item-1/edit');
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await fireEvent.press(screen.getByRole('button', { name: 'More details' }));
    const selector = screen.getByRole('button', { name: 'Default unit for recipes (optional): Cup' });
    if (action !== 'unchanged') {
      await fireEvent.press(selector);
      expect(screen.getByRole('button', { name: 'Pound' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Dozen' })).toBeTruthy();
      if (action === 'cancel') await fireEvent.press(screen.getByRole('button', { name: 'Close Default unit for recipes (optional) choices' }));
      else await fireEvent.press(screen.getByRole('button', { name: action === 'replace' ? 'Pound' : 'No default unit' }));
    }
    const code = action === 'replace' ? 'pound' : action === 'clear' ? null : 'cup';
    const dimension = action === 'replace' ? 'mass' : action === 'clear' ? null : 'volume';
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.updateCatalogItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', expect.objectContaining({
      recipe_measurement_dimension: dimension, recipe_measurement_unit_code: code,
      shopping_unit_code: 'bag', preferred_store_id: 'market', name: 'Milk',
    })));
    expect(api.updateRecipe).not.toHaveBeenCalled();
    await waitFor(() => expect(rendered.getPathname()).not.toBe('/catalog/item/item-1/edit'));
    await navigateTo(rendered, '/catalog/item/item-1/edit');
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await fireEvent.press(screen.getByRole('button', { name: 'More details' }));
    expect(screen.getByRole('button', { name: `Default unit for recipes (optional): ${action === 'clear' ? 'Not selected' : action === 'replace' ? 'Pound' : 'Cup'}` })).toBeTruthy();
  });

  it.each(['dozen', null] as const)('creates Food from Shopping with optional recipe default %s and normal shopping defaults', async (code) => {
    const savedItem = catalogItem({ name: 'Family Food', recipe_measurement_dimension: code ? 'count' : null, recipe_measurement_unit_code: code, recipe_measurement_unit_label: code ? 'Dozen' : null });
    jest.mocked(api.catalogUnits).mockResolvedValue(recipeUnits);
    jest.mocked(api.createCatalogItem).mockResolvedValue({ item: savedItem });
    jest.mocked(api.addShoppingListItem).mockResolvedValue({ item: shoppingRow({ name: 'Family Food' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.changeText(await screen.findByLabelText('Search Catalog'), 'Family Food');
    await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'More details' }));
    if (code) {
      await fireEvent.press(screen.getByRole('button', { name: 'Default unit for recipes (optional): Not selected' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Dozen' }));
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Create & add to Shopping' }));
    await waitFor(() => expect(api.createCatalogItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', expect.objectContaining({
      name: 'Family Food', recipe_measurement_dimension: code ? 'count' : null, recipe_measurement_unit_code: code,
      shopping_unit_code: null, custom_shopping_unit_id: null, preferred_store_id: null,
    })));
    await waitFor(() => expect(api.addShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', { amount: '1' }));
  });

  it('clears purchased items through the real Shopping route and retains needed items', async () => {
    const needed = shoppingRow();
    const purchased = shoppingRow({ id: 'shopping-bread', catalog_item_id: 'bread', name: 'Bread', is_checked: true });
    jest.mocked(api.shoppingList).mockResolvedValueOnce({ shopping_list: { ...shoppingListResponse().shopping_list, items: [needed, purchased] } })
      .mockResolvedValue({ shopping_list: { ...shoppingListResponse().shopping_list, items: [needed] } });
    jest.mocked(api.clearPurchasedShoppingItems).mockResolvedValue({ removed_count: 1, removed_item_ids: [purchased.id] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find((button) => button.style === 'destructive')?.onPress?.(); });
    await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Bread');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear purchased items' }));
    await screen.findByText('1 purchased item removed.');
    expect(screen.getByRole('checkbox', { name: 'Mark Milk purchased' })).toBeTruthy();
    expect(screen.queryByText('Bread')).toBeNull();
    expect(api.clearPurchasedShoppingItems).toHaveBeenCalledWith(expect.any(Function), 'household-a');
    expect(api.clearShoppingList).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('keeps an existing recipe default protected through a failed metadata load and retry', async () => {
    jest.mocked(api.catalogItem).mockResolvedValue({ item: catalogItem({ recipe_measurement_dimension: 'volume', recipe_measurement_unit_code: 'cup', recipe_measurement_unit_label: 'Cup' }) });
    jest.mocked(api.catalogUnits).mockResolvedValue(recipeUnits);
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(rendered, '/catalog');
    await waitFor(() => expect(screen.queryByLabelText('Loading catalog')).toBeNull());
    // Fail the edit form's request, not the Catalog tab's initial background load.
    jest.mocked(api.catalogUnits).mockRejectedValueOnce(new Error('Offline'));
    await navigateTo(rendered, '/catalog/item/item-1/edit');
    await screen.findByRole('button', { name: 'Retry loading item' });
    await fireEvent.press(screen.getByRole('button', { name: 'More details' }));
    expect(screen.getByRole('button', { name: 'Default unit for recipes (optional): Not selected' }).props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState?.disabled).toBe(true);
    expect(api.updateCatalogItem).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry loading item' }));
    expect(await screen.findByRole('button', { name: 'Default unit for recipes (optional): Cup' })).toBeTruthy();
  });

  it('redirects a cold signed-in launch to the usable Plan tab', async () => {
    useActualRootStartup = true;
    const renderResult = await renderRouter(
      `${process.cwd()}/src/app`,
      { initialUrl: '/' },
    );
    await renderResult;

    expect(await screen.findByText('Plan')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/plan');
    const tabs = findTabState(renderResult.getRouterState() as NavigationState);
    expect(tabs?.routeNames).toEqual(['plan', 'recipes', 'shopping', 'catalog', 'profile']);
    expect(tabs?.index).toBe(0);
    expect(tabs?.routes?.[tabs.index ?? -1]?.name).toBe('plan');
    // SDK 58 seeds lazy tab routes only as needed; the focused tab still owns
    // its stack and all five tabs remain declared in the expected order.
    expect(tabs?.routes?.[tabs.index ?? -1]?.state?.type).toBe('stack');
  });

  it('returns from household onboarding to the centralized Plan destination', async () => {
    useActualRootStartup = true;
    mockInitialDestination = 'create-or-join';
    const renderResult = await renderRouter(
      {
        appDir: `${process.cwd()}/src/app`,
        overrides: { '(onboarding)/index': CompleteOnboarding },
      },
      { initialUrl: '/' },
    );
    await renderResult;

    await fireEvent.press(screen.getByText('Finish onboarding'));
    expect(await screen.findByText('Plan')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/plan');
  });

  it('keeps signed-out routing outside the signed-in tab navigator', async () => {
    mockInitialSignedIn = false;
    mockInitialDestination = 'signed-out';
    const renderResult = await renderRouter(
      {
        appDir: `${process.cwd()}/src/app`,
        overrides: { '(auth)/sign-in': () => createElement(Button, { title: 'Sign in' }) },
      },
      { initialUrl: '/' },
    );
    await renderResult;
    expect(await screen.findByText('Sign in')).toBeTruthy();
    expect(screen.queryByText('Shopping')).toBeNull();
    // Protected routes remain registered in SDK 58. Test denied access rather
    // than depending on their removal from the internal route-name list.
    await act(async () => { router.navigate('/shopping'); });
    expect(renderResult.getPathname()).toBe('/sign-in');
    expect(screen.queryByText('Shopping')).toBeNull();
    expect(api.shoppingList).not.toHaveBeenCalled();
  });

  it('routes an already-signed-in nameless account to profile completion without sign-out', async () => {
    mockInitialDestination = 'complete-profile';
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;

    expect(await screen.findByText('Choose your display name')).toBeTruthy();
    expect(screen.getByLabelText('Display name')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/complete-profile');
    expect(screen.queryByText('Sign in')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('removes signed-in screens after Profile sign-out and starts fresh after sign-in', async () => {
    const renderResult = await renderRouter(
      {
        appDir: `${process.cwd()}/src/app`,
        overrides: { '(auth)/sign-in': SignInAgainFixture },
      },
      { initialUrl: '/' },
    );
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-account');
    await screen.findByText('Account information');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Sign in again')).toBeTruthy();
    expect(screen.queryByText('Account information')).toBeNull();
    if (renderResult.getPathname() !== '/sign-in') {
      // The groups are protected even if the auth route's canonical path omits its group name.
      expect(renderResult.getPathname()).toMatch(/sign-in/);
    }
    if (router.canGoBack()) {
      await act(async () => {
        router.back();
        await jest.runOnlyPendingTimersAsync();
      });
      expect(screen.queryByText('Shopping')).toBeNull();
      expect(screen.queryByText('Account information')).toBeNull();
    }

    await fireEvent.press(screen.getByText('Sign in again'));
    expect(await screen.findByText('Plan')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/plan');
  });

  it('preserves the loaded shared list and reconciles it on returning to the Shopping tab', async () => {
    const apples = {
      id: 'item-apples', name: 'Apples', is_checked: false, checked_at: null,
      checked_by_user_id: null, created_by_user_id: 'user-1', created_at: '2026-09-01T00:00:00Z',
    };
    jest.mocked(api.shoppingList).mockResolvedValue({
      shopping_list: { id: 'list-a', household_id: 'household-a', items: [apples] },
    });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Apples');
    expect(api.shoppingList).toHaveBeenCalledTimes(1);

    for (const tab of ['plan', 'recipes', 'catalog', 'profile', 'shopping']) {
      await navigateTo(renderResult, `/${tab}`);
    }

    expect(screen.getByText('Apples')).toBeTruthy();
    expect(api.shoppingList).toHaveBeenCalledTimes(2);
  });

  it('allows group collapse during search and preserves separate choices through edit and tab return', async () => {
    let rows = [shoppingRow({ category_id: 'd', category_name: 'Dairy' }), shoppingRow({ id: 'eggs', name: 'Eggs', category_id: 'd', category_name: 'Dairy', is_checked: true })];
    jest.mocked(api.shoppingList).mockImplementation(async () => ({ shopping_list: { ...shoppingListResponse().shopping_list, items: [...rows] } }));
    jest.mocked(api.shoppingListItem).mockImplementation(async (_token, _household, id) => ({ item: rows.find((row) => row.id === id)! }));
    jest.mocked(api.updateShoppingListItem).mockImplementation(async (_token, _household, id, values) => {
      rows = rows.map((row) => row.id === id ? { ...row, ...values } : row);
      return { item: rows.find((row) => row.id === id)! };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Recently added' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Category' }));
    const neededToggle = () => within(screen.getByTestId('shopping-group-needed-category:d')).getByRole('button', { name: 'Dairy, 1 item' });
    await fireEvent.press(neededToggle());
    expect(screen.queryByRole('button', { name: 'Edit Milk' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'milk');
    expect(screen.getByRole('button', { name: 'Edit Milk' })).toBeTruthy();
    await fireEvent.press(neededToggle());
    expect(screen.queryByRole('button', { name: 'Edit Milk' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'mi');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled());
    await fireEvent.changeText(screen.getByLabelText('Amount'), '3');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    await fireEvent.press(neededToggle());
    await navigateTo(rendered, '/recipes');
    await navigateTo(rendered, '/shopping');
    expect(neededToggle().props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(neededToggle().props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(neededToggle());
    await fireEvent.press(within(screen.getByTestId('shopping-group-purchased-category:d')).getByRole('button', { name: 'Dairy, 1 item' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Milk purchased' }));
    await screen.findByRole('button', { name: 'Dairy, 2 items' });
    expect(screen.getByRole('button', { name: 'Dairy, 2 items' }).props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByRole('button', { name: 'Edit Milk' })).toBeNull();
    expect(rows.find((row) => row.id === 'shopping-milk')).toEqual(expect.objectContaining({ amount: '3', is_checked: true }));
  });

  it('groups actual Shopping routes through checkoff, Store editing, category refresh and hidden purchased cleanup', async () => {
    let rows = [
      shoppingRow({ category_id: 'dairy', category_name: 'Dairy', category_emoji: '🥛', amount: '2', shopping_unit_code: 'bag', unit_kind: 'built_in', unit_label: 'Bag', store_id: 'market', store_name: 'Market', catalog_preferred_store_id: 'warehouse' }),
      shoppingRow({ id: 'oats', catalog_item_id: 'oats-catalog', name: 'Oats', category_id: 'pantry', category_name: 'Pantry', store_id: 'warehouse', store_name: 'Warehouse' }),
      shoppingRow({ id: 'eggs', catalog_item_id: 'eggs-catalog', name: 'Eggs', category_id: 'dairy', category_name: 'Dairy', is_checked: true, store_id: 'market', store_name: 'Market' }),
    ];
    jest.mocked(api.shoppingList).mockImplementation(async () => ({ shopping_list: { ...shoppingListResponse().shopping_list, items: [...rows] } }));
    jest.mocked(api.shoppingListItem).mockImplementation(async (_token, _household, id) => ({ item: rows.find((row) => row.id === id)! }));
    jest.mocked(api.catalogUnits).mockResolvedValue({ shopping_units: { built_in: [{ code: 'bag', label: 'Bag' }], household: [] }, recipe_measurement_units: [] });
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: ['Market', 'Warehouse'].map((name) => ({ id: name.toLowerCase(), name, created_at: '', updated_at: '' })) });
    jest.mocked(api.updateShoppingListItem).mockImplementation(async (_token, _household, id, values) => {
      rows = rows.map((row) => row.id !== id ? row : {
        ...row, ...values,
        store_name: values.store_id === undefined ? row.store_name : values.store_id === 'warehouse' ? 'Warehouse' : values.store_id === 'market' ? 'Market' : null,
      });
      return { item: rows.find((row) => row.id === id)! };
    });
    jest.mocked(api.clearPurchasedShoppingItems).mockImplementation(async () => {
      const ids = rows.filter((row) => row.is_checked).map((row) => row.id);
      rows = rows.filter((row) => !row.is_checked);
      return { removed_count: ids.length, removed_item_ids: ids };
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => { buttons?.find((button) => button.style === 'destructive')?.onPress?.(); });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Recently added' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Category' }));
    await screen.findByRole('button', { name: 'Pantry, 1 item' });
    expect(within(screen.getByTestId('shopping-group-needed-category:dairy')).getByRole('button', { name: 'Edit Milk' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Milk purchased' }));
    await screen.findByRole('button', { name: 'Dairy, 2 items' });
    expect(screen.queryByTestId('shopping-group-needed-category:dairy')).toBeNull();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Milk not purchased' }));
    await screen.findByTestId('shopping-group-needed-category:dairy');
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Category' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Store' }));
    await screen.findByTestId('shopping-group-needed-store:market');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk' }));
    await fireEvent.press(await screen.findByLabelText('Store (optional): Market'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Warehouse' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    await screen.findByRole('button', { name: 'Warehouse, 2 items' });
    expect(screen.queryByTestId('shopping-group-needed-store:market')).toBeNull();
    expect(rows.find((row) => row.id === 'shopping-milk')).toEqual(expect.objectContaining({ amount: '2', shopping_unit_code: 'bag', store_id: 'warehouse', is_checked: false }));
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Store' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Category' }));
    rows = rows.map((row) => row.category_id === 'dairy' ? { ...row, category_name: 'Chilled' } : row);
    await act(async () => within(screen.getByTestId('screen-inline-keyboard-area')).getByTestId('screen').props.refreshControl.props.onRefresh());
    await screen.findByRole('button', { name: 'Chilled, 1 item' });
    expect(screen.queryByText('Dairy')).toBeNull();
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear purchased items' }));
    await screen.findByText('1 purchased item removed.');
    expect(api.clearPurchasedShoppingItems).toHaveBeenCalledWith(expect.any(Function), 'household-a');
    expect(api.clearShoppingList).not.toHaveBeenCalled();
    expect(rows.map((row) => row.id)).toEqual(['shopping-milk', 'oats']);
    expect(screen.getByRole('button', { name: 'Chilled, 1 item' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort: Category' })).toBeTruthy();
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('milk');
    alert.mockRestore();
  });

  it('keeps Shopping search across tabs, Details cancel/save and nested Store selection', async () => {
    let current = shoppingRow();
    jest.mocked(api.shoppingList).mockImplementation(async () => ({ shopping_list: { ...shoppingListResponse().shopping_list, items: [current] } }));
    jest.mocked(api.shoppingListItem).mockImplementation(async () => ({ item: current }));
    jest.mocked(api.updateShoppingListItem).mockImplementation(async (_token, _household, _id, values) => {
      current = { ...current, amount: values.amount ?? null };
      return { item: current };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Milk');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'mi');
    expect(api.shoppingList).toHaveBeenCalledTimes(1);
    await navigateTo(rendered, '/recipes');
    await navigateTo(rendered, '/shopping');
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk' }));
    await screen.findByRole('button', { name: 'Save changes' });
    await fireEvent.changeText(screen.getByLabelText('Amount'), '2');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    expect(api.updateShoppingListItem).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled());
    await fireEvent.changeText(screen.getByLabelText('Amount'), '3');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    await screen.findByText('3');
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    await fireEvent.press(screen.getByRole('button', { name: 'Store: All stores' }));
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'No store' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close Store choices' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    await fireEvent.press(screen.getByRole('button', { name: 'Sort: Recently added' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Name A–Z' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
    expect(screen.getByRole('button', { name: 'Sort: Name A–Z' })).toBeTruthy();
  });

  it('applies WinCo plus unassigned rows together, retaining both groups after cancelling a filter change', async () => {
    const rows = [
      shoppingRow({ id: 'carrots', name: 'Carrots', store_section_id: 'p', store_section_name: 'Produce' }),
      shoppingRow({ id: 'broccoli', name: 'Broccoli', store_id: 'w', store_name: 'WinCo', store_section_id: 'p', store_section_name: 'Produce' }),
      shoppingRow({ id: 'bread', name: 'Bread', store_id: 'c', store_name: 'Costco' }),
    ];
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { ...shoppingListResponse().shopping_list, items: rows } });
    await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Store: All stores' }));
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'WinCo' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'No store' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Sort: Recently added' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Store Section' }));
    expect(await screen.findByRole('button', { name: 'Produce, 2 items' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Bread' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Store: WinCo + No store' }));
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'All stores' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close Store choices' }));
    expect(await screen.findByRole('button', { name: 'Store: WinCo + No store' })).toBeTruthy();
  });

  it('resets Shopping search across household/session changes and ignores an old refresh', async () => {
    const stale = deferred<{ shopping_list: ShoppingList }>();
    let homeReads = 0;
    jest.mocked(api.shoppingList).mockImplementation(async (_token, householdId) => {
      if (householdId === 'household-a') {
        homeReads += 1;
        if (homeReads > 1) return stale.promise;
        return { shopping_list: { ...shoppingListResponse().shopping_list, items: [shoppingRow()] } };
      }
      return { shopping_list: { id: 'list-b', household_id: 'household-b', items: [shoppingRow({ id: 'soap', name: 'Soap', catalog_item_type: 'household' })] } };
    });
    await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await screen.findByText('Milk');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'milk');
    await act(async () => within(screen.getByTestId('screen-inline-keyboard-area')).getByTestId('screen').props.refreshControl.props.onRefresh());
    await act(async () => { mockSetSelectedHouseholdId?.('household-b'); });
    await screen.findByText('Soap');
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'soap');
    await act(async () => { stale.resolve({ shopping_list: { ...shoppingListResponse().shopping_list, items: [shoppingRow({ name: 'Stale milk' })] } }); });
    expect(screen.queryByText('Stale milk')).toBeNull();
    expect(screen.getByText('Soap')).toBeTruthy();
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('soap');
    await act(async () => { mockSetClerkIdentity?.('user-b', 'session-b'); });
    await waitFor(() => expect(screen.getByLabelText('Search or add an item').props.value).toBe(''));
    expect(await screen.findByText('Soap')).toBeTruthy();
  });


  it('quick-adds a Catalog search result without leaving Shopping and keeps server defaults', async () => {
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem({ shopping_unit_code: 'pound', preferred_store_id: 'market' })] });
    jest.mocked(api.addShoppingListItem).mockResolvedValue({ item: shoppingRow({ amount: '1', unit_label: 'Pound', store_name: 'Market', store_id: 'market' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), '  MIL  ');
    await fireEvent.press(await screen.findByRole('button', { name: 'Add Milk from Catalog' }));
    await screen.findByRole('button', { name: 'Edit Milk' });
    expect(rendered.getPathname()).toBe('/shopping');
    expect(api.addShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', { amount: '1' });
    expect(screen.getByText('1 Pound · Market')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add Milk from Catalog' })).toBeNull();
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('  MIL  ');
  });

  it('re-adds a purchased search match with its current amount/unit/store and no duplicate POST', async () => {
    const purchased = shoppingRow({ amount: '2', unit_label: 'Pound', store_name: 'Market', store_id: 'market', is_checked: true });
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [purchased] } });
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem()] });
    jest.mocked(api.reAddShoppingListItem).mockResolvedValue({ item: { ...purchased, is_checked: false } });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByRole('button', { name: 'Edit Milk' });
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Add Milk again' }));
    await screen.findByRole('checkbox', { name: 'Mark Milk purchased' });
    expect(api.reAddShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'shopping-milk');
    expect(api.addShoppingListItem).not.toHaveBeenCalled();
    expect(screen.getByText('2 Pound · Market')).toBeTruthy();
    expect(rendered.getPathname()).toBe('/shopping');
  });

  it('prefills explicit creation from Shopping search and returns with the query and auto-added item', async () => {
    const created = catalogItem({ name: 'Oat milk' });
    let saved = false;
    jest.mocked(api.catalogItems).mockImplementation(async () => ({ items: saved ? [created] : [] }));
    jest.mocked(api.createCatalogItem).mockImplementation(async () => { saved = true; return { item: created }; });
    jest.mocked(api.addShoppingListItem).mockResolvedValue({ item: shoppingRow({ name: 'Oat milk' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), '  Oat milk  ');
    await fireEvent.press(await screen.findByRole('button', { name: 'Create item in Catalog' }));
    expect((await screen.findByLabelText('Item name')).props.value).toBe('Oat milk');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create & add to Shopping' }).props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByRole('button', { name: 'Create & add to Shopping' }));
    await screen.findByRole('button', { name: 'Edit Oat milk' });
    expect(rendered.getPathname()).toBe('/shopping');
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('  Oat milk  ');
    expect(screen.queryByRole('button', { name: 'Add Oat milk from Catalog' })).toBeNull();
    expect(api.addShoppingListItem).toHaveBeenCalledTimes(1);
  });

  it('adds from the Catalog picker in one selection with amount 1 and no preference overrides', async () => {
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem()] });
    jest.mocked(api.addShoppingListItem).mockResolvedValue({ item: shoppingRow() });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'mi');

    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    expect(await screen.findByRole('button', { name: 'Add Milk from Catalog' })).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/shopping/sheet/picker');
    await fireEvent.changeText(screen.getByLabelText('Search Catalog'), 'mil');

    await fireEvent.press(screen.getByRole('button', { name: 'Add Milk from Catalog' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Milk on Shopping' })).toBeTruthy());
    expect(renderResult.getPathname()).toBe('/shopping/sheet/picker');
    expect(screen.getByLabelText('Search Catalog').props.value).toBe('mil');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/shopping'));
    expect(screen.getByRole('button', { name: 'Edit Milk' })).toBeTruthy();
    expect(api.addShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', { amount: '1' });
    expect(api.shoppingList).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('mi');
  });

  it('re-adds a purchased item in place and keeps the multi-add picker and search open', async () => {
    const purchased = shoppingRow({ amount: '2', shopping_unit_code: 'pound', unit_kind: 'built_in', unit_label: 'Pound', store_id: 'market', store_name: 'Market', is_checked: true, checked_at: '2026-10-28T12:00:00Z', checked_by_user_id: 'user-a' });
    const canonical = { ...purchased, is_checked: false, checked_at: null, checked_by_user_id: null };
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem({ shopping_unit_code: 'bag', preferred_store_id: 'new-store' })] });
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [purchased] } });
    jest.mocked(api.reAddShoppingListItem).mockResolvedValue({ item: canonical });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByRole('button', { name: 'Edit Milk' });
    await fireEvent.changeText(screen.getByLabelText('Search or add an item'), 'milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await screen.findByRole('button', { name: 'Add Milk from Catalog' });
    await fireEvent.changeText(screen.getByLabelText('Search Catalog'), 'mil');
    await fireEvent.press(screen.getByRole('button', { name: 'Add Milk from Catalog' }));
    await screen.findByText('Milk added to Shopping');
    expect(rendered.getPathname()).toBe('/shopping/sheet/picker');
    expect(screen.getByLabelText('Search Catalog').props.value).toBe('mil');
    expect(api.reAddShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'shopping-milk');
    expect(api.addShoppingListItem).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByRole('checkbox', { name: 'Mark Milk purchased' })).toBeTruthy();
    expect(screen.getByLabelText('Search or add an item').props.value).toBe('milk');
    expect(screen.getByText('2 Pound · Market')).toBeTruthy();
    expect(api.shoppingList).toHaveBeenCalledTimes(1);
  });

  it('reconciles a remotely deleted entry and retries from the same still-open picker', async () => {
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem()] });
    jest.mocked(api.shoppingList)
      .mockResolvedValueOnce({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow({ is_checked: true })] } })
      .mockResolvedValue(shoppingListResponse());
    jest.mocked(api.reAddShoppingListItem).mockRejectedValueOnce(new ApiError(404, 'Missing'));
    jest.mocked(api.addShoppingListItem).mockResolvedValueOnce({ item: shoppingRow({ id: 'replacement-milk' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByRole('button', { name: 'Edit Milk' });
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Add Milk from Catalog' }));
    await screen.findByText('This item changed or was removed on another device. Refresh the list and try again.');
    expect(screen.queryByText('Milk added to Shopping')).toBeNull();
    expect(rendered.getPathname()).toBe('/shopping/sheet/picker');
    await fireEvent.press(screen.getByRole('button', { name: 'Add Milk from Catalog' }));
    await screen.findByText('Milk added to Shopping');
    expect(api.reAddShoppingListItem).toHaveBeenCalledTimes(1);
    expect(api.addShoppingListItem).toHaveBeenCalledTimes(1);
    expect(api.shoppingList).toHaveBeenCalledTimes(2);
  });

  it('retains purchased status when ordinarily saving Shopping details', async () => {
    const purchased = shoppingRow({ is_checked: true });
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [purchased] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: purchased });
    jest.mocked(api.updateShoppingListItem).mockResolvedValue({ item: purchased });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.updateShoppingListItem).toHaveBeenCalledTimes(1));
    expect(jest.mocked(api.updateShoppingListItem).mock.calls[0][3]).not.toHaveProperty('is_checked');
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.getByRole('checkbox', { name: 'Mark Milk not purchased' })).toBeTruthy();
  });

  it('creates a Catalog item from the picker header and quick-adds it on return', async () => {
    jest.mocked(api.createCatalogItem).mockResolvedValue({ item: catalogItem({ name: 'Oat milk' }) });
    jest.mocked(api.addShoppingListItem).mockResolvedValue({ item: shoppingRow({ name: 'Oat milk' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
    expect(await screen.findByLabelText('Item name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Oat milk');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create & add to Shopping' }).props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByRole('button', { name: 'Create & add to Shopping' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    await waitFor(() => expect(api.addShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', { amount: '1' }));
    expect(screen.getByRole('button', { name: 'Edit Oat milk' })).toBeTruthy();
  });

  it('keeps a mixed-fraction Shopping draft while creating and selecting a household unit', async () => {
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow()] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: shoppingRow() });
    let unitCreated = false;
    jest.mocked(api.catalogUnits).mockImplementation(async () => ({
      shopping_units: { built_in: [], household: unitCreated ? [{ id: 'crate-id', label: 'Crate' }] : [] },
      recipe_measurement_units: [],
    }));
    jest.mocked(api.createCatalogShoppingUnit).mockImplementation(async () => {
      unitCreated = true;
      return { unit: { id: 'crate-id', name: 'Crate', created_at: '', updated_at: '' } };
    });
    jest.mocked(api.updateShoppingListItem).mockResolvedValue({ item: shoppingRow({ amount: '2.666667' }) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await screen.findByRole('button', { name: 'Save changes' });
    await fireEvent.changeText(screen.getByLabelText('Amount'), '2 2/3');
    expect(screen.getByLabelText('Amount').props.keyboardType).not.toBe('decimal-pad');
    await fireEvent.changeText(screen.getByLabelText('Amount'), '2/0');
    expect(screen.getByText('Enter an amount greater than zero.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Amount'), '2 2/3');

    await waitFor(() => expect(screen.getByLabelText('Unit: Not selected').props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText('Unit: Not selected'));
    expect(await screen.findByRole('button', { name: 'Add unit' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search Unit'), '  Crate  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Add unit' }));
    expect((await screen.findByLabelText('shopping unit name')).props.value).toBe('Crate');
    expect(rendered.getPathname()).toBe('/shopping/choices/shopping-unit/create');
    await fireEvent.changeText(screen.getByLabelText('shopping unit name'), 'Crate');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/details'));
    expect(await screen.findByLabelText('Unit: Crate')).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('2 2/3');

    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.updateShoppingListItem).toHaveBeenCalledWith(
      expect.any(Function), 'household-a', 'shopping-milk', expect.objectContaining({ amount: '2 2/3', custom_shopping_unit_id: 'crate-id' }),
    ));
    expect(api.updateCatalogItem).not.toHaveBeenCalled();
  });

  it('keeps the Shopping amount when editing its Catalog item and exposes store management', async () => {
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow()] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: shoppingRow() });
    let savedCatalog = catalogItem();
    jest.mocked(api.catalogItem).mockImplementation(async () => ({ item: savedCatalog }));
    jest.mocked(api.updateCatalogItem).mockImplementation(async (_token, _household, _itemId, payload) => {
      savedCatalog = catalogItem({ name: payload.name });
      return { item: savedCatalog };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await screen.findByRole('button', { name: 'Save changes' });
    await fireEvent.changeText(screen.getByLabelText('Amount'), '1/2');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk in Catalog' }));
    expect(await screen.findByLabelText('Item name')).toBeTruthy();
    expect(rendered.getPathname()).toBe('/shopping/catalog-item/item-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Shopping item' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/details'));
    expect(screen.getByLabelText('Amount').props.value).toBe('1/2');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Milk in Catalog' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/catalog-item/item-1'));
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState?.disabled).toBe(false));
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Oat milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/details'));
    expect(await screen.findByRole('button', { name: 'Edit Oat milk in Catalog' })).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('1/2');
    expect(api.addShoppingListItem).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getByLabelText('Store (optional): Not selected').props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText('Store (optional): Not selected'));
    expect(await screen.findByRole('button', { name: 'Create store' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manage stores' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Manage stores' }));
    expect(await screen.findByLabelText('Search stores')).toBeTruthy();
    expect(rendered.getPathname()).toBe('/shopping/choices/store');
  });

  it('removes one Shopping entry from Edit immediately without a warning', async () => {
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow()] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: shoppingRow() });
    jest.mocked(api.deleteShoppingListItem).mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await screen.findByRole('button', { name: 'Remove from Shopping' });
    await fireEvent.press(screen.getByRole('button', { name: 'Remove from Shopping' }));
    await waitFor(() => expect(api.deleteShoppingListItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'shopping-milk'));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping'));
    expect(screen.queryByRole('button', { name: 'Edit Milk' })).toBeNull();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it.each([
    { kind: 'store', field: 'Preferred store (optional): Not selected', create: 'Create store', manage: 'Manage stores' },
    { kind: 'shopping-unit', field: 'Typical shopping unit (optional): Not selected', create: 'Create shopping unit', manage: 'Manage shopping units' },
    { kind: 'category', field: 'Category: Not selected', create: 'Create category', manage: 'Manage categories' },
  ].flatMap((choice) => (['create', 'manage'] as const).map((mode) => ({ ...choice, mode }))))(
    'returns from Shopping Catalog $kind $mode to its picker before the item draft', async ({ kind, field, create, manage, mode }) => {
      jest.mocked(api.catalogStores).mockResolvedValue({ stores: Array.from({ length: 7 }, (_, index) => ({ id: `store-${index}`, name: `Store ${index}`, created_at: '', updated_at: '' })) });
      jest.mocked(api.catalogCategories).mockResolvedValue({ categories: Array.from({ length: 7 }, (_, index) => ({ id: `category-${index}`, name: `Category ${index}`, item_type: 'food' as const, emoji: null, active_item_count: 0, created_at: '', updated_at: '' })) });
      const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
      await rendered;
      await screen.findByText('Your shared Shopping list is ready for Catalog items.');
      await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
      await fireEvent.changeText(await screen.findByLabelText('Search Catalog'), 'Family item');
      await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
      const name = await screen.findByLabelText('Item name');
      expect(name.props.value).toBe('Family item');
      await fireEvent.changeText(name, 'Edited family draft');
      await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
      await fireEvent.press(screen.getByRole('button', { name: field }));
      const pickerLabel = field.replace(': Not selected', '');
      await fireEvent.changeText(screen.getByLabelText(`Search ${pickerLabel}`), '  Retained query  ');
      await fireEvent.press(await screen.findByRole('button', { name: mode === 'create' ? create : manage }));
      await waitFor(() => expect(rendered.getPathname()).toBe(`/shopping/choices/${kind}${mode === 'create' ? '/create' : ''}`));
      await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
      await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/choice'));
      expect(screen.getByLabelText(`Search ${pickerLabel}`).props.value).toBe('  Retained query  ');
      // Return must reset the pending-navigation guard, not strand the picker.
      if (kind === 'store' && mode === 'create') {
        await fireEvent.press(screen.getByRole('button', { name: create }));
        expect((await screen.findByLabelText('store name')).props.value).toBe('Retained query');
        await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
        await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/choice'));
      }
      await fireEvent.press(screen.getByRole('button', { name: `Close ${pickerLabel} choices` }));
      await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/catalog-item'));
      expect(screen.getByLabelText('Item name').props.value).toBe('Edited family draft');
      expect(api.createCatalogItem).not.toHaveBeenCalled();
      expect(api.createCatalogStore).not.toHaveBeenCalled();
      expect(api.createCatalogShoppingUnit).not.toHaveBeenCalled();
      expect(api.createCatalogCategory).not.toHaveBeenCalled();
    },
  );

  it('backs out of Shopping Store Edit and Create one level at a time to the retained new-item draft', async () => {
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [{ id: 'market', name: 'Market', created_at: '', updated_at: '' }] });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Retained draft');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'Preferred store (optional): Not selected' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage stores' }));
    await fireEvent.press(await screen.findByText('Market'));
    await waitFor(() => expect(screen.getByLabelText('store name').props.value).toBe('Market'));
    await fireEvent.changeText(screen.getByLabelText('store name'), 'Unsaved change');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/choices/store'));
    await fireEvent.press(screen.getByRole('button', { name: 'Create store' }));
    await screen.findByLabelText('store name');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/choices/store'));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/choice'));
    await fireEvent.press(screen.getByRole('button', { name: 'Close Preferred store (optional) choices' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/catalog-item'));
    expect(screen.getByLabelText('Item name').props.value).toBe('Retained draft');
    expect(api.updateCatalogStore).not.toHaveBeenCalled();
    expect(api.createCatalogStore).not.toHaveBeenCalled();
  });

  it('refreshes the retained Shopping Store picker after managing a store and lets the user select it', async () => {
    let store = { id: 'market', name: 'Market', created_at: '', updated_at: '' };
    jest.mocked(api.catalogStores).mockImplementation(async () => ({ stores: [store] }));
    jest.mocked(api.updateCatalogStore).mockImplementation(async (_token, _householdId, _id, name) => {
      store = { ...store, name };
      return { store };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Retained draft');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'Preferred store (optional): Not selected' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage stores' }));
    await fireEvent.press(await screen.findByText('Market'));
    await waitFor(() => expect(screen.getByLabelText('store name').props.value).toBe('Market'));
    await fireEvent.changeText(screen.getByLabelText('store name'), 'Renamed Market');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/choices/store'));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/choice'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Renamed Market' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/catalog-item'));
    expect(screen.getByRole('button', { name: 'Preferred store (optional): Renamed Market' })).toBeTruthy();
    expect(screen.getByLabelText('Item name').props.value).toBe('Retained draft');
  });

  it.each([
    { kind: 'store', field: 'Preferred store (optional): Not selected', action: 'Create store', input: 'store name', selected: 'Preferred store (optional): New choice' },
    { kind: 'store-section', field: 'Store Section (optional): Not selected', action: 'Create section', input: 'store section name', selected: 'Store Section (optional): New choice' },
    { kind: 'shopping-unit', field: 'Typical shopping unit (optional): Not selected', action: 'Create shopping unit', input: 'shopping unit name', selected: 'Typical shopping unit (optional): Household · New choice' },
    { kind: 'category', field: 'Category: Not selected', action: 'Create category', input: 'category name', selected: 'Category: New choice' },
  ])('selects a new Shopping Catalog $kind and closes Create plus its picker on Save', async ({ kind, field, action, input, selected }) => {
    const choice = { id: 'new-choice', name: 'New choice', created_at: '', updated_at: '' };
    let created = false;
    jest.mocked(api.createCatalogStore).mockImplementation(async () => { created = true; return { store: choice }; });
    jest.mocked(api.createCatalogShoppingUnit).mockImplementation(async () => { created = true; return { unit: choice }; });
    const category = { ...choice, item_type: 'food' as const, emoji: null, active_item_count: 0 };
    jest.mocked(api.createCatalogCategory).mockImplementation(async () => { created = true; return { category }; });
    jest.mocked(api.createStoreSection).mockImplementation(async () => { created = true; return { section: choice }; });
    jest.mocked(api.catalogStores).mockImplementation(async () => ({
      stores: created && kind === 'store' ? [choice] : [], sections: created && kind === 'store-section' ? [choice] : [],
    }));
    jest.mocked(api.catalogCategories).mockImplementation(async () => ({ categories: created && kind === 'category' ? [category] : [] }));
    jest.mocked(api.catalogUnits).mockImplementation(async () => ({ shopping_units: { built_in: [], household: created && kind === 'shopping-unit' ? [{ id: choice.id, label: choice.name }] : [] }, recipe_measurement_units: [] }));
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create Catalog item' }));
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Preserved draft');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: field }));
    await fireEvent.press(screen.getByRole('button', { name: action }));
    await fireEvent.changeText(await screen.findByLabelText(input), choice.name);
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/catalog-item'));
    expect(await screen.findByRole('button', { name: selected })).toBeTruthy();
    expect(screen.getByLabelText('Item name').props.value).toBe('Preserved draft');
    expect(api.createCatalogItem).not.toHaveBeenCalled();
  });

  it('returns to the Shopping entry Unit picker and keeps its search and amount draft', async () => {
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow()] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: shoppingRow() });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await fireEvent.changeText(await screen.findByLabelText('Amount'), '2 2/3');
    await waitFor(() => expect(screen.getByLabelText('Unit: Not selected').props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText('Unit: Not selected'));
    await fireEvent.changeText(screen.getByLabelText('Search Unit'), 'Family crate');
    await fireEvent.press(screen.getByRole('button', { name: 'Add unit' }));
    expect((await screen.findByLabelText('shopping unit name')).props.value).toBe('Family crate');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/choice'));
    expect(screen.getByLabelText('Search Unit').props.value).toBe('Family crate');
    await fireEvent.press(screen.getByRole('button', { name: 'Close Unit choices' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/details'));
    expect(screen.getByLabelText('Amount').props.value).toBe('2 2/3');
    expect(api.createCatalogShoppingUnit).not.toHaveBeenCalled();
  });

  it('creates a store for this Shopping entry without changing the Catalog preferred store', async () => {
    jest.mocked(api.shoppingList).mockResolvedValue({ shopping_list: { id: 'list-a', household_id: 'household-a', items: [shoppingRow()] } });
    jest.mocked(api.shoppingListItem).mockResolvedValue({ item: shoppingRow() });
    let storeCreated = false;
    jest.mocked(api.catalogStores).mockImplementation(async () => ({ stores: storeCreated ? [{ id: 'market-id', name: 'Local Market', created_at: '', updated_at: '' }] : [] }));
    jest.mocked(api.createCatalogStore).mockImplementation(async () => {
      storeCreated = true;
      return { store: { id: 'market-id', name: 'Local Market', created_at: '', updated_at: '' } };
    });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Milk' }));
    await screen.findByRole('button', { name: 'Save changes' });
    await waitFor(() => expect(screen.getByLabelText('Store (optional): Not selected').props.accessibilityState?.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText('Store (optional): Not selected'));
    await fireEvent.changeText(screen.getByLabelText('Search Store (optional)'), '  Local Market  ');
    await fireEvent.press(await screen.findByRole('button', { name: 'Create store' }));
    expect((await screen.findByLabelText('store name')).props.value).toBe('Local Market');
    expect(rendered.getPathname()).toBe('/shopping/choices/store/create');
    await fireEvent.changeText(screen.getByLabelText('store name'), 'Local Market');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(rendered.getPathname()).toBe('/shopping/sheet/details'));
    expect(await screen.findByLabelText('Store (optional): Local Market')).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('1');
    expect(api.updateCatalogItem).not.toHaveBeenCalled();
  });

  it('keeps a pending toggle across tabs and rolls it back when its same-household request fails', async () => {
    const item = {
      id: 'item-1',
      name: 'Eggs',
      is_checked: false,
      checked_at: null,
      checked_by_user_id: null,
      created_by_user_id: 'user-1',
      created_at: '2026-09-01T00:00:00Z',
    };
    let rejectToggle!: (reason: Error) => void;
    const pendingToggle = new Promise<{ item: typeof item }>((_resolve, reject) => { rejectToggle = reject; });
    jest.mocked(api.shoppingList).mockResolvedValue({
      shopping_list: { id: 'list-a', household_id: 'household-a', items: [item] },
    });
    jest.mocked(api.updateShoppingListItem).mockReturnValue(pendingToggle);

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    const checkedControl = await screen.findByRole('checkbox', { name: 'Mark Eggs purchased' });
    await fireEvent.press(checkedControl);
    expect(screen.getByRole('checkbox', { name: 'Mark Eggs not purchased' })).toBeTruthy();

    await navigateTo(renderResult, '/plan');
    await act(async () => {
      rejectToggle(new Error('We couldn’t update that item.'));
      await Promise.resolve();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/plan');
    expect(api.shoppingList).toHaveBeenCalledTimes(1);

    await navigateTo(renderResult, '/shopping');
    expect(await screen.findByText('We couldn’t update that item.')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Mark Eggs purchased' }).props.accessibilityState)
      .toMatchObject({ checked: false, disabled: false });
    expect(api.shoppingList).toHaveBeenCalledTimes(2);
  });

  it('follows Android tab history through several tabs using the real router', async () => {
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');

    await navigateTo(renderResult, '/plan');
    await navigateTo(renderResult, '/profile');
    await navigateTo(renderResult, '/recipes');

    for (const expectedPath of ['/profile', '/plan', '/shopping']) {
      await act(async () => {
        router.back();
        await jest.runOnlyPendingTimersAsync();
      });
      expect(renderResult.getPathname()).toBe(expectedPath);
    }
    expect(api.shoppingList).toHaveBeenCalledTimes(2);
  });

  it('pushes and pops a fixture screen in the Shopping nested stack', async () => {
    const renderResult = await renderRouter(
      {
        appDir: `${process.cwd()}/src/app`,
        overrides: { '(app)/(tabs)/shopping/details': ShoppingDetailsFixture },
      },
      { initialUrl: '/' },
    );
    await renderResult;
    await screen.findByText('Shopping');

    await act(async () => {
      router.push('/shopping/details' as Href);
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/shopping/details');
    expect(screen.getByText('Shopping details fixture')).toBeTruthy();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/shopping');
    expect(screen.getByText('Shopping')).toBeTruthy();
  });

  it('resets nested Profile household history before returning to the startup tab', async () => {
    const renderResult = await renderRouter(
      {
        appDir: `${process.cwd()}/src/app`,
        overrides: {
          '(app)/(tabs)/profile/reset-fixture': ResetTabsFixture,
          '(app)/(tabs)/profile/secret-fixture': () => createElement(Text, null, 'Old household secret'),
        },
      },
      { initialUrl: '/' },
    );
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/secret-fixture');
    expect(screen.getByText('Old household secret')).toBeTruthy();
    await navigateTo(renderResult, '/profile/reset-fixture');

    await fireEvent.press(screen.getByText('Reset to Plan'));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/plan'));
    await navigateTo(renderResult, '/profile');
    expect(screen.getByText('Current household')).toBeTruthy();
    expect(screen.queryByText('Old household secret')).toBeNull();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/plan');
    expect(screen.queryByText('Old household secret')).toBeNull();
  });

  it('explicitly switches from a household detail and clears its prior Invitations history', async () => {
    mockInitialHouseholdId = 'household-b';
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile');
    await fireEvent.press(screen.getByRole('button', { name: 'My households' }));
    await screen.findByText('My households');
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    await screen.findByText('UTC');
    expect(screen.getByText('owner')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Switch to this household' })).toBeTruthy();
    expect(mockSelectCalls).toEqual([]);

    jest.mocked(api.createInvitation).mockResolvedValue({
      invitation: { id: 'invitation-1', expires_at: '2026-10-01T12:00:00Z', code: 'profile-route-code' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Invitations' }));
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a/invitations');
    await fireEvent.changeText(screen.getByLabelText('Recipient email'), 'friend@example.test');
    await fireEvent.press(screen.getByRole('button', { name: 'Create invitation' }));
    await screen.findByText(/Invitation for friend@example\.test/u);
    expect(api.createInvitation).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'friend@example.test');

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households/household-a'));
    await fireEvent.press(screen.getByRole('button', { name: 'Switch to this household' }));
    expect(mockSelectCalls).toEqual(['household-a']);
    await screen.findByText('Shopping');
    expect(renderResult.getPathname()).toBe('/plan');
    expect(mockSetSelectedHouseholdId).toBeDefined();

    await navigateTo(renderResult, '/profile');
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.queryByText('profile-route-code')).toBeNull();
    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/plan');
    expect(screen.queryByLabelText('Recipient email')).toBeNull();
  });

  it('marks the active household and keeps opening other household details read-only', async () => {
    mockInitialHouseholdId = 'household-b';
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households');

    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cabin, active household' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    expect(await screen.findByText('Switch to this household')).toBeTruthy();
    expect(mockSelectCalls).toEqual([]);
  });

  it('creates a household through the actual router without activating it', async () => {
    const created = { id: 'household-c', name: 'Guest home', role: 'owner' as const, time_zone: 'America/Phoenix' };
    jest.mocked(api.createHousehold).mockResolvedValue({ household: created });
    mockRefreshResults = [{
      user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
      households: [...mockHouseholds, created],
    }];
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households/create');
    await fireEvent.changeText(screen.getByLabelText('Household name'), 'Guest home');
    await fireEvent.press(screen.getByRole('button', { name: 'Create household' }));

    expect(await screen.findByRole('button', { name: 'Switch to this household' })).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-c');
    expect(screen.getByText('Guest home')).toBeTruthy();
    expect(mockSelectCalls).toEqual([]);
    expect(mockSetSelectedHouseholdId).toBeDefined();
  });

  it('keeps the create route mounted until its deferred refresh validates the new household', async () => {
    const created = { id: 'household-c', name: 'Guest home', role: 'owner' as const, time_zone: 'America/Phoenix' };
    const pendingRefresh = deferred<MockMe | null>();
    jest.mocked(api.createHousehold).mockResolvedValue({ household: created });
    mockRefreshResults = [pendingRefresh.promise];
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households/create');
    await fireEvent.changeText(screen.getByLabelText('Household name'), 'Guest home');
    await fireEvent.press(screen.getByRole('button', { name: 'Create household' }));
    expect(await screen.findByRole('button', { name: 'Refreshing…' })).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/create');

    await act(async () => {
      pendingRefresh.resolve({
        user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
        households: [...mockHouseholds, created],
      });
      await Promise.resolve();
    });

    expect(await screen.findByText('Guest home')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-c');
    expect(mockSelectCalls).toEqual([]);
  });

  it('edits a household and returns to that household’s updated details route', async () => {
    const updated = { ...mockHouseholds[0], name: 'Renamed home', role: 'owner' as const };
    jest.mocked(api.updateHousehold).mockResolvedValue({ household: updated });
    mockRefreshResults = [{
      user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
      households: [updated, mockHouseholds[1]],
    }];
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households/household-a/edit');
    await fireEvent.changeText(screen.getByLabelText('Household name'), 'Renamed home');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Renamed home')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a');
    expect(api.updateHousehold).toHaveBeenCalledWith(expect.any(Function), 'household-a', {
      name: 'Renamed home', time_zone: 'UTC',
    }, expect.objectContaining({ id: 'household-a', name: 'Home', time_zone: 'UTC' }));
  });

  it('keeps the edit route mounted until its deferred refresh returns updated details', async () => {
    const updated = { ...mockHouseholds[0], name: 'Renamed home', role: 'owner' as const };
    const pendingRefresh = deferred<MockMe | null>();
    jest.mocked(api.updateHousehold).mockResolvedValue({ household: updated });
    mockRefreshResults = [pendingRefresh.promise];
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households/household-a/edit');
    await fireEvent.changeText(screen.getByLabelText('Household name'), 'Renamed home');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('button', { name: 'Refreshing…' })).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a/edit');

    await act(async () => {
      pendingRefresh.resolve({
        user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
        households: [updated, mockHouseholds[1]],
      });
      await Promise.resolve();
    });

    expect(await screen.findByText('Renamed home')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a');
  });

  it('retries a household refresh after a successful create without resubmitting the create', async () => {
    const created = { id: 'household-c', name: 'Guest home', role: 'owner' as const, time_zone: 'America/Phoenix' };
    jest.mocked(api.createHousehold).mockResolvedValue({ household: created });
    mockRefreshResults = [null, {
      user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
      households: [...mockHouseholds, created],
    }];
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households/create');
    await fireEvent.changeText(screen.getByLabelText('Household name'), 'Guest home');
    await fireEvent.press(screen.getByRole('button', { name: 'Create household' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Retry refresh' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Retry refresh' }));

    expect(await screen.findByText('Guest home')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-c');
    expect(api.createHousehold).toHaveBeenCalledTimes(1);
    expect(mockSelectCalls).toEqual([]);
  });

  it('keeps Profile, My households, household details, and Invitations in one working Back history', async () => {
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');

    await navigateTo(renderResult, '/profile');
    await fireEvent.press(screen.getByRole('button', { name: 'My households' }));
    expect(renderResult.getPathname()).toBe('/profile/my-households');
    expect(await screen.findByRole('button', { name: 'Home, active household' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Home, active household' }));
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a');
    expect(await screen.findByText('Time zone')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Invitations' }));
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a/invitations');
    expect(await screen.findByLabelText('Recipient email')).toBeTruthy();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households/household-a'));
    expect(screen.getByText('Time zone')).toBeTruthy();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households'));
    expect(screen.getByRole('button', { name: 'Home, active household' })).toBeTruthy();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile'));
    expect(screen.getByText('Current household')).toBeTruthy();
  });

  it('opens a member detail route and follows native Back to household details', async () => {
    jest.mocked(api.householdMembers).mockResolvedValue({ members: [{
      membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
      role: 'member', joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
    }] });
    jest.mocked(api.householdMember).mockResolvedValue({ member: {
      membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
      role: 'member', joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a');
    const memberRow = await screen.findByRole('button', { name: /Sam Member, member/u });
    await fireEvent.press(memberRow);

    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a/members/membership-b');
    expect(await screen.findByText('Sam Member')).toBeTruthy();

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households/household-a'));
    expect(screen.getByText('Time zone')).toBeTruthy();
  });

  it('refreshes the People list when a role mutation succeeds after Back returns to household details', async () => {
    let currentMemberRole: 'member' | 'owner' = 'member';
    const pendingRoleChange = deferred<void>();
    jest.mocked(api.householdMembers).mockImplementation(async () => ({ members: [
      {
        membership_id: 'self-membership', display_name: 'Person Example', avatar_url: null,
        role: 'owner', joined_at: '2026-08-01T00:00:00Z', is_self: true, email: 'person@example.test',
      },
      {
        membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
        role: currentMemberRole, joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
      },
    ] }));
    jest.mocked(api.householdMember).mockResolvedValue({ member: {
      membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
      role: 'member', joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
    } });
    jest.mocked(api.setHouseholdMemberRole).mockImplementation(async (_getToken, _householdId, _membershipId, role) => {
      await pendingRoleChange.promise;
      currentMemberRole = role;
    });
    mockRefreshResults = [{
      user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
      households: mockHouseholds,
    }];

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a');
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Member, member/u }));
    const roleAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await fireEvent.press(await screen.findByRole('button', { name: 'Make owner' }));
    await act(async () => { roleAlert.mock.calls.at(-1)?.[2]?.at(-1)?.onPress?.(); });
    roleAlert.mockRestore();
    await waitFor(() => expect(api.setHouseholdMemberRole).toHaveBeenCalledTimes(1));

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households/household-a'));
    expect(await screen.findByRole('button', { name: /Sam Member, member/u })).toBeTruthy();

    await act(async () => {
      pendingRoleChange.resolve();
      await pendingRoleChange.promise;
    });

    expect(await screen.findByRole('button', { name: /Sam Member, owner/u })).toBeTruthy();
    expect(api.householdMembers).toHaveBeenCalledTimes(2);
    expect(mockRefreshResults).toHaveLength(0);
  });

  it('removes a member from the People list when removal succeeds after Back', async () => {
    let memberIsActive = true;
    const pendingRemoval = deferred<void>();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.mocked(api.householdMembers).mockImplementation(async () => ({ members: [
      {
        membership_id: 'self-membership', display_name: 'Person Example', avatar_url: null,
        role: 'owner', joined_at: '2026-08-01T00:00:00Z', is_self: true, email: 'person@example.test',
      },
      ...(memberIsActive ? [{
        membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
        role: 'member' as const, joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
      }] : []),
    ] }));
    jest.mocked(api.householdMember).mockResolvedValue({ member: {
      membership_id: 'membership-b', display_name: 'Sam Member', avatar_url: null,
      role: 'member', joined_at: '2026-09-01T00:00:00Z', is_self: false, email: 'sam@example.test',
    } });
    jest.mocked(api.removeHouseholdMember).mockImplementation(async () => {
      await pendingRemoval.promise;
      memberIsActive = false;
    });
    mockRefreshResults = [{
      user: { id: 'user-a', email: 'person@example.test', display_name: 'Person Example' },
      households: mockHouseholds,
    }];

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a');
    await fireEvent.press(await screen.findByRole('button', { name: /Sam Member, member/u }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove member' }));

    const confirmRemoval = alert.mock.calls[0]?.[2]?.find((button) => button.text === 'Remove member');
    expect(confirmRemoval?.onPress).toBeDefined();
    await act(async () => { confirmRemoval?.onPress?.(); });
    await waitFor(() => expect(api.removeHouseholdMember).toHaveBeenCalledTimes(1));

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/profile/my-households/household-a'));
    expect(await screen.findByRole('button', { name: /Sam Member, member/u })).toBeTruthy();

    await act(async () => {
      pendingRemoval.resolve();
      await pendingRemoval.promise;
    });

    expect(await screen.findByRole('button', { name: /Person Example, owner/u })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Sam Member, member/u })).toBeNull());
    expect(api.householdMembers).toHaveBeenCalledTimes(2);
    expect(mockRefreshResults).toHaveLength(0);
    alert.mockRestore();
  });

  it('does not navigate when explicit household switching fails', async () => {
    mockInitialHouseholdId = 'household-b';
    mockSelectionOverride = { status: 'failed', reason: 'storage' };
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');
    await navigateTo(renderResult, '/profile/my-households');
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    await screen.findByText('UTC');

    await fireEvent.press(screen.getByRole('button', { name: 'Switch to this household' }));

    expect(await screen.findByText('We couldn’t switch households. Your current household is unchanged. Please try again.')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a');
    expect(mockSelectCalls).toEqual(['household-a']);
  });

  it('preserves a household-targeted invitation across tab switches and clears it when its route closes', async () => {
    let resolveInvitation!: (value: { invitation: { id: string; expires_at: string; code: string } }) => void;
    jest.mocked(api.createInvitation).mockReturnValue(new Promise((resolve) => { resolveInvitation = resolve; }));
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a/invitations');
    expect(renderResult.getPathname()).toBe('/profile/my-households/household-a/invitations');
    await screen.findByLabelText('Recipient email');
    await fireEvent.changeText(screen.getByLabelText('Recipient email'), 'Friend@Example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Create invitation' }));
    await waitFor(() => expect(api.createInvitation).toHaveBeenCalledTimes(1));

    await navigateTo(renderResult, '/shopping');
    expect(renderResult.getPathname()).toBe('/shopping');
    expect(api.createInvitation).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveInvitation({ invitation: { id: 'invitation-1', expires_at: '2026-10-01T12:00:00Z', code: 'router-only-code' } });
      await Promise.resolve();
    });

    expect(renderResult.getPathname()).toBe('/shopping');
    expect(api.createInvitation).toHaveBeenCalledTimes(1);
    await navigateTo(renderResult, '/profile/my-households/household-a/invitations');
    expect(await screen.findByText(/Invitation for friend@example\.com/u)).toBeTruthy();
    expect(screen.getByText('router-only-code')).toBeTruthy();
    expect(screen.getByLabelText('Recipient email').props.value).toBe('Friend@Example.com');
    expect(api.createInvitation).toHaveBeenCalledTimes(1);

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/profile');
    await navigateTo(renderResult, '/profile/my-households/household-a/invitations');
    expect(screen.getByLabelText('Recipient email').props.value).toBe('');
    expect(screen.queryByText('router-only-code')).toBeNull();
  });

  it('hides owner invitation controls from a member household detail', async () => {
    mockInitialRole = 'member';
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a');

    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Invitations' })).toBeNull();
  });

  it('does not substitute the active household for an unknown invitation route target', async () => {
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Shopping');

    await act(async () => {
      router.navigate('/profile/my-households/not-a-member/invitations' as Href);
      await jest.runOnlyPendingTimersAsync();
    });

    await screen.findByText('My households');
    expect(renderResult.getPathname()).toBe('/profile/my-households');
    expect(screen.queryByLabelText('Recipient email')).toBeNull();
    expect(api.createInvitation).not.toHaveBeenCalled();
  });

  it('does not restore a deferred invitation after its household route is popped', async () => {
    let resolveInvitation!: (value: { invitation: { id: string; expires_at: string; code: string } }) => void;
    jest.mocked(api.createInvitation).mockReturnValue(new Promise((resolve) => { resolveInvitation = resolve; }));
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/profile/my-households/household-a/invitations');
    await screen.findByLabelText('Recipient email');
    await fireEvent.changeText(screen.getByLabelText('Recipient email'), 'friend@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Create invitation' }));
    await waitFor(() => expect(api.createInvitation).toHaveBeenCalledTimes(1));

    await act(async () => {
      router.back();
      await jest.runOnlyPendingTimersAsync();
    });
    expect(renderResult.getPathname()).toBe('/profile');
    await act(async () => {
      resolveInvitation({ invitation: { id: 'invitation-1', expires_at: '2026-10-01T12:00:00Z', code: 'closed-route-code' } });
      await Promise.resolve();
    });

    await navigateTo(renderResult, '/profile/my-households/household-a/invitations');
    await screen.findByLabelText('Recipient email');
    expect(screen.getByLabelText('Recipient email').props.value).toBe('');
    expect(screen.queryByText('closed-route-code')).toBeNull();
  });

  it('keeps Catalog mounted across tab switches and loads only when explicitly visited', async () => {
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [catalogItem({ name: 'Apple', category_id: 'produce', category_name: 'Produce' })] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    expect(await screen.findByText('Apple')).toBeTruthy();
    expect(api.catalogItems).toHaveBeenCalledTimes(1);
    await fireEvent.changeText(screen.getByLabelText('Search household items'), 'Apple');
    await fireEvent.press(screen.getByRole('button', { name: 'Food' }));

    await navigateTo(renderResult, '/shopping');
    await navigateTo(renderResult, '/catalog');
    expect(api.catalogItems).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Search household items').props.value).toBe('Apple');
    expect(screen.getByRole('button', { name: 'Food' }).props.accessibilityState.selected).toBe(true);
  });

  it('rejects a delayed Catalog response from the previous household', async () => {
    const householdA = deferred<{ items: { id: string; household_id: string; item_type: 'food'; name: string; category_id: null; category_name: null; shopping_unit_code: null; shopping_unit_label: null; shopping_unit_source: null; custom_shopping_unit_id: null; preferred_store_id: null; preferred_store_name: null; recipe_measurement_dimension: null; recipe_measurement_unit_code: null; recipe_measurement_unit_label: null; created_at: string; updated_at: string }[] }>();
    const row = (id: string, householdId: string, name: string) => ({
      id, household_id: householdId, item_type: 'food' as const, name, category_id: null, category_name: null,
      shopping_unit_code: null, shopping_unit_label: null, shopping_unit_source: null, custom_shopping_unit_id: null,
      preferred_store_id: null, preferred_store_name: null, recipe_measurement_dimension: null,
      recipe_measurement_unit_code: null, recipe_measurement_unit_label: null, created_at: '', updated_at: '',
    });
    jest.mocked(api.catalogItems)
      .mockReturnValueOnce(householdA.promise)
      .mockResolvedValueOnce({ items: [row('item-b', 'household-b', 'Cabin item')] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    await waitFor(() => expect(api.catalogItems).toHaveBeenCalledTimes(1));

    await act(async () => { mockSetSelectedHouseholdId?.('household-b'); });
    expect(await screen.findByText('Cabin item')).toBeTruthy();
    await act(async () => { householdA.resolve({ items: [row('item-a', 'household-a', 'Old home item')] }); });
    expect(screen.getByText('Cabin item')).toBeTruthy();
    expect(screen.queryByText('Old home item')).toBeNull();
    expect(api.catalogItems).toHaveBeenCalledTimes(2);
  });

  it('prefills Catalog Add from the latest search and never overwrites a cleared name on a nested return', async () => {
    const name = 'Crème & Beans + "Family" / 🥬?';
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: Array.from({ length: 7 }, (_, index) => ({ id: `store-${index}`, name: `Store ${index}`, created_at: '', updated_at: '' })) });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(rendered, '/catalog');
    await fireEvent.changeText(screen.getByLabelText('Search household items'), `  ${name}  `);
    await fireEvent.press(screen.getByRole('button', { name: 'Add catalog item' }));
    expect((await screen.findByLabelText('Item name')).props.value).toBe(name);
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.changeText(screen.getByLabelText('Item name'), '');
    await fireEvent.press(screen.getByLabelText('Preferred store (optional): Not selected'));
    await fireEvent.changeText(screen.getByLabelText('Search Preferred store (optional)'), '  New & Market + 🥬  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Create store' }));
    expect((await screen.findByLabelText('store name')).props.value).toBe('New & Market + 🥬');
    await act(async () => router.back());
    expect(rendered.getPathname()).toBe('/catalog/add');
    expect(screen.getByLabelText('Item name').props.value).toBe('');
    expect(api.createCatalogStore).not.toHaveBeenCalled();
    expect(api.createCatalogItem).not.toHaveBeenCalled();
    await act(async () => router.back());
    expect(screen.getByLabelText('Search household items').props.value).toBe(`  ${name}  `);
    await fireEvent.changeText(screen.getByLabelText('Search household items'), 'Fresh next name');
    await fireEvent.press(screen.getByRole('button', { name: 'Add catalog item' }));
    expect((await screen.findByLabelText('Item name')).props.value).toBe('Fresh next name');
  });

  it('retains a user-edited seeded name when the initial choice load finishes later', async () => {
    let finishChoices!: (value: Awaited<ReturnType<typeof api.catalogCategories>>) => void;
    jest.mocked(api.catalogCategories).mockReturnValueOnce(new Promise((resolve) => { finishChoices = resolve; }));
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await act(async () => router.push({ pathname: '/catalog/add', params: { initialName: 'Initial search', prefillScope: '["user-a","session-a","household-a"]' } } as Href));
    expect((await screen.findByLabelText('Item name')).props.value).toBe('Initial search');
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'My revised name');
    await act(async () => finishChoices({ categories: [] }));
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    expect(screen.getByLabelText('Item name').props.value).toBe('My revised name');
    expect(api.createCatalogItem).not.toHaveBeenCalled();
  });

  it.each(['household', 'session'])('clears a seeded Catalog draft across a %s switch without replaying it', async (change) => {
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await act(async () => router.push({ pathname: '/catalog/add', params: { initialName: 'Private search', prefillScope: '["user-a","session-a","household-a"]' } } as Href));
    expect((await screen.findByLabelText('Item name')).props.value).toBe('Private search');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await act(async () => {
      if (change === 'household') mockSetSelectedHouseholdId?.('household-b');
      else mockSetClerkIdentity?.('user-a', 'session-b');
    });
    expect(screen.getByLabelText('Item name').props.value).toBe('');
    await act(async () => {
      if (change === 'household') mockSetSelectedHouseholdId?.('household-a');
      else mockSetClerkIdentity?.('user-a', 'session-a');
    });
    expect(screen.getByLabelText('Item name').props.value).toBe('');
    expect(api.createCatalogItem).not.toHaveBeenCalled();
  });

  it.each(['header', 'footer'])('prefills Shopping Catalog creation from its %s action', async (action) => {
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await fireEvent.press(screen.getByRole('button', { name: 'Add from Catalog' }));
    await fireEvent.changeText(await screen.findByLabelText('Search Catalog'), '  Bread & eggs + 🥬?  ');
    await fireEvent.press(screen.getByRole('button', { name: action === 'header' ? 'Create Catalog item' : 'Create item in Catalog' }));
    expect((await screen.findByLabelText('Item name')).props.value).toBe('Bread & eggs + 🥬?');
    expect(rendered.getPathname()).toBe('/shopping/catalog-item');
    expect(screen.getByRole('button', { name: 'Create & add to Shopping' })).toBeTruthy();
    expect(api.createCatalogItem).not.toHaveBeenCalled();
    expect(api.addShoppingListItem).not.toHaveBeenCalled();
  });

  it('ignores a name seed when editing a saved Catalog item', async () => {
    jest.mocked(api.catalogItem).mockResolvedValue({ item: catalogItem() });
    const rendered = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await rendered;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await act(async () => router.push({ pathname: '/catalog/item/[itemId]/edit', params: { itemId: 'item-1', initialName: 'Wrong name', prefillScope: '["user-a","session-a","household-a"]' } } as Href));
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    expect(api.updateCatalogItem).not.toHaveBeenCalled();
  });

  it('preserves an Add Item draft and selects a choice created from its picker', async () => {
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [{
      id: 'produce-category', item_type: 'food', name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    }] });
    jest.mocked(api.createCatalogCategory).mockResolvedValue({ category: {
      id: 'produce-category', item_type: 'food', name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await screen.findByLabelText('Item name');
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Draft apple');
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Create category' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/choices/category/create'));
    await screen.findByLabelText('category name');
    await fireEvent.changeText(screen.getByLabelText('category name'), 'Produce');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/add'));
    expect(screen.getByLabelText('Item name').props.value).toBe('Draft apple');
    expect(await screen.findByLabelText('Category: Produce')).toBeTruthy();
    expect(api.createCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'food', 'Produce', null);
  });

  it('keeps optional shopping units unselected and makes household-created units searchable', async () => {
    jest.mocked(api.catalogUnits).mockResolvedValue({
      shopping_units: {
        built_in: [{ code: 'unit', label: 'Unit', unit_group: 'package_count' }],
        household: [{ id: 'crate-id', label: 'Crate' }],
      },
      recipe_measurement_units: [],
    });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await screen.findByLabelText('Item name');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    expect(screen.getByLabelText('Typical shopping unit (optional): Not selected')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Typical shopping unit (optional): Not selected'));
    await fireEvent.changeText(screen.getByLabelText('Search Typical shopping unit (optional)'), 'crate');
    expect(await screen.findByText('Household · Crate')).toBeTruthy();
    await fireEvent.press(screen.getByText('Household · Crate'));
    expect(screen.getByLabelText('Typical shopping unit (optional): Household · Crate')).toBeTruthy();
  });

  it('uses searchable category sheets and compact unsearchable short-store sheets', async () => {
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [
      { id: 'food-1', item_type: 'food', name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-2', item_type: 'food', name: 'Dairy & Eggs', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-3', item_type: 'food', name: 'Meat & Seafood', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-4', item_type: 'food', name: 'Bakery', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-5', item_type: 'food', name: 'Pantry', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-6', item_type: 'food', name: 'Frozen', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'food-7', item_type: 'food', name: 'Beverages', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
    ] });
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [{ id: 'market', name: 'Market', created_at: '', updated_at: '' }] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());

    const dismissKeyboard = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    await fireEvent.press(await screen.findByLabelText('Category: Not selected'));
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(await screen.findByLabelText('Search Category')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create category' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manage categories' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search Category'), 'Produce');
    expect(screen.getByLabelText('Search Category')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Produce' }));

    await fireEvent.press(screen.getByLabelText('Preferred store (optional): Not selected'));
    expect(screen.queryByLabelText('Search Preferred store (optional)')).toBeNull();
    expect(screen.getByRole('button', { name: 'No preferred store' })).toBeTruthy();
    expect(screen.getByText('Market')).toBeTruthy();
  });

  it('clears the empty-name error as soon as the item name is corrected', async () => {
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await screen.findByLabelText('Category: Not selected');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add to catalog' }).props.accessibilityState.disabled).toBe(false));
    await fireEvent.press(await screen.findByRole('button', { name: 'Add to catalog' }));
    expect(await screen.findByText('Enter an item name.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Apples');
    expect(screen.queryByText('Enter an item name.')).toBeNull();
  });

  it('preserves an Add Item draft when a preferred store is created from its visible field', async () => {
    jest.mocked(api.createCatalogStore).mockResolvedValue({ store: { id: 'store-1', name: 'Market', created_at: '', updated_at: '' } });
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [{ id: 'store-1', name: 'Market', created_at: '', updated_at: '' }] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Draft oats');
    await fireEvent.press(screen.getByLabelText('Preferred store (optional): Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Create store' }));
    await screen.findByLabelText('store name');
    await fireEvent.changeText(screen.getByLabelText('store name'), 'Market');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/add'));
    expect(screen.getByLabelText('Item name').props.value).toBe('Draft oats');
    expect(await screen.findByLabelText('Preferred store (optional): Market')).toBeTruthy();
  });

  it('preserves an Add Item draft when a household shopping unit is created', async () => {
    jest.mocked(api.createCatalogShoppingUnit).mockResolvedValue({ unit: { id: 'crate-id', name: 'Crate', created_at: '', updated_at: '' } });
    jest.mocked(api.catalogUnits).mockResolvedValue({ shopping_units: { built_in: [], household: [{ id: 'crate-id', label: 'Crate' }] }, recipe_measurement_units: [] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Draft flour');
    await fireEvent.press(screen.getByLabelText('Typical shopping unit (optional): Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Create shopping unit' }));
    await screen.findByLabelText('shopping unit name');
    await fireEvent.changeText(screen.getByLabelText('shopping unit name'), 'Crate');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/add'));
    expect(screen.getByLabelText('Item name').props.value).toBe('Draft flour');
    expect(await screen.findByLabelText('Typical shopping unit (optional): Household · Crate')).toBeTruthy();
  });

  it('refreshes archived picker choices after a rejected save without losing valid draft selections', async () => {
    let categoryArchived = false;
    jest.mocked(api.catalogCategories).mockImplementation(async () => ({ categories: categoryArchived ? [] : [{
      id: 'produce-category', item_type: 'food', name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    }] }));
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [{ id: 'store-1', name: 'Market', created_at: '', updated_at: '' }] });
    jest.mocked(api.catalogUnits).mockResolvedValue({
      shopping_units: { built_in: [{ code: 'unit', label: 'Unit', unit_group: 'package_count' }], household: [] },
      recipe_measurement_units: [],
    });
    jest.mocked(api.createCatalogItem).mockImplementation(async () => {
      categoryArchived = true;
      throw new ApiError(409, 'A choice is no longer available.', 'CATALOG_REFERENCE_ARCHIVED');
    });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Draft strawberries');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(await screen.findByText('Produce'));
    await fireEvent.press(screen.getByLabelText('Typical shopping unit (optional): Not selected'));
    await fireEvent.press(await screen.findByText('Unit'));
    await fireEvent.press(screen.getByLabelText('Preferred store (optional): Not selected'));
    await fireEvent.press(await screen.findByText('Market'));
    await fireEvent.press(screen.getByRole('button', { name: 'Add to catalog' }));

    expect(await screen.findByText(/A selected choice was removed/u)).toBeTruthy();
    expect(screen.getByLabelText('Item name').props.value).toBe('Draft strawberries');
    expect(screen.getByLabelText('Category: Not selected')).toBeTruthy();
    expect(screen.getByLabelText('Typical shopping unit (optional): Unit')).toBeTruthy();
    expect(screen.getByLabelText('Preferred store (optional): Market')).toBeTruthy();
  });

  it('does not allow an Edit item update until the original item load succeeds', async () => {
    jest.mocked(api.catalogItem)
      .mockRejectedValueOnce(new Error('temporary item load failure'))
      .mockResolvedValueOnce({ item: catalogItem({ name: 'Original milk', category_id: 'dairy', category_name: 'Dairy' }) });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/item/item-1/edit');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry loading item' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Unhydrated replacement');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(api.updateCatalogItem).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Retry loading item' }));
    expect(await screen.findByLabelText('Item name')).toHaveProperty('props.value', 'Original milk');
    expect(api.catalogItem).toHaveBeenCalledTimes(2);
    expect(api.updateCatalogItem).not.toHaveBeenCalled();
  });

  it('carries the Household category type from Add item through Manage to Create', async () => {
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [{
      id: 'household-category', item_type: 'household', name: 'Cleaning', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    }] });
    jest.mocked(api.createCatalogCategory).mockResolvedValue({ category: {
      id: 'household-category-new', item_type: 'household', name: 'Laundry', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.press(screen.getByRole('radio', { name: 'Household' }));
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage categories' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/choices/category'));
    await screen.findByText('Manage categories for this household.');
    await waitFor(() => expect(api.catalogCategories).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'household'));
    await fireEvent.press(screen.getByRole('button', { name: 'Create category' }));
    await screen.findByLabelText('category name');
    await fireEvent.changeText(screen.getByLabelText('category name'), 'Laundry');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(api.createCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'household', 'Laundry', null));
    expect(renderResult.getPathname()).toBe('/catalog/choices/category');
  });

  it('requires an explicit type when creating a category from the global Categories manager', async () => {
    jest.mocked(api.createCatalogCategory).mockResolvedValue({ category: {
      id: 'new-household-category', item_type: 'household', name: 'Laundry', emoji: null, active_item_count: 0, created_at: '', updated_at: '',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Create category' }));
    await fireEvent.changeText(await screen.findByLabelText('category name'), 'Laundry');
    expect(screen.getByRole('button', { name: 'Create' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: 'Household' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(api.createCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'household', 'Laundry', null));
  });

  it('preserves the category name and type while entering an emoji in the text sheet', async () => {
    jest.mocked(api.createCatalogCategory).mockResolvedValue({ category: {
      id: 'pantry-category', item_type: 'food', name: 'Pantry', emoji: '🫙', active_item_count: 0, created_at: '', updated_at: '',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Create category' }));
    await fireEvent.changeText(await screen.findByLabelText('category name'), 'Pantry');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: Not set' }));
    const emojiInput = await screen.findByLabelText('Category emoji value');
    await fireEvent.changeText(emojiInput, '🫙');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByLabelText('category name').props.value).toBe('Pantry');
    expect(screen.getByRole('radio', { name: 'Food' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Emoji: 🫙' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(api.createCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'food', 'Pantry', '🫙'));
  });

  it('preserves an existing emoji when the text sheet is opened and left unchanged', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const category = { id: 'wave-category', item_type: 'food' as const, name: 'Greetings', emoji: '👋🏻', active_item_count: 0, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    jest.mocked(api.updateCatalogCategory).mockResolvedValue({ category });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/choices/category/wave-category');
    await waitFor(() => expect(screen.getByLabelText('category name').props.value).toBe('Greetings'));
    expect(screen.getByRole('button', { name: 'Emoji: 👋🏻' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: 👋🏻' }));
    expect((await screen.findByLabelText('Category emoji value')).props.value).toBe('👋🏻');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Emoji: 👋🏻' })).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText('Save category'));

    await waitFor(() => expect(api.updateCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'wave-category', 'Greetings', '👋🏻'));
  });

  it('clears an existing emoji only after Clear is explicitly confirmed with Done', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const category = { id: 'wave-category', item_type: 'food' as const, name: 'Greetings', emoji: '👋🏻', active_item_count: 0, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    jest.mocked(api.updateCatalogCategory).mockResolvedValue({ category: { ...category, emoji: null } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/choices/category/wave-category');
    await waitFor(() => expect(screen.getByLabelText('category name').props.value).toBe('Greetings'));

    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: 👋🏻' }));
    expect((await screen.findByLabelText('Category emoji value')).props.value).toBe('👋🏻');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Category emoji value').props.value).toBe('');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Emoji: Not set' })).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText('Save category'));

    await waitFor(() => expect(api.updateCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'wave-category', 'Greetings', null));
  });

  it('discards an open emoji draft when the household scope changes', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const categoryA = { id: 'shared-id', item_type: 'food' as const, name: 'Home Produce', emoji: '🥬', active_item_count: 0, created_at: '', updated_at: '' };
    const categoryB = { ...categoryA, name: 'Cabin Produce', emoji: '🍎' };
    jest.mocked(api.catalogCategories).mockImplementation(async (_getToken, householdId) => ({
      categories: [householdId === 'household-a' ? categoryA : categoryB],
    }));
    jest.mocked(api.updateCatalogCategory).mockResolvedValue({ category: categoryB });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/choices/category/shared-id');
    await waitFor(() => expect(screen.getByLabelText('category name').props.value).toBe('Home Produce'));
    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: 🥬' }));
    await fireEvent.changeText(await screen.findByLabelText('Category emoji value'), '🫙');

    await act(async () => { mockSetSelectedHouseholdId?.('household-b'); });

    await waitFor(() => expect(screen.queryByTestId('catalog-emoji-input-sheet')).toBeNull());
    expect(screen.queryByLabelText('category name')).toBeNull();
    expect(screen.queryByText('🫙')).toBeNull();
  });

  it('keeps invalid emoji text in the sheet, shows inline feedback, and rejects multiple emoji', async () => {
    jest.mocked(api.createCatalogCategory).mockResolvedValue({ category: {
      id: 'test-category', item_type: 'food', name: 'Testing', emoji: '👩‍🍳', active_item_count: 0, created_at: '', updated_at: '',
    } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Create category' }));
    await fireEvent.changeText(await screen.findByLabelText('category name'), 'Testing');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: Not set' }));
    const emojiInput = await screen.findByLabelText('Category emoji value');
    expect(emojiInput.props.keyboardType).toBe('default');
    expect(emojiInput.props.inputMode).toBe('text');
    await fireEvent.changeText(emojiInput, 'hello');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter one emoji, or leave the field empty.');
    expect(screen.getByRole('button', { name: 'Done' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(api.createCatalogCategory).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByLabelText('Category emoji value').props.value).toBe('hello');
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(api.createCatalogCategory).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Category emoji value'), '😀😀');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter one emoji, or leave the field empty.');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByLabelText('Category emoji value').props.value).toBe('😀😀');
    expect(api.createCatalogCategory).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Category emoji value'), '👩‍🍳');
    expect(screen.queryByRole('alert')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Emoji: 👩‍🍳' })).toBeTruthy();
    expect(screen.getByLabelText('category name').props.value).toBe('Testing');
    expect(screen.getByRole('radio', { name: 'Food' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(api.createCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'food', 'Testing', '👩‍🍳'));
  });

  it('shows an active-item count and confirms category removal with that count', async () => {
    const category = { id: 'dairy', item_type: 'food' as const, name: 'Dairy', emoji: '🧀', active_item_count: 3, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    jest.mocked(api.deleteCatalogCategory).mockResolvedValue(undefined);
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByText('Dairy'));
    expect(await screen.findByText('3 items')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete category' }));
    expect(await screen.findByText(/move 3 active items to Uncategorized/u)).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete category' })[1]);
    await waitFor(() => expect(api.deleteCatalogCategory).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'dairy', 3));
  });

  it('shows a bordered editable category name and trailing read-only type and item count', async () => {
    const category = { id: 'dairy', item_type: 'food' as const, name: 'Dairy', emoji: '🧀', active_item_count: 3, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByText('Dairy'));

    const nameStyle = StyleSheet.flatten((await screen.findByLabelText('category name')).props.style);
    const typeStyle = StyleSheet.flatten(screen.getByTestId('category-type-value').props.style);
    const countStyle = StyleSheet.flatten(screen.getByTestId('category-item-count').props.style);
    expect(nameStyle).toEqual(expect.objectContaining({ borderWidth: 1, padding: 12 }));
    expect(screen.getByText('Type')).toBeTruthy();
    expect(typeStyle).toEqual(expect.objectContaining({ alignItems: 'flex-end', flex: 1 }));
    expect(countStyle).toEqual(expect.objectContaining({ textAlign: 'right' }));
    expect(screen.getByRole('button', { name: 'Emoji: 🧀' })).toBeTruthy();
  });

  it('keeps the emoji sheet keyboard-safe on Android without carrying the iPhone safe-area gap', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const category = { id: 'dairy', item_type: 'food' as const, name: 'Dairy', emoji: '🧀', active_item_count: 3, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Categories'));
    await fireEvent.press(await screen.findByText('Dairy'));
    await screen.findByText('3 items');
    await fireEvent.press(screen.getByRole('button', { name: 'Emoji: 🧀' }));

    const sheet = screen.getByTestId('catalog-emoji-input-sheet');
    expect(catalogEmojiSheetKeyboardBehavior).toBe('padding');
    expect(StyleSheet.flatten(sheet.props.style).paddingBottom).toBe(18);
    const emojiInput = screen.getByLabelText('Category emoji value');
    expect(emojiInput.props.multiline).toBe(true);
    expect(emojiInput.props.submitBehavior).toBe('blurAndSubmit');
    expect(StyleSheet.flatten(emojiInput.props.style)).toMatchObject({ fontSize: 24, height: 60, lineHeight: undefined, includeFontPadding: true });
    await fireEvent(emojiInput, 'focus');
    expect(StyleSheet.flatten(screen.getByTestId('catalog-emoji-input-sheet').props.style).paddingBottom).toBe(12);
    await fireEvent(emojiInput, 'blur');
    expect(StyleSheet.flatten(screen.getByTestId('catalog-emoji-input-sheet').props.style).paddingBottom).toBe(18);
  });

  it('filters Manage Stores without losing the management route', async () => {
    jest.mocked(api.catalogStores).mockResolvedValue({ stores: [
      { id: 'market', name: 'Market', created_at: '', updated_at: '' },
      { id: 'corner', name: 'Corner Shop', created_at: '', updated_at: '' },
    ] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/manage');
    await fireEvent.press(await screen.findByText('Stores'));
    expect(await screen.findByText('Market')).toBeTruthy();
    expect(screen.getByText('Corner Shop')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search stores'), 'corner');
    expect(screen.getByText('Corner Shop')).toBeTruthy();
    expect(screen.queryByText('Market')).toBeNull();
    expect(renderResult.getPathname()).toBe('/catalog/choices/store');
    await fireEvent.press(screen.getByRole('button', { name: 'Create store' }));
    expect((await screen.findByLabelText('store name')).props.value).toBe('corner');
    expect(renderResult.getPathname()).toBe('/catalog/choices/store/create');
    await act(async () => router.back());
    expect(screen.getByLabelText('Search stores').props.value).toBe('corner');
    expect(api.createCatalogStore).not.toHaveBeenCalled();
  });

  it('retains Household category type through Manage to Edit', async () => {
    const category = { id: 'household-category', item_type: 'household' as const, name: 'Cleaning', emoji: null, active_item_count: 0, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [category] });
    jest.mocked(api.updateCatalogCategory).mockResolvedValue({ category: { ...category, name: 'Laundry' } });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.press(screen.getByRole('radio', { name: 'Household' }));
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage categories' }));
    await screen.findByText('Manage categories for this household.');
    await waitFor(() => expect(api.catalogCategories).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'household'));
    await fireEvent.press(await screen.findByText('Cleaning'));
    await waitFor(() => expect(api.catalogCategories).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'household'));
    await waitFor(() => expect(screen.getByLabelText('category name').props.value).toBe('Cleaning'));
    expect(screen.getByText('Household')).toBeTruthy();
    expect(api.updateCatalogCategory).not.toHaveBeenCalled();
  });

  it('clears search and filters on household or Clerk identity changes but preserves them on tab switches', async () => {
    jest.mocked(api.catalogItems)
      .mockResolvedValueOnce({ items: [catalogItem({ name: 'Apple', category_id: 'produce', category_name: 'Produce' })] })
      .mockResolvedValueOnce({ items: [catalogItem({ id: 'item-b', household_id: 'household-b', item_type: 'household', name: 'Cabin soap' })] })
      .mockResolvedValueOnce({ items: [catalogItem({ id: 'item-c', household_id: 'household-b', name: 'Identity bread' })] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    await screen.findByText('Apple');
    await fireEvent.changeText(screen.getByLabelText('Search household items'), 'Apple');
    await fireEvent.press(screen.getByRole('button', { name: 'Food' }));
    await navigateTo(renderResult, '/shopping');
    await navigateTo(renderResult, '/catalog');
    expect(screen.getByLabelText('Search household items').props.value).toBe('Apple');
    expect(screen.getByRole('button', { name: 'Food' }).props.accessibilityState.selected).toBe(true);

    await act(async () => { mockSetSelectedHouseholdId?.('household-b'); });
    expect(await screen.findByText('Cabin soap')).toBeTruthy();
    expect(screen.getByLabelText('Search household items').props.value).toBe('');
    expect(screen.getByRole('button', { name: 'All' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Search household items'), 'Cabin');
    await fireEvent.press(screen.getByRole('button', { name: 'Household' }));

    await act(async () => { mockSetClerkIdentity?.('user-b', 'session-b'); });
    expect(await screen.findByText('Identity bread')).toBeTruthy();
    expect(screen.getByLabelText('Search household items').props.value).toBe('');
    expect(screen.getByRole('button', { name: 'All' }).props.accessibilityState.selected).toBe(true);
    expect(api.catalogItems).toHaveBeenCalledTimes(3);
  });

  it('keeps same-named Food and Household categories as distinct All-view groups', async () => {
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [
      catalogItem({ id: 'food-apple', name: 'Apple', category_id: 'food-produce', category_name: 'Produce' }),
      catalogItem({ id: 'household-soap', item_type: 'household', name: 'Soap', category_id: 'household-produce', category_name: 'Produce' }),
    ] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    const sectionHeadings = screen.getAllByRole('header').map((heading) => heading.props.children);
    expect(sectionHeadings).toContain('Food');
    expect(sectionHeadings).toContain('Household');
    expect(screen.getAllByText('Produce')).toHaveLength(2);
    expect(screen.queryByRole('header', { name: 'Produce' })).toBeNull();
    expect(screen.queryByText('Food ·')).toBeNull();
    expect(screen.queryByText('Household ·')).toBeNull();
    expect(screen.getByText('Apple')).toBeTruthy();
    expect(screen.getByText('Soap')).toBeTruthy();
  });

  it('shows a Retry action when item detail loading fails', async () => {
    jest.mocked(api.catalogItem).mockRejectedValueOnce(new Error('temporary detail failure')).mockResolvedValueOnce({ item: catalogItem() });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/item/item-1');
    expect(await screen.findByRole('alert')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry loading item' }));
    expect(await screen.findByText('Milk')).toBeTruthy();
    expect(api.catalogItem).toHaveBeenCalledTimes(2);
  });

  it('shows the category emoji beside the category on Item Details', async () => {
    const item = catalogItem({ category_id: 'dairy', category_name: 'Dairy' });
    jest.mocked(api.catalogItem).mockResolvedValue({ item });
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [
      { id: 'dairy', item_type: 'food', name: 'Dairy', emoji: '🥛', active_item_count: 1, created_at: '', updated_at: '' },
    ] });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/item/item-1');
    expect(await screen.findByLabelText('🥛 Dairy')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('🥛').props.style).lineHeight).toBeUndefined();
    expect(screen.getByText('Dairy')).toBeTruthy();
  });

  it('refreshes the mounted item detail after editing its name and category', async () => {
    const originalItem = catalogItem({ category_id: 'dairy', category_name: 'Dairy' });
    const updatedItem = catalogItem({ name: 'Oat milk', category_id: 'chilled', category_name: 'Chilled' });
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [originalItem] });
    jest.mocked(api.catalogItem)
      .mockResolvedValueOnce({ item: originalItem })
      .mockResolvedValueOnce({ item: originalItem })
      .mockResolvedValueOnce({ item: updatedItem });
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [
      { id: 'dairy', item_type: 'food', name: 'Dairy', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'chilled', item_type: 'food', name: 'Chilled', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
    ] });
    jest.mocked(api.updateCatalogItem).mockResolvedValue({ item: updatedItem });

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    await fireEvent.press(await screen.findByText('Milk'));
    expect(await screen.findByText('Dairy')).toBeTruthy();
    expect(screen.getByText('Shopping preferences')).toBeTruthy();
    expect(screen.getByText('Recipe measurement')).toBeTruthy();
    expect(screen.getByText('Default unit')).toBeTruthy();
    expect(screen.queryByText('Base unit')).toBeNull();
    expect(screen.queryByText('Catalog details')).toBeNull();
    expect(renderResult.getPathname()).toBe('/catalog/item/item-1');

    await navigateTo(renderResult, '/catalog/item/item-1/edit');
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await fireEvent.press(screen.getByLabelText('Category: Dairy'));
    await fireEvent.press(await screen.findByText('Chilled'));
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Oat milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Oat milk')).toBeTruthy();
    expect(await screen.findByText('Chilled')).toBeTruthy();
    expect(renderResult.getPathname()).toBe('/catalog/item/item-1');
    expect(api.updateCatalogItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'item-1', expect.objectContaining({
      name: 'Oat milk', category_id: 'chilled',
    }));
    expect(api.catalogItem).toHaveBeenCalledTimes(3);
  });

  it('ignores a delayed item-detail refresh after the household changes', async () => {
    const originalItem = catalogItem({ category_id: 'dairy', category_name: 'Dairy' });
    const staleUpdatedItem = catalogItem({ name: 'Stale household result', category_id: 'chilled', category_name: 'Chilled' });
    const householdItem = catalogItem({ household_id: 'household-b', name: 'Cabin soap', item_type: 'household' });
    const delayedRefresh = deferred<{ item: CatalogItem }>();
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [originalItem] });
    jest.mocked(api.catalogItem)
      .mockResolvedValueOnce({ item: originalItem })
      .mockResolvedValueOnce({ item: originalItem })
      .mockReturnValueOnce(delayedRefresh.promise)
      .mockResolvedValueOnce({ item: householdItem });
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [
      { id: 'dairy', item_type: 'food', name: 'Dairy', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
      { id: 'chilled', item_type: 'food', name: 'Chilled', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
    ] });
    jest.mocked(api.updateCatalogItem).mockResolvedValue({ item: staleUpdatedItem });

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    await fireEvent.press(await screen.findByText('Milk'));
    expect(await screen.findByText('Dairy')).toBeTruthy();
    await navigateTo(renderResult, '/catalog/item/item-1/edit');
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Updated in household A');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/item/item-1'));
    await waitFor(() => expect(api.catalogItem).toHaveBeenCalledTimes(3));

    await act(async () => { mockSetSelectedHouseholdId?.('household-b'); });
    expect(await screen.findByText('Cabin soap')).toBeTruthy();
    expect(api.catalogItem).toHaveBeenCalledTimes(4);

    await act(async () => {
      delayedRefresh.resolve({ item: staleUpdatedItem });
      await delayedRefresh.promise;
    });

    expect(screen.getByText('Cabin soap')).toBeTruthy();
    expect(screen.queryByText('Stale household result')).toBeNull();
  });

  it('offers Retry when the post-edit detail refresh fails', async () => {
    const originalItem = catalogItem({ category_id: 'dairy', category_name: 'Dairy' });
    const updatedItem = catalogItem({ name: 'Oat milk', category_id: 'dairy', category_name: 'Dairy' });
    jest.mocked(api.catalogItems).mockResolvedValue({ items: [originalItem] });
    jest.mocked(api.catalogItem)
      .mockResolvedValueOnce({ item: originalItem })
      .mockResolvedValueOnce({ item: originalItem })
      .mockRejectedValueOnce(new Error('temporary detail refresh failure'))
      .mockResolvedValueOnce({ item: updatedItem });
    jest.mocked(api.catalogCategories).mockResolvedValue({ categories: [
      { id: 'dairy', item_type: 'food', name: 'Dairy', emoji: null, active_item_count: 0, created_at: '', updated_at: '' },
    ] });
    jest.mocked(api.updateCatalogItem).mockResolvedValue({ item: updatedItem });

    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog');
    await fireEvent.press(await screen.findByText('Milk'));
    await screen.findByText('Dairy');
    await navigateTo(renderResult, '/catalog/item/item-1/edit');
    await waitFor(() => expect(screen.getByLabelText('Item name').props.value).toBe('Milk'));
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Oat milk');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry loading item' })).toBeTruthy();
    expect(screen.getByText('Milk')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry loading item' }));

    expect(await screen.findByText('Oat milk')).toBeTruthy();
    expect(screen.getByText('Dairy')).toBeTruthy();
    expect(api.catalogItem).toHaveBeenCalledTimes(4);
  });

  it('shows a Retry action when choice-management loading fails', async () => {
    let foodManagerLoads = 0;
    jest.mocked(api.catalogCategories).mockImplementation(async (_getToken, _householdId, itemType) => {
      if (itemType === 'food' && foodManagerLoads++ === 0) throw new Error('temporary categories failure');
      return { categories: [{ id: 'food-category', item_type: 'food', name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '' }] };
    });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage categories' }));
    expect(await screen.findByText('Manage categories for this household.')).toBeTruthy();
    expect(await screen.findByRole('alert')).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'Retry loading choices' }));
    expect(await screen.findByText('Produce')).toBeTruthy();
    expect(api.catalogCategories).toHaveBeenCalledWith(expect.any(Function), 'household-a', 'food');
  });

  it('clears a draft-only category removed from Manage and explains the cleared selection', async () => {
    let categoryArchived = false;
    const category = { id: 'food-category', item_type: 'food' as const, name: 'Produce', emoji: null, active_item_count: 0, created_at: '', updated_at: '' };
    jest.mocked(api.catalogCategories).mockImplementation(async (_getToken, _householdId, itemType) => ({
      categories: !categoryArchived && (!itemType || itemType === 'food') ? [category] : [],
    }));
    jest.mocked(api.deleteCatalogCategory).mockImplementation(async () => { categoryArchived = true; });
    const renderResult = await renderRouter(`${process.cwd()}/src/app`, { initialUrl: '/' });
    await renderResult;
    await screen.findByText('Your shared Shopping list is ready for Catalog items.');
    await navigateTo(renderResult, '/catalog/add');
    await fireEvent.changeText(await screen.findByLabelText('Item name'), 'Strawberries');
    await waitFor(() => expect(screen.queryByLabelText('Loading item')).toBeNull());
    await fireEvent.press(screen.getByLabelText('Category: Not selected'));
    await fireEvent.press(await screen.findByText('Produce'));
    await fireEvent.press(screen.getByLabelText('Category: Produce'));
    await fireEvent.press(screen.getByRole('button', { name: 'Manage categories' }));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/choices/category'));
    await screen.findByText('Manage categories for this household.');
    await fireEvent.press(await screen.findByText('Produce'));
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/choices/category/food-category'));
    await screen.findByText('Items in this category');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete category' })[0]);
    expect(await screen.findByText(/Delete “Produce”\?/u)).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete category' })[1]);
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/choices/category'));
    await act(async () => { router.back(); });
    await waitFor(() => expect(renderResult.getPathname()).toBe('/catalog/add'));

    expect(await screen.findByLabelText('Category: Not selected')).toBeTruthy();
    expect(await screen.findByText(/selected category, store, or shopping unit is no longer active/u)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to catalog' }));
    await waitFor(() => expect(api.createCatalogItem).toHaveBeenCalled());
    expect(api.createCatalogItem).toHaveBeenCalledWith(expect.any(Function), 'household-a', expect.objectContaining({ category_id: null }));
  });
});
