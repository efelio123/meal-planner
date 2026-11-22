# Recipe editor fixes and cross section ingredient dragging

November 22, 2026. Approved by Felipe ("Looks good. Implement"). Includes the
[Plan Catalog navigation fix](plan-recipe-catalog-navigation.md) plus the three
requests below. Source implementation and automated validation are complete on
`codex/fix-plan-recipe-catalog-navigation`; phone acceptance is pending. See
[validation and phone checklist](../qa/recipe-editor-followups-20261122.md).

## Goal and order

First repair Plan's nested Catalog navigation and the empty emoji entry sheet,
then add a clear direction-keyboard action and dragging between ingredient
sections. Apply shared recipe behavior to creation and editing, including recipe
creation launched from Plan. Preserve existing drafts and accepted interactions.

## 1 Plan Catalog navigation

Follow the linked plan: keep Food item choice pickers and Create/Manage/Edit
pages in the owning tab, covering stores, shopping units and categories.
Keep nested Back/Save, searched names, permissions and session boundaries.

## 2 Empty recipe emoji sheet

The route and content exist in both Plan and Recipes. RecipeEmojiSheet still
uses RecipeKeyboardSafeSheet: a KeyboardAvoidingView containing a content-height
ScrollView and a flex-fill inner View. This differs from the accepted direct
native-sheet layout used by repaired recipe section flows and is a candidate
for collapsed/blank content; physical reproduction will distinguish layout
failure from a missing sheet entry.

Use one bounded native scroll/keyboard owner, with reachable header, preview,
EmojiInput and actions. If actions are fixed, preserve real native root/header/
footer Views and a shrinking scroll body. Do not add guessed padding or a
second general wrapper. Keep the existing native detents and grabber unless
phone inspection demonstrates a content-fit correction is required.

Back/Cancel returns to cover choices without changing the cover. Use emoji
updates only the recipe draft and returns to the editor; Clear restores initials.
Check existing emoji prefill, valid compound emoji, invalid input, keyboard
show/hide, sheet drag-dismiss, reopening and recipe Save/reload.

## 3 Direction keyboard Save action

While a direction input is focused and the software keyboard is open, show a
right-aligned Save action immediately above the keyboard. Keep text multiline,
including the normal Return key for line breaks. Save blurs the current input
and closes the keyboard while retaining its current text in the recipe draft;
it does not call the recipe API or save unrelated edits. Reopening the step
remains possible, and the recipe's existing Save saves all changes.

Use the shared action color (blue in the Phone palette). Reuse Screen's measured
inline-keyboard frame and footer support for a keyboard-attached action bar on
iOS/Android, with no additional keyboard avoidance owner or fixed keyboard-height
offset. Hide the bar when focus moves to a non-direction field or the keyboard
closes. Keep an explicit usable completion action for web/hardware-keyboard use.

React Native 0.88 deprecates InputAccessoryView and documents multiline/tab-bar
limitations. Do not introduce it or a new keyboard library for this action.

## 4 Drag ingredients between sections

Keep the three-line handle, long-press activation, grab vibration, row lift and
drop animations. One ingredient occurrence moves; duplicate Catalog ingredients
remain distinct by draft key. Preserve its amount, unit, custom unit and note.

Connect all ingredient sections to one drag session using the installed
react-native-sortables 1.10.1 public multi-zone/zone exports, existing gestures,
Reanimated and parent scroll reference. The library provides zone enter/leave/drop
events; the app owns transfer validation and destination ordering. No package
upgrade or replacement is proposed. Keep section-management reordering separate.

- Highlight the hovered destination section with a white surface and readable
  contrasting text; use a semantic theme role and a visible outline so it remains
  identifiable in light appearance. Clear the highlight after leaving or dropping.
- Drop at the indicated insertion position in the target section. A header-only
  or empty target accepts the row at its end. Empty named sections and Other
  ingredients remain valid targets, with Other ingredients at the bottom.
- Allow a section's single ingredient to be dragged into another section, even
  when the recipe contains only one ingredient. Keep reorder within a section.
- Commit section assignment and order together on a valid release. A cancelled
  gesture, backgrounding, navigation, changed household/session, lost permission
  or invalid destination restores the original state. Zone-drop callbacks alone
  are not proof of a release; preserve the existing release/cancel guard.
- Auto-scroll to sections outside the viewport and render the lifted row above
  neighbouring sections. Headers, plus buttons and separators stay in place.
- Preserve accessible reorder actions and the ingredient-details section picker
  as a non-drag way to move between sections; announce the final destination.
- Save assignment/order through existing section_position and ingredient order;
  reload must show the same result. Do not change directions or section order.

## Affected areas and boundaries

Shared recipe editor, ingredient drag components/order helpers, recipe sections,
emoji sheet, focused theme roles if needed, Catalog route wrappers and tests.
Pages remain under a native stack header (`tab-stack`); short entry flows remain
native formSheets. Use shared layout owners and semantic themes.

No schema/API changes, household data migration, website work, account-deletion
activation or automatic phone update. Prepare a separately reviewed family build
from the accepted family source when deployment is requested.

## Validation

Finish each intended slice's code and tests before its coordinated validation
pass. Run targeted recipe/router/Catalog tests, mobile typecheck and relevant
lint. Test cross-section transfer/order/round-trip, duplicates, empty/single-row
groups, cancellation, stale sessions and permissions. Test the keyboard action
keeps multiline text, hides correctly and never sends a recipe-save request.

Physical review separately covers visible nested navigation, the emoji sheet at
both detents with keyboard open/closed, direction action clearance and settled
scroll position, and cross-section highlight/lift/auto-scroll/drop behaviour.
Include Plan creation and Recipes creation/editing. Routine review uses current
appearance; the release candidate gets the dedicated light/dark pass. Report
unperformed device checks explicitly. No database suite for unchanged API/schema.

## Original November 22 notes

> In recipe creation and editing: enable the dragging feature to drag ingredients between sections. I should be able to grab an ingredient, and drag it up or down into a new section. When I hover over the new section, it will be highlighted white to show that’s where it will go.

> For adding directions: when a user tries to add a direction, the text box appears but there aren’t any kind of prompts to save the step or anything. Can we put a blue “save” button on the bottom right of the keyboard? It would just close the keyboard I guess?

> When trying to change the cover for a recipe, tapping on the use emoji option opens an empty sheet.

## References and remaining decisions

The approved batch covers the linked navigation plan as well. The keyboard
action is above the keyboard, rather than replacing a system key. No remaining
product decisions; native phone acceptance and deployment remain separate.

Checked against installed SDK 58, React Native 0.88.1 and Sortables 1.10.1:
[Expo Router](https://docs.expo.dev/versions/v58.0.0/sdk/router/),
[Sortables documentation](https://react-native-sortables-docs.vercel.app/),
the installed public multi-zone/zone source and changelog, and
[React Native InputAccessoryView limitations](https://reactnative.dev/docs/inputaccessoryview).
