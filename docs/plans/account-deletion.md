# Account deletion — mobile and website

Status: implemented locally November 4, 2026; Felipe explicitly assigns implementation to
this chat ("yep that makes sense, start implementing").
Planning branch: `codex/account-deletion-plan`. Implementation branch:
`codex/account-deletion`, preserving accepted `4fbcae2` and the approved plan.
No family rollout or live identity deletion is authorized by implementation.

## Goal and confirmed decisions

Let someone permanently delete their Meal Planner account from Profile or the
existing product website, while letting them explicitly hand their contributions to their household.
Content removal is the default; household continuity must not silently override
their deletion choice.
Finish this v1 requirement before the next release candidate.

Felipe confirms:
- When the only owner deletes their account and other members remain, let them
  choose the next owner during deletion. Do not silently promote someone.
- Include the web deletion flow on the existing website; reinstalling the app
  must not be required.
- Offer an explicit contribution handoff; remove contributions unless the user
  chooses to leave them with the household. Owner succession and content handoff
  are separate decisions.

## Proposed experience

Mobile: Profile → My account → visible destructive **Delete account** button →
Delete account page. Reuse the existing Profile native stack, shared Back,
`Screen layout="tab-stack"`, buttons, theme roles and reachable scrolling layout.
Supporting code/tests live under `src/features/account-deletion/`; route files
stay wrappers. Full consequence review is a page, not a short modal sheet.

Website: footer **Delete account** → `/delete-account/`, with the same branding,
consequences and backend flow. Show deletion information before sign-in. Then use
existing-account email-code sign-in (no forced signup), show the signed-in email,
and offer Switch account. This is a real-account flow, visibly separate from the
fictional demo. No household/member data is disclosed before authentication.

Both clients:
1. Load a deletion preview covering ALL the user's households, not just the
   selected household. Clearly distinguish account deletion from Sign out.
2. Show shared households that will remain. For each where the user is the last
   owner, require selection of an active member to become owner. Promote within
   the final deletion transaction; Cancel makes no ownership changes. No response
   or approval from the new owner is required.
3. If the user is the only active member, propose deleting that household and
   all its content. List its name and counts in the review; require explicit
   acknowledgement of this consequence. Never silently delete a shared household.
4. For each surviving household, show **Remove my contributions** by default
   and an unchecked **Leave my contributions with this household** choice. Explain
   exactly which recipes/Catalog items/planned meals/Shopping rows it covers,
   including archived records. The handoff cannot include profile/email/device
   information. Choosing the next owner does not implicitly choose handoff.
   Preview dependent records affected by removal; refresh if this graph changes.
   Confirm intent with one acknowledgement and **Delete my account**.
5. Require fresh identity verification when needed: Clerk email code for our
   current passwordless accounts, with a server-enforced maximum age of ten
   minutes. No password field, cancellation penalty, or support-only deletion.
6. Show progress; disable duplicate submission. On confirmed acceptance, remove
   local account data and leave authenticated navigation. Show **Account deleted**
   only when app-data and Clerk cleanup both finish. Otherwise clearly say
   **Deletion in progress**, with retryable status; never imply nothing happened.

Deletion is irreversible after confirmation. A later signup with the same email
creates a new account with no former memberships, invites or device authority.
There is no grace-period reactivation that restores deleted access.

## Data handling and ownership

- Hard-delete the real local user row and personal profile fields; delete the
  Clerk user server-side. Deactivation or only setting `deleted_at` is not the
  completed feature. Do not contact Clerk from inside a database transaction.
- Personal profile and authentication data are erased in both content modes.
  Apple's guidance explicitly includes shared user-generated content; do not
  claim that anonymous attribution alone satisfies deletion. The opt-in handoff
  is an explicit product choice, not an assumed store-policy exemption; validate
  the exact transfer/retention disclosure against store requirements before
  claiming public-release readiness. If that check rejects the proposed handoff,
  revise the plan with Felipe before implementation of a different policy.
- **Opt-in handoff:** keep the explicitly selected household's contributed
  content, unlink its deleted author, and leave it held by the household. Do not
  rewrite history to pretend the successor created it. An additive migration
  permits nullable author/checker references and ON DELETE SET NULL where
  appropriate; preserve checked status/checked_at while clearing checked_by.
- **Default removal:** hard-purge recipes and their sections/ingredients/steps,
  Catalog items, planned occurrences and Shopping rows recorded as created by
  this user. Existing archive/soft-delete actions do not constitute erasure.
  Do not cascade-delete another person's whole recipe/household to satisfy FKs.
  Purge a removed recipe's planned occurrences; unlink private shopping-review
  request/source metadata without deleting other members' independently created
  Shopping rows. Remove ingredient rows referencing a removed Catalog item and
  any Shopping rows that cannot exist without that canonical item, with explicit
  preview counts for these dependent effects. Keep surviving recipes visible
  and editable with a needs-review state when ingredients were removed. An empty
  or incomplete survivor must not be offered as a valid new meal or silently
  treated as having no shopping needs; show which recipe needs repair in Plan/
  review until its ingredients are corrected. Include those guards in this scope.
- Inventory every FK and copied label/reference before coding, including notes,
  source URLs, archived history and review/idempotency metadata. Nulling one FK
  is not proof its copied personal data was removed. Recorded creator is the
  current provenance boundary; do not fabricate authors for unattributed legacy
  household configuration (categories/Stores/units) or claim edit-level authorship
  the app does not record. Complete and review the field-level data inventory,
  legacy-data handling and store-policy handoff gate before implementation; any
  change to the stated removal semantics comes back to Felipe as a plan revision.
- Remove the user's memberships, per-member permissions, widget devices,
  checkoff receipts and personal request metadata. Revoke/scrub invitations
  addressed to the verified account email, including historical PII. Revoke
  pending invitations created by this user; retain other recipients' records
  only where needed for their household, with the deleted sender unlinked.
- Handle references in deleted households and removed memberships too. The
  existing Delete household action is soft deletion; this plan must purge a
  sole-member household's dependent tables in verified FK order, not reuse its
  soft-delete result as proof of erasure. Include historical households with no
  remaining active users when removing the account's otherwise retained data.
- If this user manages calendar sync, choose a remaining owner (prefer their
  explicitly chosen successor when applicable), disable sync, rotate the binding
  and revoke the old writer/run authority. The new manager must set up their own
  phone. Other members' widgets continue; this user's widget credentials stop.
- Previously exported calendar events live in the user's calendar provider, not
  the app database. Explain that those entries remain and may need deletion in
  Calendar. Account deletion must work from the web or with calendar permission
  denied. Do not remove unrelated events or promise to erase offline devices.
- Clear local household/draft/search state, account-scoped storage, native widget
  snapshots, pending checkoffs and calendar binding/secrets on this device. Other
  devices must lose API/widget access immediately and clear cached data when
  they next run/connect; remote deletion of a powered-off phone is not promised.
  Reuse sign-out cleanup, but do not let a failed Clerk sign-out resurrect a
  locally deleted account or fall back to the existing household error screen.
- Widget presence clarification (Felipe, November5): account deletion/sign-out
  must preserve the placed Home Screen widget. Delete only its account data,
  cached snapshots, pending checkoffs and credentials; server-side widget-device
  deletion means revoking a binding, not removing the OS widget instance. Show
  a data-free signed-out state such as "Open Meal Planner to sign in" that opens
  authentication. The user can remove a widget manually; app uninstall is
  separate from account deletion. Do not programmatically remove placed widgets
  during account cleanup. Devices that are offline update when they next run/
  connect. Native review must confirm placement survives, no old household data
  remains, and tapping opens the app's sign-in flow.

## Backend safety and interrupted operations

- Add a self-only preview and deletion endpoint, plus scoped deletion-status
  polling. Resolve the actor from a verified session, never a supplied user ID.
  Preserve the verified session ID/factor-verification-age claims: the current
  CurrentIdentity drops these. Enforce fresh verification in the API, not only
  in a client hook. Installed Python SDK lacks the JS `has()` helper, so implement
  and test the documented verified-claim policy explicitly; fail closed on
  missing/stale claims and support email reverification on Expo and web.
- Preview is advisory. On confirmation, lock affected households in stable UUID
  order using the existing administration serialization contract; revalidate
  membership, sole-member counts, owner counts and successor eligibility. A
  changed preview returns a refresh/review conflict before any irreversible work.
  Recheck the deleting user at mutation boundaries so an in-flight request cannot
  recreate content/membership after deletion. Include create/join invitation races.
- One transaction records a durable deletion job (independent of the user row’s deletion),
  blocks future provisioning for
  this verified provider subject, applies chosen ownership transfers, revokes
  authority and removes app-owned data. Use a keyed subject digest for the deny
  receipt; retain the raw Clerk subject only while provider deletion is pending.
- After commit, attempt `get_clerk_client().users.delete(user_id=...)`. Treat a
  verified provider user-not-found as already complete; timeouts/429/5xx stay
  pending. A bounded scheduled retry command using the existing PostgreSQL job
  record survives process restarts; do not rely solely on FastAPI BackgroundTasks,
  client polling or an in-memory task. No Redis/paid queue is needed. Track attempts,
  next retry and safe failure codes, and surface overdue work to operators.
- If Clerk deletion succeeded but the response/final database update was lost,
  retry safely. Never roll back into active access after local deletion commits.
  Repeated taps/requests are idempotent; completion cannot target a newly signed-up
  account that happens to use the same email.
- Give the client a random, limited-purpose deletion-status receipt with a stored
  hash, bounded lifetime and state-only response. Preserve it across sign-out;
  keep it out of URLs/logs and never accept it as normal API or deletion authority.
- Prevent Clerk frontend/account-portal Delete controls bypassing the orchestrator:
  verify/disable `delete_self_enabled` for managed app users (supported by installed
  SDK). Use the app/web flow for user deletion. Document that privileged operator
  deletion must use the same command with explicit successor choices, not a raw
  dashboard delete. Add a read-only reconciliation check for unexpected missing
  provider users; ownership exceptions require explicit operator remediation,
  never silent promotion. No unsigned/public webhook or unrelated sync system.
- No-cache responses and no token/PII/body logging. Rate-limit preview, confirm,
  status and failure retries. Require bearer tokens and exact authorized web
  origins; add narrowly scoped CORS for the account flow, never wildcard origins.

## Website integration and dependencies

The existing website is present at `Documents/Projects/meal-planner/apps/web`,
on `codex/product-showcase-demo`. It is UNTRACKED in that separate worktree,
with other uncommitted docs/workflow work. This checkout does not contain it.
Preserve that work exactly. Before implementation integration, capture/review a
focused website baseline commit in its own branch; do not switch that checkout
to old mobile code, discard files, or merge unrelated trial configuration.

The site is static HTML/CSS/browser modules with a small Node build and no runtime
packages. Add account-only assets, using the official vanilla Clerk browser SDK,
not a wholesale React/Next migration. Include the SDK’s required UI bootstrap
only on the account route. Pin supported exact browser bundle versions after a
small compatibility check; approval covers that scoped dependency only. No mobile
or API upgrades are proposed (Expo 58 / @clerk/expo 4.14.1, Python Clerk 7.0.0).

Keep demo modules/storage, synthetic data and marketing routes independent. The
current global CSP has connect-src 'none'; account authentication needs a separate
route policy for exact Clerk/API origins. Keep the demo's strict policy intact;
verify deployed header precedence rather than adding a looser meta tag. Only
public Clerk publishable/API configuration can reach browser assets. Use memory
for tokens, no household data in demo storage, no new tracking or analytics.

A public website cannot delete accounts through a Tailscale-only API for general
users. Implement/test locally against the right test environment; public launch
requires the later approved public API/Clerk origin and static-host setup. No paid
domain, hosting, publication or live family rollout is authorized by this plan.

## Proposed retention policy — review before promises

- Live profile data and contributions selected for removal are erased on acceptance; identity cleanup normally
  finishes immediately. Persistent provider failures are shown as pending and
  retried, with operator attention after 24 hours; do not falsely report success.
- Recommend backup retention of at most 30 days and minimal security deletion/
  idempotency receipts for 90 days, with no names/emails and restricted access.
  Treat keyed subject digests as protected pseudonymous data, not anonymous data. Keep pending provider identifiers only until
  completed; purge completion receipts/status tokens on their stated schedule.
- Audit actual Mac/local/Drive/host backup copies and logging first. Do not promise
  30-day expiry until retention is enforced and tested. Backup restore must replay
  deletion receipts before enabling access, so it cannot resurrect erased users.
  The digest key must remain available for that restore window and stay private.
- Retention changes and deletion of existing family backup files need a separate
  reviewed operational rollout. Planning/testing uses disposable accounts and DBs;
  never test Delete account against Felipe, Loryn, their father or live family data.

## Delivery and validation

Implementation owner follows AGENTS.md: coding agent after plan approval, unless
Felipe explicitly assigns implementation directly to this chat. Resolve the
field-level inventory and Apple handoff-policy gate first; do not start broad
implementation from an unresolved retention assumption. Preserve all
accepted work from `4fbcae2`; create a focused implementation branch from this
plan. Coordinate the untracked website baseline first. Deliver backend/migration,
mobile and website in focused commits, then one coordinated validation pass.

Required validation:
- Full disposable-PostgreSQL suite: fresh/populated migration, explicit-handoff
  preservation/default removal/dependent-record repair/nullable attribution,
  sole-user purge, all-household transfers,
  removed/deleted history, tenant isolation, concurrent owner removal, join/create
  races and in-flight writes. No family database writes. Refuse unsafe downgrades.
- Provider fixtures: fresh/stale/missing verification, invalid receipt, timeout,
  404/429/5xx, duplicate requests, crash after DB commit or provider success,
  worker restart/leases, same-email new account and stale JWT provisioning denial.
- Mobile Router/state: Back/Cancel are non-destructive, successor and independent
  opt-in content-handoff selection,
  confirmation/progress/pending/completion, sign-out failure, account/session
  switching, widget/calendar cleanup and no stale navigation. Phone review of
  keyboard, larger text, VoiceOver/TalkBack and light/dark before deployment.
- Website build/tests and browser review: existing-account sign-in, no forced app
  install, independent demo/storage/CSP, wrong account, expired session, successor
  selection, pending/reload and confirmation without leaking personal data.
- Scheduled retries, expiry and deletion-aware restore rehearsal; final types,
  lint, full mobile checks and hosted CI on the exact release candidate. Verify
  iPhone/Android with disposable accounts; installed builds/rollout are separate.

## Approved defaults (confirmed before implementation)

1. Delete the household/content when the deleting user is its only active member,
   with explicit acknowledgement; preserve other members’ content and only retain
   the deleting user’s contributions when they explicitly choose handoff. A remaining
   sole Member from historical inconsistencies needs review,
   not an unannounced household purge.
2. Keep previously exported calendar events, with clear manual-removal guidance;
   deletion never requires calendar permissions or the original syncing phone.
3. Adopt the 30-day backup / 90-day minimal receipt target only after verifying
   storage and recovery behavior. The existing backup schedule is not yet audited.

## Official references checked November 4

- Apple account deletion: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
- Google outside-app path and retention disclosures: https://support.google.com/googleplay/android-developer/answer/13327111?hl=en
- Clerk verification: https://clerk.com/docs/guides/secure/reverification
- Clerk browser SDK: https://clerk.com/docs/js-frontend/getting-started/quickstart
- Clerk Python deletion/delete_self_enabled: https://github.com/clerk/clerk-sdk-python/blob/main/docs/sdks/users/README.md
- Installed @clerk/expo exports useReverification; Python 7.0.0 supports users.delete,
  delete_self_enabled and verified fva/sid claims. No SDK upgrade was performed.


## Approved isolated acceptance setup — November 5

Felipe approved configuring the test server/retry worker and proceeding with
real sign-in/disposable-account checks. Use a separate PostgreSQL container and
`meal_planner_account_deletion_trial` database on loopback port55438, API8001,
website4181 and a separate Expo run8082. Existing development/family services stay
running. Private configuration and logs live outside the repository; no keys or
test identities are committed. Prepare Clerk Development test identities only.

A small defensive test-only subject allowlist also protects the shared Clerk
Development instance: once configured, both verified API identities and provider
cleanup jobs must match the explicitly prepared test subjects. It fails closed
for an empty list, a live Clerk key or an unexpected database target. No normal
API behavior changes when this optional test setting is absent. Validate the
guard, worker exclusion and actual origin/auth behavior before phone deletion.
The user performs or specifically approves any final real account deletion.
Retry scheduling is restricted to this local test environment. This is not
permission to migrate/deploy family services, publish the website or change
family provider identities.
