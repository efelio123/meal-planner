# Shopping search and Add from Catalog

Status: approved by Felipe November 3, 2026; implemented, validated and delivered to Felipe; accepted for this release November 4, 2026.
Branch: codex/release-polish-auth-shopping, based on accepted automatic-widget
work. Preserve that committed work and the separate focused entry-title repair.
Felipe explicitly chooses combined list/Catalog search after re-answering the
question; the first accidental reply is superseded by that confirmed choice.

## Goal

Make the top search field match the behavior people expect: find/check existing
Shopping items, or add a matching Catalog item without opening the Add sheet.
Retain the current Shopping list's rapid checkoffs, amounts, stores and safety.

## Proposed experience

- Keep the top field and name it "Search or add an item". With no query, show the
  ordinary list/Store/sort controls and Add button; do not show the whole Catalog.
- For a nonblank query, keep existing matching To buy/Purchased rows and their
  check/edit/swipe behavior, and add a distinct "Add from Catalog" section for
  matching active Food and Household items not already present on Shopping.
- Catalog rows show name/category and useful unit/store metadata, with a visible
  Add button. Match trimmed case-insensitive item names, consistent with existing
  search. Do not broaden this slice to fuzzy/category/ingredient-content search.
- Reuse addOrReadd and existing Catalog defaults. Add immediately with a small
  confirmation, keep the query/keyboard, and allow independent items to be added
  quickly. Disable only the pending item's action. Do not duplicate entries or
  increment existing amounts. A successful item joins Shopping and leaves the
  Catalog-add results; errors retain the query/result and have a clear retry.
- Already-needed items appear once in Shopping with no second Add. A matching
  purchased item stays in Purchased and gains Add again, using the existing
  re-add intent: uncheck it while preserving amount/unit/store. Normal checkbox
  actions and ordinary edits retain their current meaning/permissions.
- Retain Store/sort filtering for list rows, and search the full active Catalog.
  Deduplicate against the entire household list, including purchased and rows
  hidden by Store. If matching listed items are hidden by Store, show an explicit
  "Show matching items from all stores" action; do not offer duplicate Add buttons
  or silently clear the filter. If a newly added item is hidden by the selected
  Store, confirmation explains that and offers Show all stores. Clearing search
  restores the current ordinary view; whole-list bulk actions remain household-wide.
- If no matching Catalog item exists, retain an explicit route to the existing Add/
  Create Catalog flow. Seed its name from the query only when the user deliberately
  chooses Create, using existing scope-safe prefill/return behavior and permissions.
  Do not create an item simply by submitting text or pressing the keyboard Search.
- Respect separate Shopping add/check/edit and Catalog create permissions. Search
  stays useful for read-only users; do not display actions they cannot perform.

## Data, frame and affected areas

Use the existing catalogItems read API and current per-household active Catalog.
Load lazily when search is first used, cache for the current scope, filter locally
rather than fetching per keystroke, and refresh after returning from Catalog edits
or on pull-to-refresh. Keep Catalog loading/error/Retry separate so existing list
matches and checkoffs remain usable if Catalog is offline. Use generation/scope
checks for requests, add results and confirmations; clear on account/household
changes and never apply a stale response to a new household.

Shopping remains a tab root using Screen's measured inline-keyboard contract.
Preserve the keyboard-gap repair, safe tab clearance, grouped/collapsible results,
search persistence, swipe close rules and 65% deletion. Reuse current Add sheet,
scoped Catalog creation, quick-add confirmation and mutation paths; extract only
feature-specific result/loading helpers actually needed. No schema, new package,
new persistent preferences or calendar behavior change is proposed.

Affected: shopping-list-screen and scoped Catalog-search supporting code/tests;
existing Shopping state/picker/prefill flows as required for reuse; roadmap/QA.
Do not implement the separate weekly-essentials idea in this slice.

## Validation

Complete intended implementation before a coordinated targeted pass: Shopping
screen/state/grouping/search tests, actual Router add/create/re-add and permission
cases, TypeScript/lint. Verify nonblank/blank queries, checked vs needed/hidden
Store matches, no duplicate Catalog IDs, correct defaults, amount preservation,
rapid independent Add, failure/retry, stale catalog/add response after household
switch, loading/offline Catalog with working list checkoffs, pull-refresh and
create/return query preservation. Bulk clear remains all-store even while searching.

Phone review: top search, both result sections, add/check/re-add, keyboard-open
spacing, last-row reachability, nested create return and Store-filter explanation.
Signed build verification and installation only after the reviewed implementation;
no live-data reset, paid resource, push or merge is included by this plan alone.

## Decision for approval

Approve the above combined search behavior, including Add again for Purchased
and explicit Store-filter explanations. Then the chat agent implements directly
on this branch, as requested for the current release fixes.

## Implementation and validation (November 3)

Implemented directly by the chat agent under Felipe's explicit approval. Shopping
remains a tab root using the existing keyboard frame. The new feature hook owns
the lazy scoped Catalog cache; per-Catalog-ID pending actions reuse addOrReadd.
Search/Create uses the existing scoped Shopping Catalog route and name prefill.
No API, schema, dependency, Calendar or family-data changes.

Targeted validation covers all eight Shopping/Router suites: the initial run had
301 passing cases and one invalid parameterized permission fixture. That fixture
was corrected; the full Shopping-screen suite then passed (78 cases). The other
seven suites, including actual Router add/re-add/create-return and scoped-cache
races, passed in the coordinated run. TypeScript and changed-file ESLint passed.
Phone build/delivery and remaining physical checks are recorded in
`docs/qa/shopping-search-and-add.md`.
