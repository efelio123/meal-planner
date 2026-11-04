# Family-trial review checklist

Reconciled November 4, 2026 against the original family-trial notes, follow-up
plans/QA records, explicit user acceptances and current phone-delivery metadata.
This is the review index for the last two family-trial rounds. Historical plans
retain their per-step records; use this checkpoint for current status.

## How to read and update

- ✅ = implemented/fixed in the agreed scope. This does not claim a fresh
  per-item retest by Felipe or identical delivery on every phone.
- ◐ = implemented with platform/device acceptance still pending.
- ☐ = future/unimplemented work or the explicitly stated pending check.
- Watch = earlier report no longer reproducible; no claimed code repair.
- Every Review cell starts unchecked for this new audit. Only mark it after
  Felipe reports that exact item passing. General past acceptance is retained
  as history, not substituted for his requested new pass.
- Use disposable items/recipes for destructive Clear/Delete tests. Calendar
  cleanup is limited to explicitly selected app-owned exports.

## Installed builds / review scope

| Device | Current checkpoint |
| --- | --- |
| Felipe iPhone | b25c410: latest Shopping search and entry-heading fixes, with prior Calendar/widget follow-ups. Use this for the new iOS review. |
| Loryn iPhone | 2622b77: earlier build; later Calendar feedback/trigger/picker fixes, widget Today/automatic availability and combined Shopping search require an update before comparing those rows. |
| Dad Samsung S26 | 46ed260: corrected Android app installed; reaches sign-in. Father account setup, family join and widget placement/testing deferred by Felipe. Private API browser health confirmed. |

API/database remain the Mac family trial. No trial data reset. Recent repair and
review work is committed on feature branches; this checklist does not imply a
new main merge, CI run, phone update or broad Android acceptance.

## Original bugs

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| B01 | Household details: bottom content/actions clear the navigation bar. | ✅ | ☐ |
| B02 | My households: last row and actions stay reachable after scrolling. | ✅ | ☐ |
| B03 | Manage Categories: last category/actions clear navigation. | ✅ | ☐ |
| B04 | Household Catalog items do not show an empty More details disclosure. | ✅ | ☐ |
| B05 | Recipe ingredient creation: Create/Manage Store and Shopping Unit open visibly and return to the correct draft; edit names prefill. | ✅ | ☐ |
| B06 | New recipe ingredients use the saved Catalog recipe unit without overwriting existing overrides. | ✅ | ☐ |
| B07 | Ingredient amount accepts fractions and mixed fractions such as 2 2/3. | ✅ | ☐ |
| B08 | Use custom unit stays reachable above the keyboard. | ✅ | ☐ |
| B09 | Create Food item stays pinned/reachable below long ingredient search results. | ✅ | ☐ |
| B10 | Pull-to-refresh Recipes shows additions from another household member; preserves search/view. | ✅ | ☐ |
| B11 | Catalog Edit opened blank: currently not reproducible. Recheck existing values; no speculative repair was made. | Watch | ☐ |
| B12 | Re-adding a purchased item unchecks it even with unchanged amount; preserves amount/unit/store. | ✅ | ☐ |
| B13 | Create/Edit category forms align consistently across Food, Household and entry origins. | ✅ | ☐ |

## Original features and later weekly-essentials idea

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| F01 | Reorder ingredients with three-line handles, animated lift/reflow/drop, and saved order. | ✅ | ☐ |
| F02 | One complete recipe-unit list; no separate Volume/Mass/Count picker. | ✅ | ☐ |
| F03 | Clear purchased items while leaving needed items, across all stores. | ✅ | ☐ |
| F04 | Store/Category group headings and collapse/expand, including during search; flat sorts stay flat. | ✅ | ☐ |
| F05 | Shopping search now finds list and Catalog items, with Add/Add again, confirmation, scoped Create and Store-filter explanations. | ✅ | ☐ |
| F06 | Swipe planned meals to reveal Delete; longer swipe deletes using the same 65% behavior as Shopping. | ✅ | ☐ |
| F07 | Side-by-side Leftovers/Eating out choices add immediately; optional meal/restaurant details display in Plan. | ✅ | ☐ |
| F08 | Create from an unsuccessful ingredient/Store/Shopping Unit search prefills the searched name. | ✅ | ☐ |
| F09 | Named recipe ingredient sections, ordering, assignment, editing/removal and Other ingredients. | ✅ | ☐ |
| F10 | Import whole recipe or one section from searchable recipes; independent editable ingredients; whole recipe also imports directions. | ✅ | ☐ |
| F11 | Personal planning-week start and horizontal dates; Review shopping needs supports an editable inclusive 1-31-day range. | ✅ | ☐ |
| F12 | Optional calendar sync: Apple/iCloud accepted. One designated syncing phone; new/existing calendar and editable meal times. Android implementation awaits device validation. | ◐ | ☐ |
| F13 | Shopping tab badge counts all unpurchased household items. | ✅ | ☐ |
| F14 | Meal Planner, Phone and Green palettes; phone light/dark support; first-use chooser and Appearance settings. | ✅ | ☐ |
| F15 | Owners administer the household; Members default to full content access; per-member action permissions and section master checkboxes. | ✅ | ☐ |
| F16 | Small count and larger Shopping/Plan widgets, checkoffs and offline Pending. iPhone accepted; Android installed, widget setup/interaction review pending. | ◐ | ☐ |
| F17 | Weekly essentials: remember easily forgotten Food/household items and remind users to review them. | ☐ Future idea | ☐ |

## Follow-up fixes and refinements

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| R01 | Audit all pages for bottom/keyboard clipping; record shared layout and new-sheet prevention rules. | ✅ | ☐ |
| R02 | Fix clipped emoji throughout the app, including the category emoji input. | ✅ | ☐ |
| R03 | Shopping Create/Manage Store/Unit has Back; returns to the picker, preserving search/draft. Nested Store edits prefill names. | ✅ | ☐ |
| R04 | Blank ingredient amount displays/saves as To taste even when a default unit is selected. | ✅ | ☐ |
| R05 | Ingredient drag separators stay in place, no top-drop border flash; grab produces a small vibration. | ✅ | ☐ |
| R06 | Remove the extra blank gap above the Shopping search keyboard. | ✅ | ☐ |
| R07 | Editing an Already on Shopping item from shopping-needs review stays in Plan and returns to that review. | ✅ | ☐ |
| R08 | Shopping amount accepts .5 and normalizes it to 0.5. | ✅ | ☐ |
| R09 | Add section sheet is visible; Manage sections header/body/footer do not overlap. | ✅ | ☐ |
| R10 | New/Edit recipe warns before discarding unsaved changes via Back or double-tapping Recipes; Keep editing/Discard work. | ✅ | ☐ |
| R11 | Larger section titles; Other ingredients appears after named sections. | ✅ | ☐ |
| R12 | Manage sections beside Ingredients; per-section plus; one main Add ingredient action remains below. | ✅ | ☐ |
| R13 | Section manager names and ingredient Edit/Remove/drag controls center vertically. | ✅ | ☐ |
| R14 | Ingredient details top-right Add submits; sectioned details start expanded; existing ingredient uses Save. | ✅ | ☐ |
| R15 | Add section is top-right when no sections exist and below ingredients once a section exists; import captions/count wording simplified. | ✅ | ☐ |
| R16 | New Members and Owner-to-Member demotion start with all content permissions; remove the old shopping-only warning/default. | ✅ | ☐ |
| R17 | Permissions checkboxes on the far right; larger main section labels and consistent action-label sizes. | ✅ | ☐ |
| R18 | Main Apricot theme first/default, named Meal Planner; Phone second, Green third; preview plus centered. Final app name remains a placeholder. | ✅ | ☐ |
| R19 | Calendar account picker shows actual accounts without repeated calendar entries; initial Enable/partial setup recovery; no duplicate Enable buttons. | ✅ | ☐ |
| R20 | Calendar actions use visible buttons, including Cancel/Retry; Disconnect/change retains red text. | ✅ | ☐ |
| R21 | First calendar setup shows progress popup and explicit success/error; routine sync does not replay it. | ✅ | ☐ |
| R22 | Calendar sync on opening/returning to app and relevant saved event changes; no navigation/GET polling or unrelated-change sync. | ✅ | ☐ |
| R23 | Long Calendar/account selector lists scroll at medium/expanded height; last option remains reachable. | ✅ Recheck scrolling | ☐ |
| R24 | Plan widget defaults to Today; manual day selection lasts that day and resets next midnight. | ✅ Overnight recheck | ☐ |
| R25 | iPhone medium/large Shopping widgets page through items with arrows instead of unsupported native scrolling. | ✅ | ☐ |
| R26 | Widgets available automatically; Profile keeps Refresh/status rather than an enable switch. | ✅ | ☐ |
| R27 | Welcome/sign-in/sign-up/onboarding/error headings use non-clipping title metrics. | ✅ Recheck entry pages | ☐ |
| R28 | Android optimized-release startup crash fixed; corrected app installed and observed at sign-in on Samsung. | ✅ | ☐ |

## Outstanding additions / known follow-ups

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| X01 | Sectioned directions, including importing the directions associated with one section. | ☐ Future | ☐ |
| X02 | Manage/delete previously kept calendar exports after switching to a separate calendar destination. | ☐ Future | ☐ |
| X03 | Stale Previous exports history flag after choosing Remove synced meals. | ☐ Known follow-up | ☐ |

## Next audit workflow

Felipe can report IDs as Pass / Still broken / Could not test, with reproduction
steps or screenshots for failures. Preserve implemented status and add a reopened
issue when needed; do not silently remove earlier reports. Include the device
when reporting results. Update a corresponding slice plan/QA record if scope or
behavior changes. B11 stays on watch unless reproduced or explicitly closed by
Felipe. F12/F16 retain Android acceptance separately from iPhone acceptance.

## Source records

- `docs/plans/family-trial-improvements.md` (stable B/F IDs and original intent)
- `docs/plans/family-trial-release.md` and `family-widgets-rollout.md`
- `docs/qa/meal-calendar-sync.md`, `widget-integration.md`, `widget-phone-review.md`
- `docs/qa/shopping-search-and-add.md`, `entry-text-clipping.md`
- `docs/qa/android-family-widget-install.md`
- Recipe sections/import/discard-warning, reachability, permissions and theme
  plans/QA referenced by the inventory.
