# Recipe editor follow up validation

November 22, 2026. Branch `codex/fix-plan-recipe-catalog-navigation`.
Implementation commit: `470d9e5`.
November 27 follow-up below supersedes the direction-action/highlight behavior
and adds release-race handling; the original validation retains its dated scope.
Approved scope: `../plans/recipe-editor-followups-20261122.md` and its linked
Plan Catalog navigation correction. No family deployment in this slice.

## Implemented

- Recipe-origin Catalog fields carry an explicit Plan/Recipes owner. Plan has
  matching native choice-sheet and Create/Manage/Edit route wrappers. Shared
  forms and managers remain shared; Shopping-review paths remain separate.
- Recipe emoji entry renders directly through one bounded native ScrollView,
  with keyboard insets, safe-area content and the existing EmojiInput. Removed
  the nested content-height wrapper from this flow. Back/Cancel preserves the
  prior cover, Use emoji updates the draft, and Clear restores initials.
- A direction field offers a right-aligned Save action above the software
  keyboard through Screen's measured inline frame/footer. It blurs the field
  and dismisses the keyboard without an API save. Multiline text is retained.
  A focused field also offers completion when no software keyboard is visible.
  Hidden/background recipe screens do not follow another sheet's keyboard.
- Ingredient sections share the existing Sortables multi-zone provider. Other
  ingredients remains last in the displayed groups. Empty and single-row
  sections support transfers; hover shows a white target with contrast tokens
  and an insertion marker. Pointer release freezes the target before drop
  completion; cancellation cannot transfer a row. Transfers validate current
  occurrence keys, source, destination and insertion anchor before applying
  section/order together. Existing haptics, handles, within-section ordering,
  separators, accessibility movement and ingredient-details section picker stay.
- Cross-section drops skip the source grid's return-to-source animation, while
  ordinary within-section drops retain their existing duration. Native transfer
  animation, hover geometry and scrolling still need phone review.

No dependency, API or schema changes. No new native capability or service, no
account-deletion activation, and no family data/installed phone change.

## Automated results

The coordinated first pass exercised 28 targeted suites / 317 tests across
Recipes, Catalog, Plan routing/options, Shopping sheets, keyboard/frame layout
and theme contrast. It returned 316 passes and one failure: the new released-drag
router test needed a GestureStateManager native-boundary stub. Typecheck also
found an overly narrow `0 | 180` shared-value type for the drop duration. Both
were corrected; no package upgrade was needed.

After the corrections and final keyboard-focus/cancel cleanup:

- Four affected suites passed: **136/136 tests** in recipe router integration,
  ingredient drag component/transfer model and Plan router integration.
- The other 24 suites / 181 tests retain their first-pass passing result. They
  were not rerun after those final focused corrections.
- `tsc --noEmit`: passed.
- ESLint on all changed mobile TypeScript source/tests: passed.
- `expo export --platform ios`: passed, 2,254 modules, embedded Hermes bundle.
  This checks JS/router/worklet bundling, not native layout or device animation.
- `git diff --check`: passed before commit.

The integration fixture mocks only native layout/gesture/worklet boundaries;
application routing, draft transitions, permissions and API payload assertions
are real. New checks include both origin tabs' choice create/manage/edit paths,
emoji validation/use/cancel/clear in creation and editing, direction completion
without an API write, duplicate-occurrence transfers, empty/single-row targets,
stale destinations/anchors, release-versus-cancel and section save/load fields.

No PostgreSQL/API, signed native build, device/emulator or light/dark physical
pass was run for this mobile-only slice. Existing release evidence remains
historical and does not validate these new native interactions.

## Phone checklist

1. Plan → Add meal → Create recipe → Add ingredient → Create Food item. Create
   a store and shopping unit; repeat Manage → Edit for each and categories.
   Confirm pages open visibly, edit fields are prefilled, Save/Back return
   correctly and Food item/recipe/meal drafts remain intact. Compare Recipes.
2. New recipe and Edit recipe → Change cover → Use emoji. Check compact and
   expanded sheets, keyboard open/closed, compound emoji, Back/Cancel, Use and
   Clear, reopening and saving/reloading. Repeat creation from Plan.
3. Add/type a direction with line breaks. Save above the keyboard must close it
   and keep the step text. Reopen/edit it; check a long recipe, settled scroll,
   prediction bar, hardware keyboard and Android resizing when available.
4. Drag with the existing handle within and between sections, into an empty
   section and Other ingredients. Check white highlight, insertion point,
   auto-scroll, one-row source, duplicate ingredient occurrences, lift/haptic,
   no travelling separators, cancellation and save/reload. Confirm ingredients'
   amounts/units/notes remain intact. Compare creation, editing and Plan creation.

Routine review uses current appearance; the separately reviewed release gets a
dedicated light/dark pass. A family build must apply the focused changes to the
accepted family source, without including undeployed account-deletion work.

## November 27 review follow up

Felipe reports that cross-section dragging mostly works, but an upward drop can
highlight a destination and then cancel. He rejects the directions Save action
and requests a less obvious highlight. This is direct authorization for the
focused follow-up; no broader recipe redesign or release is included.

The handle's cancellation callback could overwrite its already recorded release.
Sortables also renders a floating visual copy of the row; our handle attached a
second passive observer there, although the library's own handle deliberately
disables gesture ownership in that copy. Keep only the original observer and
make release/cancel terminal for each touch sequence. A genuine cancel remains
rejected even if an Up callback arrives later. Destination freezing and existing
session/permission/draft validation remain in place.

The highlight is now a white overlay at 15% opacity with normal theme text and
insertion-marker colors. Restore the original direction fields and Screen
keyboard handling; remove both forms of the direction Save action and its state.

Regression coverage includes both upward/downward transfers with late cancel
after release, late Up after cancellation, and no second observer in a floating
copy. The recipe/Plan router tests verify saved assignment and draft preservation;
the direction tests now assert ordinary multiline input without a keyboard action.

Phone acceptance of these corrections remains pending. In particular, repeat
upward drops into short/long and empty sections, with auto-scroll, then save and
reopen. The initial 28-suite result is not a new physical gesture validation.

November 27 validation: seven focused suites passed **170/170 tests** across
recipe/Plan routing, ingredient drag/transfer/sections, Screen layout and themes.
Typecheck caught the removed React Native `absoluteFillObject` helper in the new
overlay; corrected it to the installed `StyleSheet.absoluteFill` API, then reran
the affected drag/section component suite (**13/13 passing**), typecheck and
changed-file lint (both passing). Whitespace check passed. Expo remains running
and the local API health check returns ok. No new signed build, database tests,
native layout/gesture acceptance or family phone deployment is claimed.

## November 29 acceptance and family delivery

Felipe accepted the final behavior in local Expo: "Looks great." The directions
keyboard Save action remains reverted. The release source, native validation,
phone installation/launch status and GitHub checkpoint gates are recorded in
[the family release record](family-recipe-release-20261129.md). Its phone-delivery
section supersedes earlier pending local-Expo acceptance notes; it does not claim
that local Expo testing proves the newly installed native build's interactions.
