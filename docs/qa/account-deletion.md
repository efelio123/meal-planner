# Account deletion implementation / audit

November 4, 2026. Branch codex/account-deletion. Direct implementation assigned
by Felipe after approval of all plan defaults. Implementation and automated validation are complete locally. Physical/live-identity
acceptance and deployment remain separate. No live family deletion or production rollout.

## Audited field / dependency inventory

- users: identity provider/subject, canonical email, display name, avatar. Erase
  the real row; short-lived provider job retains only subject until Clerk confirms.
- Creator references: households, household_invitations, catalog_items,
  household_recipes, household_meal_plan_entries, shopping_list_items and
  shopping_list_meal_plan_requests. Checked-by attribution also references users.
  Handed-off records clear author; unchosen authored content is hard removed.
- Recipes depend on ingredient rows, sections, steps; Plan rows reference recipes;
  ingredient rows and Shopping reference canonical Catalog items. Purge FK order
  explicitly. Surviving recipes losing ingredients become needs_review; never
  silently omit those ingredients from shopping review. Copied names live on
  Shopping rows; remove rows tied to deleted Catalog items and source-request
  links, not only the canonical author reference.
- household_members and household_member_permissions: remove old membership and
  grants. widget_devices, widget_check_operations: remove credentials/receipts.
- household_calendar_integrations: revoke old binding/writer/run, reset connection
  and choose another owner when the deleting user was manager. External OS events
  are outside server storage; explain retained exports before confirmation.
- Invitation recipient email is PII even in accepted/expired history. Remove the
  user's addressed invitations; pending invitations they authored are revoked,
  preserving other recipients with nullable sender attribution.
- Categories, Stores and household shopping units have no creator provenance.
  They are shared household configuration and remain in surviving households;
  sole-member household purge removes them too. Do not invent ownership/history.
- Hard purge includes inactive memberships and soft-deleted historical households
  with no remaining active users. Former-household preview reveals own counts
  only, not current membership lists/content of households the user has left.
- Rate-limit/deletion jobs and digested deny/status receipts are new scoped data;
  delete personal fields, expire minimal security data on the stated schedule.

## Handoff policy interpretation

Default is erasure, including shared user-contributed content. Handoff requires
separate explicit consent, applies only to listed contributed content, never to
personal profile/device data, and does not falsely attribute creation to the new
owner. Apple guidance does not state an exemption for this product's transfer;
this design is not a claim of store approval. Store disclosure/policy review is
still a public-release gate. Removal works independently if a handoff policy must
change later. No blanket anonymous-retention shortcut is implemented.

## Website preservation

46 allowlisted source/assets copied from the untracked apps/web in the showcase
checkout, byte-hash verified and committed as a website-only baseline here. The
original checkout and its unrelated dirty documents/workflow are unchanged.

## Implementation checklist

- [x] Approved plan / dependency audit / website baseline
- [x] Additive migration, transaction service, verification, retry/status/expiry
- [x] Existing auth/mutation gates and incomplete-recipe guards
- [x] Mobile Profile/onboarding flow, fresh verification, deletion status and local cleanup
- [x] Website deletion-flow implementation; isolated account CSP/assets
- [x] Disposable tests, automated validation and fictional browser-flow review
- [ ] Physical disposable-account review and actual Clerk web verification
- [x] Release/operations notes and explicit unverified/rollout boundaries


## Final validation — November 4

- Isolated PostgreSQL 17, container `meal-planner-account-deletion-test`, loopback
  port 55437, identity-verified database `meal_planner_disposable_test`.
  Fresh migration reached `account_deletion (head)`. Full API suite: **293 passed,
  zero skipped**, including populated migration, hard purge, handoff, dependency
  repair, strongest-factor freshness, retries/structured 404/429/5xx, concurrent
  confirmations, provisioning fencing, former-household privacy, rate limits,
  signed backup replay, expiry, downgrade refusal and explicit operator remediation.
  The final named-recipe error follow-up subsequently passed **69 targeted API
  tests** plus Ruff. The 293-test full run predates only that small follow-up;
  do not claim it reran afterward. No family database was used for these tests.
- Mobile full run: **96 suites / 1,008 tests passed**; TypeScript and lint passed.
  The subsequent named-recipe error follow-up passed **5 suites / 67 tests**,
  current TypeScript and lint. The full run is historical for that small final
  follow-up, not a claimed rerun. No mobile dependency changes were needed.
- Website: **35 tests passed**, no skips, plus JavaScript syntax checks. Both
  unconfigured and explicitly configured account builds are covered. Existing
  marketing/demo tests retain their offline/storage boundary. Website CI job added;
  hosted CI has not been run because this branch has not been pushed.
- Browser rehearsal used a **fictional-only local Clerk/API fixture** on port4182:
  independent handoff default, sole-household acknowledgment, successor selection,
  Cancel, explicit final dialog, code-verification UI, pending → completed status,
  unavailable-receipt Finish, and responsive completion at 390×844. Chrome console
  showed no errors. The embedded browser's native JavaScript confirmation stalled;
  the final UI uses a styled accessible HTML dialog, verified in Chrome. Fixture
  code/data are excluded from the generated website. This is not proof of live
  Clerk authentication, real email/MFA delivery or a real provider-account deletion.
- Whitespace/diff checks passed. No live identity, family database or installed
  phone build was changed. No domain, hosting or paid resource was created.

## Local development database

The existing loopback `meal_planner_dev` was confirmed at `widget_devices`.
A custom-format backup was saved outside the checkout, restored into a separate
throwaway database and compared by row count + content hash across 19 tables.
Only after that verification was the additive development migration applied and
head checked. The private backup location is recorded in the local temporary
`meal-planner-account-deletion-backup-verified.json` receipt; no dump or personal
records are tracked. The Mac family database was not contacted.

The private deletion secret, retry scheduling and provider-control backfill are
**not activated on the currently running development/family services**. Normal
app data now matches the schema. Enabling destructive self-service testing needs
a configured test server and disposable identities, not a test against family
accounts. Provisioning disables Clerk's bypass only after feature configuration;
this implementation has not changed provider settings by itself.

## Remaining acceptance / deployment gates

- Use disposable accounts for actual Clerk sign-in, fresh email/MFA verification,
  deletion, session expiry/reload, account switching and sign-out failure on the
  website and installed iPhone/Android builds. Never test with family identities.
- Review native headers/Back, owner picker, long households, keyboard, larger text,
  VoiceOver/TalkBack, pending/completed state, widget cache and Calendar-secret
  cleanup. API authority is revoked regardless of external Calendar permission;
  exported events remain. Native geometry is unrun, not inferred from Jest.
- Dedicated light/dark native pass and hosted CI on the exact release candidate.
  No mobile cold/no-cache run, native rebuild or store submission occurred here.
- Configure the stable private deletion key, five-minute retry scheduler and
  overdue monitoring; back up/migrate each deployment target separately; disable
  provider self-delete bypass and reconcile missing identities. The reviewed
  missing-provider CLI refuses active identities and still requires explicit
  successor/content/household acknowledgments; it never silently promotes.
- Verify public API/Clerk origins, authentication/CSP/header behavior at the chosen
  static host, and publish the web deletion URL through a later approved rollout.
  The existing private Tailscale API is not public web deletion infrastructure.
- Audit/enforce backup expiry and privacy disclosure before promising 30 days;
  review the optional handoff policy for store acceptance. No existing family
  backups were deleted. Recovery ledgers retain only protected identifiers and
  explicit decisions for 90 days, with raw provider subject only while pending.

Detailed operational commands and the required offline restore procedure are in
`docs/qa/account-deletion-operations.md`.


## November 5 acceptance setup follow-up

The approved isolated server, private configuration, disposable provider users
and five-minute retry scheduling are now prepared. Real website sign-in/review
has passed; final deletion and phone/native acceptance remain pending. These
results supersede only the unconfigured-test-environment status above, not the
remaining rollout gates. See `account-deletion-live-testing.md` for the current
300-test API / 35-test website results and exact verification limits.
