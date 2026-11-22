# Recipe editor follow up validation

November 22, 2026. Branch `codex/fix-plan-recipe-catalog-navigation`.
Implementation commit: `470d9e5`.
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
