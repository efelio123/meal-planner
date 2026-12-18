# Recipe/Catalog review fixes — November 4, 2026

Branch: `codex/recipe-catalog-review-fixes`, based on `fcf3eda`. Direct user
implementation request and B07 trial approval recorded in the plan/checklist.
Local mobile source only; existing Expo/API servers left running. No family
API/database/native installation, schema or dependency change.

## Numbered phone review

Felipe accepts this complete review batch on November 4 after confirming both
B08 actions visible and reporting that everything else checks out. The steps
below remain the regression checklist. Try both
Recipes → New recipe and Plan → Add meal → Create recipe for the ingredient flow.

1. **R29 Catalog access:** Add an ingredient, set amount/unit/note and a section
   if present. Tap its chevron/card → actual Catalog details → Edit. Rename it,
   save and Back. Details refresh; Back to the ingredient retains amount/unit/
   note/section and all recipe work. Cancel an edit, and check nested Store/unit
   Create/Manage/Back as well. View-only members see details with existing Edit
   permission rules.
2. **B07 regular keyboard restored:** Felipe rejects the numeric-keypad trial.
   Its isolated commit is reverted in `e0802c0`; amount uses the original regular
   keyboard, with no / or Space buttons. Fractions/mixed fractions still work;
   blank still saves as To taste.
3. **B08 reopened:** Choose Unit, search with keyboard open and a long list.
   Use custom unit is in a fixed footer above the keyboard, after results,
   using Add ingredient’s plain icon/text/divider/chevron treatment. Tap it,
   enter a custom name and confirm using the fixed confirmation action. Check keyboard show/hide, both
   detents/drag, last row, custom confirmation and return to the same draft.
4. **R30 Category edit:** Category name has a label and visible input border.
   Food/Household keeps the original Type label, without the added warning text.
   Type remains read-only when editing. Name, Emoji, Save and existing delete/
   permissions behavior remain available.
5. **R31 Plan tap-add:** Pick day/slot, then tap a recipe. It adds immediately,
   once, without a confirmation button. On network failure the sheet stays and
   Retry adding meal works. **Replacement:** open an existing meal, Change recipe
   and tap another recipe: it saves immediately, once. A failed save retains
   the selection and offers Save changes to retry; revision conflicts require
   Refresh plan. Other day/slot/detail edits still have explicit Save changes.
6. **F08/R32 Plan prefill:** Search a recipe name that is not listed, then Create
   a new recipe. Name starts with the search; changing/clearing it wins. Add an
   ingredient and Save: the recipe is added to the original selected day/slot.
   Cancel/discard creation returns without adding a meal. **R33:** Create a new
   recipe now sits in a fixed native footer outside results; search with keyboard
   and suggestions visible, scroll long results and confirm the action stays
   reachable without dismissing the keyboard.

**B11:** resolved by Felipe's explicit retest; no speculative loading change.

## Validation

Historical initial-batch validation (before phone feedback): 33 targeted Jest
suites / 444 tests pass across Recipes,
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


## Follow-up validation

November 4 feedback: regular-keyboard revert, plain fixed custom-unit footer,
short Type label, immediate replacement and fixed Create recipe footer. New
coverage checks replacement tap latching, retry and late completion, and the
native footer/scroll separation. Follow-up validation: 6 targeted suites / 273 tests pass, including a focused
Plan rerun after replacing an unsupported test helper and correcting typed
fixtures. TypeScript, changed-source/test ESLint and whitespace checks pass.
The existing Router warning about recipe-create inheriting modal presentation
is still emitted in the Plan test; route behavior passes and no presentation
option was changed by this follow-up. Physical keyboard geometry remains unrun
by the agent. No API/PostgreSQL or native build validation was run.


## B08 modal-coordinate repair and phone acceptance

The previous footer relocation did not fix clearance on the phone: both unit
search and custom-name confirmation remained covered. The installed Fabric /
react-native-screens native-modal measurement omits the UIKit origin; comparing
that y directly with the keyboard's window y undercounts overlap. The unit flow
now opts into compact-iPhone bottom-anchored measurement using current window
height and measured sheet height, and rechecks keyboardDidChangeFrame. Styles,
native detents, drafts and Android-resize/default measurement remain unchanged.
No arbitrary keyboard padding or extra keyboard owner was added.

Felipe reopens the picker and custom entry on his iPhone November 4 and confirms:
“Both are visible.” B08 is accepted for both custom-unit actions in the current
appearance. Android/iPad geometry is not physically verified in this repair.
Targeted measurement/choice tests include modal-local origin, detent changes,
prediction-bar changes, an already-open keyboard and Android resize. Automated
results: 2 suites / 27 tests pass; TypeScript and changed-source lint pass.


## Final user acceptance

November 4: after the B08 check, Felipe reports “okay everything else checks
out.” The current review batch is accepted on his iPhone in the tested
appearance, including the regular keyboard, Category label, immediate recipe
replacement, Plan name prefill and Create recipe footer. Earlier statements
about pending physical review are historical per-step records. Android/iPad,
installed family releases and the rest of the app-wide audit are not covered by
this acceptance. No additional tests were run for this documentation-only update.
