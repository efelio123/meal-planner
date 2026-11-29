# Fix Catalog navigation while creating a recipe from Plan

November 21, 2026. Approved with the expanded recipe batch November 22
("Looks good. Implement"). Source implementation and automated validation are
complete on `codex/fix-plan-recipe-catalog-navigation`; phone acceptance remains
pending. See [validation and phone checklist](../qa/recipe-editor-followups-20261122.md).

## Goal

From Plan → Add meal → Create recipe → Add ingredient → Create Food item,
Create/Manage store and shopping unit must open visibly above the current flow.
Back and Save must return within Plan without losing Food item, recipe or meal
drafts. Keep the working Recipes behavior and presentation.

## Finding and affected areas

`plan/catalog-food.tsx` passes recipeIngredientMode and a Plan recipe-unit route
to the shared CatalogItemForm, but does not identify Plan as the recipe owner.
CatalogItemForm defaults its choice sheet to `/recipes/sheet/choice` and its
Create/Manage destinations to `/recipes/catalog-choices`. Plan lacks corresponding
recipe-choice routes and sheet registration. CatalogChoiceManagement also maps
its generic Plan origin to the separate shopping-review choice routes. These
defaults explain the reported cross-tab presentation; physical reproduction has
not yet been performed.

Affected areas: shared Catalog item/choice navigation, Plan's route wrappers and
stack registration, and recipe router integration tests. Category actions share
the same defect and belong in the same correction. The separate ingredient
detail/edit modal and Shopping-review flows are regression checks.

## Proposed changes and decisions

1. Carry the recipe's owning stack explicitly through the shared Food item form
   and choice manager. Default to Recipes for existing callers. Keep recipe-origin
   Catalog management distinct from Plan's Shopping-review management routes.
2. Add only the thin Plan route wrappers needed for the same choice sheet and
   Create/Manage/Edit pages available in Recipes, with matching stack options.
   Reuse the existing Catalog forms, validation, API calls and contexts.
3. Preserve the existing picker-to-page transition and Back/Save contract: choice
   creation updates the draft selection; cancel/back leaves it unchanged; edits
   refresh the manager without losing the underlying draft. Preserve searched-name
   prefill, household/session scoping and permission checks.
4. Layout owners remain a native choice formSheet and pushed pages under the Plan
   native stack header (`tab-stack`). Use existing Screen and native-sheet options;
   do not introduce custom modals, fixed padding or duplicate forms.

No schema/API changes, new packages, dependency upgrades, website changes, family
database changes or immediate phone deployment. A later family build must apply
the focused fix to the accepted family source rather than ship this workspace's
unreleased account-deletion work.

## Validation

After implementation and test edits are complete, run one coordinated targeted
recipe/Catalog navigation test pass, mobile typecheck and relevant lint checks.
Extend real-router regression cases to cover both Recipes and Plan:

- Create category, store and shopping unit, including searched-name prefill;
  verify the route stays in its origin tab and the new value is selected.
- Manage existing choices, open Edit with prefilled values, save and return.
- Cancel/Back through nested pages, preserve Food item and recipe drafts, then
  Create & use ingredient and return to the originating recipe/meal flow.
- Preserve existing Catalog, ingredient-detail/edit and Shopping-review routing,
  plus household/session and permission boundaries covered by related tests.

Phone review must separately verify visible native presentation, header/back
behavior, keyboard reachability and returning to the original Add meal draft.
Automated routing success alone is not evidence of iPhone sheet geometry. No full
database suite is needed because this change has no database behavior.

## Open questions

No product choices remain. Implementation is approved; native phone review and
any family deployment are separate from this source change.

## References

Checked against the installed Expo SDK 58 dependency declarations and the official
[SDK 58 Router reference](https://docs.expo.dev/versions/v58.0.0/sdk/router/) and
[modal routing guidance](https://docs.expo.dev/router/advanced/modals/).
Keep the repository's accepted native-sheet and page-reachability standards.
