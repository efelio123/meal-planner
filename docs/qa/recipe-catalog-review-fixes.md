# Recipe/Catalog review fixes — November 4, 2026

Branch: `codex/recipe-catalog-review-fixes`, based on `fcf3eda`. Direct user
implementation request and B07 trial approval recorded in the plan/checklist.
Local mobile source only; existing Expo/API servers left running. No family
API/database/native installation, schema or dependency change.

## Numbered phone review

All new rows await physical review in the user's current appearance. Try both
Recipes → New recipe and Plan → Add meal → Create recipe for the ingredient flow.

1. **R29 Catalog access:** Add an ingredient, set amount/unit/note and a section
   if present. Tap its chevron/card → actual Catalog details → Edit. Rename it,
   save and Back. Details refresh; Back to the ingredient retains amount/unit/
   note/section and all recipe work. Cancel an edit, and check nested Store/unit
   Create/Manage/Back as well. View-only members see details with existing Edit
   permission rules.
2. **B07 trial keypad:** Amount uses decimal keys plus / and Space buttons.
   Enter `1/2`, `2 2/3`, `0.5`; move the caret/select text before inserting.
   Blank still saves as To taste. Review button size/keyboard feel; this trial
   is isolated for an easy revert if Felipe dislikes it.
3. **B08 reopened:** Choose Unit, search with keyboard open and a long list.
   Use custom unit should remain directly below search; tap it, enter a custom
   name and confirm using the fixed action. Check keyboard show/hide, both
   detents/drag, last row, custom confirmation and return to the same draft.
4. **R30 Category edit:** Category name has a label and visible input border.
   Food/Household says Type (cannot be changed), with explanatory text. Name,
   Emoji, Save and existing delete/permissions behavior remain available.
5. **R31 Plan tap-add:** Pick day/slot, then tap a recipe. It adds immediately,
   once, without a confirmation button. On network failure the sheet stays and
   Retry adding meal works. Editing an existing meal still needs Save changes.
6. **F08/R32 Plan prefill:** Search a recipe name that is not listed, then Create
   a new recipe. Name starts with the search; changing/clearing it wins. Add an
   ingredient and Save: the recipe is added to the original selected day/slot.
   Cancel/discard creation returns without adding a meal.

**B11:** resolved by Felipe's explicit retest; no speculative loading change.

## Validation

Coordinated validation: 33 targeted Jest suites / 444 tests pass across Recipes,
Plan, Catalog and startup/navigation. The first pass had seven failures; after
fixing fixture typing, test mocks and old-control expectations, all affected
suites pass in focused reruns. New coverage includes both recipe origins →
Catalog detail/edit → nested Store manager → Back, retained drafts/refreshed name,
unit search/custom confirmation framing, fraction insertion/caret replacement,
category editability/locked type, immediate add duplicate taps/retry and searched
recipe creation → automatic add to the retained day/slot. TypeScript, changed
source/test/route ESLint and git diff whitespace checks pass. No dependency
refresh or server restart was required.
Physical iPhone/Android keyboard, native presentation and scroll settling are
unrun by the agent; the user's numbered review is still needed. API/PostgreSQL
and native builds are unrun for this mobile-only slice.
