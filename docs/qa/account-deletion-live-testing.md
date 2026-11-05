# Isolated live account deletion acceptance — November 5, 2026

**Current status: the completed disposable environment is fully torn down at
Felipe's request. Ports, private configuration, tasks and accounts described below
are historical test records, not active services.**

Felipe approved the test-server/retry setup and disposable-account acceptance.
This is a separate test environment, not a family/public rollout.

## Prepared environment

- Branch `codex/account-deletion`; approved implementation and accepted app fixes
  are preserved. Existing development API8000 and Expo8081 remain running.
- PostgreSQL17 container `meal-planner-account-deletion-trial`, loopback55438,
  database `meal_planner_account_deletion_trial`, current `account_deletion` head.
  No family/development database data was copied into it.
- Isolated API8001, website `http://127.0.0.1:4181/delete-account/`, separate Expo
  LAN run8082. The iOS manifest reports SDK58; a compiled configuration bundle
  was checked to point at API8001 rather than the ordinary API8000.
- Three purpose-created Clerk Development test identities: web owner, phone
  owner and successor. Six synthetic households cover removal, handoff and
  sole-member purge for each owner. Each shared household requires explicit
  promotion of Test Successor; ingredient dependency repair is represented.
- Six disposable server-side widget credentials were registered and their
  initial snapshots verified. This tests API authority, not native widget UI.
- Private configuration, exact test identities, widget secrets, fixture IDs,
  process IDs and logs live under the current user's LocalAppData
  `MealPlanner/account-deletion-trial`, protected for that user and SYSTEM.
  Nothing from those files belongs in Git or public assets. `session.json`
  records the exact local run; `.env` files contain private credentials.
- `MealPlanner-AccountDeletionTrial-Retry` runs every five minutes and on user
  logon, under the current limited user, with a windowless Python process.
  Overlapping runs are ignored and execution is bounded. Initial direct and
  Task Scheduler executions passed (result0, no overdue work). `retry-status.json`
  and rotated `retry.log` contain only times/counts/safe failure types. Database
  Docker restart policy is unless-stopped; Docker Desktop must be running.
  API/web/Expo processes are separate, hidden test processes and may need manual
  restart after a PC reboot; the Mac family services were not changed.

## Safety boundary

`ACCOUNT_DELETION_TEST_SUBJECTS` restricts verified API identities and provider
cleanup to the exact prepared subjects. `ACCOUNT_DELETION_TEST_MODE=1` with a
missing/empty list denies everyone. Test configuration refuses a live Clerk key,
wrong database, host or port. Normal services have neither setting and retain
normal behavior. Direct provisioning, fresh verification, operator remediation
and retries use this guard; a rejected worker subject remains pending with a
safe error and never reaches the provider delete call. This protects the shared
Clerk Development instance as well as isolating PostgreSQL.

Clerk test identifiers use the official `+clerk_test` pattern. In Development
Test mode, code424242 verifies these addresses without sending real emails.
This is real Clerk sign-in/token/API behavior, but not proof of mailbox delivery
or production auth configuration. References:
https://clerk.com/docs/guides/development/testing/test-emails-and-phones
https://clerk.com/docs/reference/backend/user/create-user

## Validation completed

- Full API suite **300 passed, zero skipped**, on the separately named
  `meal_planner_disposable_test` database in the isolated container. The seeded
  acceptance database is never the automated-test target. Ruff passed.
- Website tests **35 passed, zero skipped** after the existing-account sign-in
  follow-up; the configured live-test build was restored afterward.
- New guard coverage includes permitted/rejected subjects, empty/missing lists,
  wrong database/live-key rejection, and a worker refusing an unapproved subject.
- Read-only reconciliation checked exactly three trial users: no missing
  provider identities, no enabled raw self-delete bypass and no unavailable calls.
- API health and website returned200. Existing ordinary services stayed running.
- Real pinned Clerk browser/UI bundles loaded under the account-only CSP. Web
  owner email-code sign-in succeeded and the authenticated API returned only its
  three synthetic households. Browser console showed no errors at that point.
- The actual review has removal for the removal household, opt-in handoff for the
  handoff household, Test Successor selected for both, and acknowledged personal
  household purge. No final provider deletion has been performed yet: the browser
  confirmation rule requires action-time approval, which is pending.
- Live review exposed a redundant sign-up link despite `withSignUp:false`; the
  account-only component now hides that footer action and disables transferable
  sign-in attempts. The vendor's required branding is preserved. Fresh signed-out
  rendering of this small follow-up remains to be reviewed after the current
  signed-in test; do not disturb its pending deletion confirmation.

## Pending acceptance

1. Web-owner deletion is now independently verified after Felipe's final click:
   completed in one provider attempt; provider404; local actor/membership/device
   removal; personal-household purge; successor ownership; correct removal and
   handoff; dependency review flag. All three revoked widget credentials reject
   access; the three phone credentials still authorize. Native cleanup is unrun.
2. Expo Go phone sign-in, Back/reopen, Cancel, household choices and final
   deletion are accepted by Felipe. Independent server/provider checks pass.
   Longer/larger-text/accessibility and installed-native cleanup remain separate.
3. For native widget/cache and Calendar-secret cleanup, use an installed native
   test build; Expo Go does not prove these native surfaces. No installed family
   app has been redirected or replaced. Device availability is pending.
4. Fresh email/MFA challenge, status reload/sign-out failure, larger text and
   accessibility, dedicated light/dark review, hosted CI and exact release-candidate
   checks remain before merge/deployment. A prior full test result does not imply
   these manual checks passed.

## Stop / resume

Use the private `session.json` process IDs and verify command lines before stopping
only owned test processes. The retry task can be stopped/unregistered by its
explicit trial name when testing ends. Do not stop the ordinary8000/8081 or Mac
family services. Keep the trial database/subject restriction and stable private
key together while accepted deletions may still be pending; reconcile/retry before
cleanup. Never remove a family account or switch a trial launcher to family data.


## Live confirmation follow-up — November 5

Felipe submitted the test email code. The first review had expired and was
reloaded with the same explicit decisions. The next real confirmation exposed
an omission in `_purge_home`: normally-created households have a restrictive
`catalog_household_seed_sets` record, which the raw SQL fixtures had not seeded.
PostgreSQL rejected household deletion and the entire acceptance transaction
rolled back. Read-only checks found zero accepted deletion jobs, the web actor
still present and all six acceptance households intact; no provider delete was
reached.

The purge now includes that internal seed ledger. All deletion-test households
use the normal starter-category seeding routine, sole-household coverage checks
ledger removal, and a schema check flags any unhandled restrictive household
foreign key. All **29 targeted deletion tests pass with zero skips** on the
separate disposable database, plus Ruff and diff checks. The earlier 300-test
full suite predates this focused fix. Only the isolated API was restarted;
family/ordinary services remain unchanged. Real final confirmation/provider
absence and native acceptance still need to be completed after this repair.
PostgreSQL17 reference: https://www.postgresql.org/docs/17/ddl-constraints.html#DDL-CONSTRAINTS-FK


## Web deletion accepted and independently verified - November 5

After the seed-ledger repair, Felipe submitted the confirmation and reported a
redirect to the website home page. Read-only verification confirms one completed
job, one provider attempt, no last error and cleared raw provider identifier.
Clerk returns structured resource-not-found for the web test identity; the phone
and successor identities remain present. The deleted local actor, memberships
and device rows are absent.

- Removal household remains with Test Successor as Owner; owner Catalog/recipe/
  Shopping contributions are gone. The surviving dependent recipe needs review.
- Handoff household remains with Test Successor as Owner; retained owner recipe
  and Shopping records have cleared creator attribution and no review flag.
- The successor's checked Shopping row stays checked with cleared checker in
  both households. Calendar integrations are disabled, have no writer credential
  and are assigned to the successor.
- Personal household is absent. All three old web-owner widget credentials
  return reconnect-required. The phone test actor and all three homes/content
  remain present, successor stays Member there, and their three widget
  credentials still authorize.

The completion screen itself was not observed before the reported redirect;
that UX, fresh signed-out rendering and the separate phone/native checks retain
their own acceptance status. No family database/account/app was touched.


## Expo sign-in / isolated-server origin follow-up - November 5

Expo Go initially reused a family session, which the prepared-subject fence
correctly excludes. Felipe then signs out and completes real sign-in with the
phone test identity. Sanitized temporary diagnostics identify `/v1/me`401 with
`TOKEN_INVALID_AUTHORIZED_PARTIES`. A diagnostic verification of the prepared
subject confirms a signed session token with no `azp` and no Origin header;
Clerk documents that the origin claim may be absent. The observed authenticated
request reaches the API despite the separate Safari health-check failure report.

Only the private acceptance launcher is adjusted: it retains the normal SDK
result for browser-origin/cookie requests and unexpected signed origins. A
missing-origin native bearer may use SDK signature/time/audience/session-type
verification without the browser-origin option only when its signed subject is
explicitly allowlisted and `azp` is absent. The normal API subject fence still
runs. Seven local adapter checks cover valid native/browser behavior, rejection
of browser headers/cookies, unknown subjects, unexpected signed origin and bad
signature. The adapter lives beside the private launcher; no repository auth
code, family API configuration, firewall or installed app changed.

This is an acceptance-server configuration correction, not completion of the
public mixed web/native auth deployment policy. Production must explicitly
review and validate native token handling alongside strict web origins before
rollout. Phone household-load confirmation and deletion are still pending.
Reference: https://clerk.com/docs/guides/sessions/session-tokens


## Phone deletion accepted and independently verified - November 5

Felipe confirms the Phone trial households load after the isolated native-token
configuration repair. He verifies Back/reopen retains all households, then
reports the Cancel and final deletion flow looked good. This acceptance is on
his iPhone in Expo Go, not a rebuilt installed family/native app.

Independent verification finds two completed jobs total (web and phone), each
with one provider attempt, no last error and cleared provider identifier. The
phone actor, memberships and widget-device rows are gone, and Clerk returns
structured resource-not-found for that identity. The successor remains in Clerk
and the app database.

Phone removal/handoff households have the same expected results as the web
trial: selected successor is Owner, removed contributions disappear and flag the
dependent recipe, opted-in content remains with cleared creator attribution,
and checked successor Shopping rows remain checked with cleared checker.
Calendar integrations are disabled, writer credentials cleared and manager
assigned to the successor. The personal household is absent. All three stored
phone widget credentials return reconnect-required.

This establishes real phone deletion UX and server-side authority revocation.
Expo Go cannot establish installed-widget cache or native Calendar-secret
cleanup; Android deletion acceptance, accessibility, public auth/origin policy,
release-candidate checks and public deployment remain separate gates. No family
account/database or installed app was changed by this acceptance run.


## Widget-presence acceptance clarification - November 5

Felipe clarifies that account deletion clears/revokes widget data/access while
preserving the OS Home Screen widget, with an "Open Meal Planner to sign in"
empty state. Inspection confirms the native cleanup calls session reset and
widget refresh, not OS widget-instance removal; current empty UI uses generic
"Set up your widgets" / "Reconnect widgets" with an Open Meal Planner action.
A sign-in-specific message is the intended acceptance wording. This note does
not claim that wording was implemented or physically reviewed. The next native
pass must verify placement retention, no prior snapshot/pending data and the
correct sign-in action on both platforms. Deleted server widget-device rows in
the acceptance results refer to credentials/bindings, not Home Screen objects.


## Signed-out widget presentation implementation - November 5

Felipe approves implementation of the widget-presence clarification. On the
existing account-deletion branch, both native stores expose signed_out from
absence of a verified session scope. Both renderers use it before shopping/count
content: small shows Sign in / Open Meal Planner; medium and large show the
sign-in instruction and app action. Existing auth-gated links are reused, and
provider/kind identifiers and OS widget placement are unchanged. Active-session
setup/reconnect states remain distinct from sign-out.

Native regressions exercise real reset/reopen, empty config/snapshot/outbox,
queued revocation and rejection of late responses/old taps; a new session does
not recover prior data. A separate test distinguishes a signed-in session with
no binding from a signed-out session.

- Android isolated production-renderer/core and instrumentation APKs compile.
  All **10 Android instrumentation tests pass** on a fresh headless Android37.0
  x86_64 emulator using real SQLite/Keystore (2.571 seconds). Only disposable
  test-host APKs are installed there; no phone/consumer app is updated.
- Focused JS cleanup/controller checks: **2 suites / 16 tests pass**. Diff check
  passes. These are the checks for this native follow-up; earlier full API and
  mobile suites are historical and not rerun for this presentation change.
- Swift core/renderer and XCTest regressions are updated, but **iOS build/XCTest
  are unrun**: the prior Mac LAN SSH connection times out and the Windows
  Tailscale client has no active state. No remote family services were touched.
- Widget placement, all-size physical geometry and opening sign-in on installed
  iPhone/Android builds remain unrun. Expo Go cannot show these native changes;
  native rebuilds are required before accepting this UI on phones.


## Separate native iPhone test build installed - November 5

Felipe requests native widget acceptance without affecting the family database.
The Mac becomes reachable at its current address. The isolated source from
6fa3042 is verified and built with separate test app/extension identities,
scheme, App Group and default/shared Keychain groups. A fresh disposable native
identity and synthetic household are added only to the fenced Windows test DB.
The specifically approved temporary private HTTPS8443/loopback8012/API8001 route
is verified; family443/Funnel settings are compared unchanged, and Felipe
confirms test HTTPS health on the phone.

All **15 updated Swift tests pass with zero failures** in a disposable simulator.
Full unsigned and signed native Release builds succeed after correcting a
certificate-CN/team-ID mismatch and using the one-shot desktop signing context;
no Keychain ACL changes. Final signatures, profile expiry/phone coverage,
embedded JS, API origin and storage-group isolation are verified. Only Meal
Planner Test is installed/launched alongside the preserved family app. Physical
widget/deletion review remains pending; this supersedes the earlier unreachable-
Mac/unrun-iOS-build status, not the remaining physical acceptance gates.
See `account-deletion-native-phone.md` for the exact boundary and steps.


## Native widget acceptance completed - November 5

Felipe accepts the installed native iPhone test: all three sizes load synthetic
Shopping/Plan data and checkoffs work, then account deletion preserves widget
placement with data-free sign-in prompts. Widget taps open the test sign-in flow,
and app reopen remains signed out. Independent backend/Clerk checks confirm native
actor/sole-household/membership/device deletion, one completed provider attempt,
cleared raw provider subject and zero pending jobs.

Only the specifically owned private test route/tunnel are retired; original Mac
Serve configuration is exactly restored and family health passes. Family and
test apps remain installed. A raw App Group database copy is denied by iOS path
access restrictions; no bypass is attempted and raw-file/Keychain audit remains
unrun. Accepted UI plus 15 passing native Swift tests do not imply direct file
inspection, physical offline-pending, Calendar-secret or Android acceptance.
See `account-deletion-native-phone.md` for the detailed final record.


## Final cleanup - November 5

Felipe requests teardown after accepted web/Expo/native iPhone tests. All prepared
provider identities are confirmed absent, with the remaining metadata-verified
successor fixture removed administratively as disposable setup. No deletion job
is pending. Only the recorded test process trees and named retry task are removed.
The named/labelled loopback55438 PostgreSQL container and exclusively owned data
volume are deleted; no family/development database is a cleanup target.

The separate native test app/widgets, its two local profiles, isolated Mac build
and current-run simulator artifacts are removed; the original family app and
Serve routing/health remain intact. Only owned temporary Windows private config,
key copies, logs, source archive, review images/QR and test-host build outputs
are removed. The local generated website returns to its unconfigured account
state. Normal development API8000 and Expo8081 retain their original PIDs. Code,
plans, QA records and shared developer/signing tools remain. Exact teardown and
its distinction from widget retention on account deletion are documented in
`account-deletion-native-phone.md`.
