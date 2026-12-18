# Shopping by store and section

Approved by Felipe, December 16, 2026. Based on the handoff at `1ae36d5`.

## Goal and example

At WinCo, select **WinCo** and **No store**, then sort by **Store Section**. WinCo broccoli and unassigned carrots appear together under Produce. Costco broccoli stays hidden. Checking off a carrot still updates the same shared household row. Another household member can shop a different selection on their phone.

## How the app reaches this screen

Clerk authentication and household selection gate the five app tabs. The root layout scopes sheets to the user, session and household and provides shared Shopping state. Catalog holds reusable Food and Household items. Recipes reference Food items. Plan's explicit shopping-needs review can add selected requirements to the same canonical Shopping list as a manual add. A shopping row has its own actual store, initially eligible to inherit the Catalog preference. The Shopping API already joins Catalog data for display. Widgets consume household Shopping state and Calendar projects planned meals independently.

In `shopping-list-screen.tsx`, store options come from the full loaded list. A single local filter currently determines visible rows, hidden search matches and feedback after adding an item. Catalog search considers all items and uses all listed Catalog IDs to avoid offering duplicates. Needed and Purchased are rendered separately. `shopping-list-groups.ts` groups by Category or Store, alphabetizes members, and puts missing values last. The badge and clear actions use household-wide data.

## 1. Multi-store filter

Implement this first as a mobile-only change that can be reviewed independently. Keep Store and Sort as separate controls. Open a scoped native checkbox sheet with All stores, the actual stores represented on the full list, and No store. All stores is the default/reset. From All stores, tapping WinCo starts a specific selection. Tapping No store adds every row with a null actual store. Named stores combine by OR. Name search combines with the resulting selection by AND.

Done applies the draft. Back, Cancel and swipe dismiss it. Deselecting the last choice returns to All stores. Show a readable summary for one or two choices and a count for longer selections, with an accessible description. Preserve the committed filter across tab returns while mounted. Reset on session/household change. After a successful list refresh, remove unavailable store IDs, keep surviving selections, and fall back to All stores if none survive. Avoid clearing a selection on transient loading or failure.

Use one membership check for visible rows, hidden search feedback and post-add notices. Preserve Show all stores, the Purchased search behavior, full Catalog results, row actions, household-wide badge and explicitly confirmed clear operations. A shopping row still has one editable store.

## 2. Optional Catalog Store Section

Add **Store Section (optional)** beside Preferred store on shared create/edit forms for both Food and Household items. Show the saved value on item details. Use the existing searchable native choice pattern, with No section and a query-prefilled Create section action. Return the new choice selected to the original draft in the originating Catalog, Shopping, Recipes or Plan stack. Cancel preserves the draft. Section is independent of item category and preferred store. A bag of almonds could be categorized as Nuts and shelved in Bulk Foods. A household can assign a section before choosing a store.

Proposed starter choices, grouped here for review only:

- Fresh and chilled: Produce, Bakery & Bread, Deli & Prepared Foods, Meat & Poultry, Seafood, Dairy & Eggs.
- Aisles and freezers: Bulk Foods, Pantry & Canned Goods, Baking & Spices, Breakfast & Cereal, Snacks & Candy, Beverages, Frozen Foods.
- Household: Paper & Food Storage, Cleaning & Laundry, Health & Personal Care, Baby, Pet Supplies.

WinCo's department list supports a separate Bulk Foods choice. Costco's grocery and household range informed the prepared-food and household choices. The names are suggestions for families and do not prescribe a physical aisle order. [WinCo departments](https://www.wincofoods.com/page/departments) · [Costco groceries and household essentials](https://www.costco.com/grocery-household.html)

Start with one section per Catalog item shared across the household's stores. In Sort, add Store Section. Reuse alphabetical, collapsible group headings and counts inside Needed and Purchased. Custom sections sort alongside starters, items sort by name, and No section comes last. Preserve temporary search collapse and normal collapse separately. Changes to a Catalog assignment regroup existing Shopping rows on refresh, including rows added from Plan. The current default sort remains Recently added.

## Data, API and compatibility

- Add a handwritten Alembic revision after the development schema head, with household-owned section IDs, normalized unique names within each household, and a nullable composite household/section foreign key on Catalog items. Seed the same choices once for existing households during migration and for newly created households in their creation transaction. Existing items start unassigned. A retry or concurrent create must resolve duplicate spellings safely.
- Extend Catalog service, request/response models, mobile API types and scoped choice loading. Omitted section on an old client's item update preserves the value, explicit null clears it. Validate household membership and active references server-side. Propose using existing Catalog item create/edit rights for assignment and the existing store-creation permission, relabelled clearly to cover sections, for creating shared names. Include that permission meaning in review. First version supports choosing, creating and clearing an assignment. Renaming or deleting shared section names would require separate management decisions.
- Include current section ID/name in the existing Shopping row projection in `shopping_lists.py` via the Catalog item. Keep row uniqueness, item store overrides, amount, unit, purchased and widget check-version semantics. Review the actual Catalog update SQL and legacy payloads for omission semantics. Include new household data in deletion/purge ordering, backup/restore coverage and schema checks wherever tables are enumerated.
- A family rollout needs its own compatibility decision. The Mac is on `widget_devices` while development includes `account_deletion` and `deletion_history`. Validate on disposable databases first. For family delivery, propose a separately reviewed compatible migration/API and mobile build, including how its schema will converge with development. Never run development upgrade-to-head on family data for this feature. Multi-select can be delivered separately if desired.

## Validation after implementation

1. Mobile filter tests cover All, WinCo only, No store only, WinCo + No store, two named stores, search/hidden-add notices, disappeared stores, scope changes, cancel and commit. Check that bulk clear and badge continue using the full list.
2. Catalog and Shopping integration tests cover both item types, old-client updates, custom-name races, foreign-household rejection and role restrictions. Exercise seeded existing and new households, assignment and clearing, and regrouping of previously listed items from manual add and Plan review. Run the full disposable PostgreSQL suite for the schema change and verify recovery and deletion cases. Report any skips.
3. Run mobile route/component tests, typecheck and lint. On iPhone and Android, rehearse the WinCo example including Purchased, search, collapse, refresh, long names, keyboard-open custom creation, and Back/swipe from nested pickers. Compare with existing Store and Category sheets in current appearance. Record physical checks separately.
4. Review code, validation and exact build before any separate distribution decision. The fictional website demo can receive a separately approved parity update.

## Decisions for approval

Confirm the starter list, a single cross-store section per item, alphabetical section order, and the proposed permission for creating shared names. A personalized walking order or different sections for the same item at each store would need additional data and UI.

## Implementation validation — December 17, 2026

- Mobile passed 97 suites and 1,037 tests, TypeScript, and Expo lint. The
  router test applies WinCo plus No store, checks Produce grouping, and
  verifies that cancelling a filter change preserves the committed choices.
- PostgreSQL 17 reached Alembic head `store_sections`. The disposable API
  suite passed 416 tests, including isolated Docker recovery and native age
  checks. Windows skipped 18 link and POSIX retention cases. A separate
  network-isolated Linux run of the recovery, retention, and deletion-history
  subset passed 113 tests, including those cases. API Ruff passed.
- Recovery validation exposed two existing issues. The encryption fixture now
  verifies against its own test date. Windows pipe cleanup preserves the
  original failed-query error and continues reaping the child process.
- Physical iPhone and Android review remains pending. Family rollout requires
  a separate migration and release decision.
