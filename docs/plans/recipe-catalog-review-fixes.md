# Recipe/Catalog review fixes - November 4, 2026

Felipe explicitly requests direct implementation of this bounded review batch
and a numbered testing list afterward. Preserve the accepted Shopping/Calendar/
widget work and the Android release-constructor repair from the parent branch.
Branch: codex/recipe-catalog-review-fixes. No merge, family deployment or migration.

## Goal and areas

Repair recipe ingredient and Catalog editing affordances, recurring B08 keyboard
reachability, and streamline choosing/creating recipes from Plan. Shared mobile
Recipe sheets/editor, Catalog detail/form/choice screens, Plan Add/context/routes,
scoped prefill and relevant tests/docs are affected. No API/schema/dependency work.

## Changes and frame decisions

1. Ingredient card: reuse DisclosureChevron and make the card open the actual
   shared CatalogItemDetail. Present a full-screen modal containing a native
   stack for details/edit/manage/choice sheets, above the retained ingredient
   sheet. Recipes and Plan reuse that flow. Shared detail/edit permissions,
   headers/Back and safe-area layouts apply. Refresh the displayed Catalog name
   after edits, preserving ingredient amount/unit/note/section and recipe draft.
2. B07: Felipe approves trying decimal-pad plus small / and Space controls next
   to the amount field. Preserve cursor/selection, mixed fractions, decimals,
   validation and blank -> To taste. Keep this in a separate reversible commit;
   do not add a keyboard dependency or deprecated iOS-only accessory component.
3. B08 is reopened by Felipe: the action below unit SEARCH is obscured. Move
   the custom-unit entry action beside the fixed search/header area, outside the
   result list; open recipe-unit sheets at their expanded detent using dynamic
   owning-route options. Keep the confirmation action separately reachable.
   Reuse measured keyboard ownership and native non-collapsible header/body/
   footer siblings; no guessed keyboard padding or custom sheet drag handling.
4. B11 is closed by Felipe's retest; no speculative Catalog loading repair.
5. Edit category: clearly labelled, bordered editable name field and explicit
   noneditable Type (cannot change Food/Household after creation). Retain Emoji
   edit, shared Save/delete behavior and permission gates; no type API change.
6. Plan Add: tapping a recipe immediately adds it to the chosen day/slot and
   closes only on success. Guard duplicate taps, scope/permissions and stale
   completion; show failure/retry without losing the sheet. Existing meal Edit
   keeps explicit Save. Newly created recipe return follows the same Add intent.
7. Plan search -> Create recipe seeds the trimmed name once through existing
   account/session/household-scoped prefill. Preserve subsequent user edits,
   creation return intent, unsaved-warning and source recipe behavior.

## Validation and review

Complete intended code/tests before one coordinated focused validation pass:
actual Recipes/Plan Router details/edit/Back/draft retention, nested choices,
unit search/custom entry with keyboard ownership, amount insertion selection,
category read-only type/editability, immediate add success/failure/repeated taps,
create-return/prefill and household/session/permission boundaries. Run types,
changed-source lint and diff checks. No database suite for mobile-only changes.
Physical iPhone keyboard/native-stack/scroll-settling review remains Felipe's
acceptance step in the running local Expo session; do not interrupt his servers.
No native phone rebuild is requested by this local review batch.

## Official guidance checked

Expo SDK 58 and Router native modals, React Native 0.88/current TextInput keyboard
and selection APIs; InputAccessoryView is deprecated/iOS-specific and avoided.
https://docs.expo.dev/versions/v58.0.0/
https://docs.expo.dev/router/advanced/modals/
https://reactnative.dev/docs/textinput
https://reactnative.dev/docs/inputaccessoryview


## November 4 phone-review follow-up (directly requested)

Felipe accepts Catalog access and Plan tap-add/prefill. He rejects the B07 trial:
revert its isolated commit to the original regular keyboard. Keep the labelled
bordered category name, restore Type's original short label and remove the added
cannot-change explanatory wording. Move Use custom unit to a fixed footer above
the keyboard with the same plain icon/text/divider/chevron row as Add ingredient's
Create action. Keep the searchable result list bounded above it. Move Plan's
Create recipe out of the search ScrollView into a fixed native footer, using the
existing measured keyboard frame rather than guessed padding. Preserve header,
scrolling results, native detents and keyboard ownership. Extend immediate recipe
selection to replacing an existing meal: save the explicit new recipe with the
existing revision guard, synchronous tap latch, retained errors/retry and scoped
late-result protection. Other edit fields keep explicit Save changes. Targeted
Plan Router, choice-sheet, recipe keyboard, category, keyboard-layout tests,
TypeScript and changed-source lint follow the complete edits. Physical keyboard
geometry remains Felipe's review. No API/schema/native deployment.


## B08 repeated phone failure: modal coordinate correction

Both footer actions are still covered. Inspecting the installed RN 0.88 Fabric
measurement and react-native-screens 4.30 iOS implementation shows measurements
can omit the native modal origin (RNSScreen's native-modal content offset is 0).
The keyboard event uses window coordinates. The unit/custom-entry sheet is a
bottom-aligned compact-iOS form sheet, so opt this flow into an explicit bottom-
anchored measurement mode: derive its screen origin from current window height
and measured sheet height, then intersect with keyboardTop. Retain existing
measurement for Android (including adjustResize), iPad, web, tab pages and other
callers. Recheck after iOS keyboardDidChangeFrame as well as before animation.
Both unit-search and custom-entry modes share this same owner; no extra padding,
new library, second avoidance layer, native rebuild or style change. Add tests
with modal-local y=0, native detent changes, prediction-bar frame changes, keyboard
already open and Android already resized. Device inspector lists the phone but
runtime responses are unavailable, so do not claim live geometry verification.


## Acceptance checkpoint

November 4: Felipe confirms both custom-unit actions are visible after the modal
coordinate repair, then reports “okay everything else checks out.” This review
batch is complete and accepted for his current iPhone/Expo review. Keep the
regular keyboard; the numeric trial remains reverted. No merge, push, native
phone release or broader Android acceptance is implied. See the QA record for
per-step automated results and the broader checklist for remaining audit rows.
