# Family iPhone release for Shopping store sections

Draft for Felipe’s review. The Shopping feature passed local Expo Go review at
`897008e`. This plan covers a family-compatible release candidate and the
separate live rollout decision.

## Source and repository targets

- Stage the Shopping changes in PR #19 against the accumulated branch
  `codex/fix-plan-recipe-catalog-navigation`. Review its full check results
  before integration. PR #18 is the separate accumulated merge into main.
  Recheck staging auto-deploy before any main merge. Resolve the Expo SDK 58
  alignment and recovery CI prerequisites on the exact proposed merge candidate.
- Start from family iPhone source `8064bdc` and family API source `1b3a970`,
  subject to confirmation from the Mac. Port only the Shopping feature changes
  for those surfaces. Review the complete file diffs for account deletion,
  recovery, widget identity, Calendar, auth, and dependency changes.

## Migration design for review

Use a shared Store Section revision based on `widget_devices`, the recorded
family database revision. In development, add an explicit Alembic merge
revision joining that branch and `deletion_history`. Keep the family API’s
migration chain ending at the shared Store Section revision. This lets future
development recognize the same section tables without reapplying their DDL to
a family database or applying account deletion during this rollout.

The local preview already applied the original Store Section revision above
`deletion_history`. Give the new lineage distinct revision IDs and recreate the
disposable preview from its local development baseline for candidate validation.
Before adopting this approach, verify the old Store Section revision exists
only in disposable environments. Treat any durable database carrying it as a
separate migration case. Verify the exact revision, the new DB objects, starter
sections, and unchanged existing assignments during the rehearsal.

## Candidate and rollout gates

1. Read the current Mac release record, health, backup coverage, and app/widget
   profile availability when the Mac is reachable. Keep private paths and
   signing records in the operations companion.
2. Apply the reviewed feature port in a separate release worktree. Test old
   and new mobile clients against the candidate API and household permissions.
   Validate upgrades from a populated synthetic `widget_devices` database
   and from development history. Confirm the final combined schema and one
   logical upgrade per branch. Rehearse backup, isolated restore, and rollback
   using the corresponding operator configs, including any revision pin.
3. Build and verify a standalone iOS Release using the existing signing
   identity, bundle IDs, shared groups, entitlements, and family origin.
   Validate the archive and both phones’ app/widget profile coverage. Record
   artifact hashes. Keep the current release artifact and matching receipts.
4. Seek rollout approval after reporting the exact candidates and validation.
   At rollout, take and verify a fresh backup, apply the explicit family
   revision, switch the reversible API image, and verify health and backup
   configuration before installing in place on each iPhone. Confirm launch
   and exercise WinCo plus No store, section creation and grouping, and
   ordinary widget operation. Consider reverting the image first if API
   verification fails. Database restore is a separately gated recovery step
   because it can lose writes since the backup.

## Windows preparation completed — December 18, 2026

- Family source is `cb13c25d006af5a23eead070e719ddf846695e2b` on
  `codex/family-shopping-release`. The pre-feature API and migration trees
  at `8064bdc` and `1b3a970` are identical. The candidate diff covers
  Shopping, Catalog, tests, and the shared migration.
- Family validation passed 1,022 mobile tests, TypeScript, Expo lint, the iOS
  Hermes export with synthetic configuration, 265 PostgreSQL/API tests,
  and Ruff. Local Linux API images for AMD64 and ARM64 both passed the
  isolated runtime health check. Their Docker tags are
  `meal-planner-family-shopping-local:preview` and
  `meal-planner-family-shopping-local:arm64-preview`.
- Restored a synthetic pre-upgrade backup twice and verified that the
  family-first and deletion-history-first paths produce matching schema
  dumps at `merge_store_sections`. The family-only path seeded 18 choices
  and preserved an unassigned Catalog item. It had no deletion tables.
  The prior family API was exercised on that upgraded database and retained
  the Store Section when editing the Catalog item. This supports the
  prior-image rollback path while retaining the additive schema.
- The full revised development API suite passed 416 checks. Windows skipped
  18 platform-specific cases, all covered in a separate 113-test Linux run.
  The shared revision file matches the family branch byte for byte.
- The Mac record, its backup schedule and schema pin, the native archive,
  signing, and physical phone checks still require the Mac and phones.
  Use the exact family revision and the Mac's release record for rollout.
