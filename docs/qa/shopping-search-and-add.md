# Shopping search and Add from Catalog

Approved plan: `docs/plans/shopping-search-and-add.md`.
Branch: `codex/release-polish-auth-shopping`.

## Implemented

- Top field: Search or add an item; ordinary list remains unchanged when blank.
- Existing matching rows retain check/edit/swipe and category/Store collapse.
- Active Food/Household Catalog results have explicit Add buttons. Re-add uses
  the state-only canonical mutation and retains amount/unit/store.
- Whole-household deduplication includes Purchased and Store-hidden rows.
- Store-hidden matches/additions have explicit Show all stores actions.
- Explicit Create prefills the scoped query and preserves search on return.
- Lazy Catalog cache has independent loading/retry, refresh on return/pull,
  and request/session/household generation fencing. Adds lock only their item.
- Shared semantic buttons/colors and tab-root keyboard ownership are retained.

## Automated validation

Initial coordinated run: 301 passing, one invalid permission-test fixture failed;
corrected fixture rerun: all 78 Shopping-screen tests passed. Seven other suites
passed in the initial run, including scoped Catalog hook and actual Router flows.
Final small-confirmation timer refinement: all 78 screen cases, TypeScript and
production-source lint passed again; hidden-Store confirmations remain actionable
until dismissed. Other success confirmations clear after 3.5 seconds.
Logs are local temporary shopping-search-* files, not committed artifacts.
No API/schema change; disposable PostgreSQL and native widget suites are unrun
for this mobile-only slice. Earlier full-suite results remain historical.

## Phone review checklist

Signed delivery status will be appended after build verification. Physical
keyboard geometry and larger-text/long-list reachability are not proven by tests.

- Search needed/purchased/Catalog matches; Add independent items rapidly.
- Add again retains quantity/store/unit, unchecks without creating duplicates.
- Keep search and keyboard after Add; scroll last result above keyboard/nav.
- Explicit Create opens prefilled form and returns to the same search.
- Store-hidden explanation and Show all stores, blank/clear behavior.
- Offline Catalog/retry with existing list checkoffs still usable.
- Entry heading clipping repair is included; do not sign out/reset family data
  just to exercise the isolated Welcome/sign-in/onboarding checks.

Weekly essentials/reminders remains future inventory item F17, not implemented.
