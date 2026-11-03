# Calendar setup and partial-connection recovery — November 3, 2026

Status: implemented and validated; signed update installed and launched on Felipe's phone. Physical calendar recovery/provider review remains pending. Branch
`codex/calendar-setup-recovery` starts from merged main `225b62c` with a clean
worktree. Felipe confirms keeping the full-access request; do not reduce the
permission or replace automatic sync with manual export.

## Report and confirmed cause

Felipe selects Create a Meal Planner calendar, chooses Home in Create in account,
and enables sync. Setup fails. Choosing an existing family calendar then shows
reconnect warnings and rejects the destination change. Screenshots also show
duplicate Enable sync actions and identical calendar/account choices.

The account picker is built from writable calendars instead of unique source
accounts. Home/Work/etc. are calendars in the same iCloud account. The adapter
already resolves the selected calendar's actual source, but the UI presents
those representative calendars as if they were separate accounts.

The initial configure payload spreads the complete CalendarStatus object because
`draft ?? status ?? defaults` returns status at runtime. TypeScript's structural
typing does not strip extra fields. The API correctly forbids those fields and
returns 422 after writer registration and native calendar creation/journaling.
Read-only local model validation reproduces that failure; a settings-only payload
validates. Keep strict server validation.

Read-only Mac evidence: one successful writer registration, one configure 422,
sync off, registered writer present, revision 2, no pending run, no successful
sync, no scan range and zero possibly exported meal IDs. This does not inspect
or delete phone events. The app may have created its new empty calendar already.

The resulting saved journal/writer is a partial setup. The current connect guard
rejects even a same-phone retry. The screen renders linked controls alongside
its still-open setup form, and the generic reconnect copy talks about another
phone even for this phone. No server guard or saved fence should be bypassed.

## Proposed changes

1. Explicitly project only breakfast_time, lunch_time, dinner_time and
   duration_minutes from status/drafts; allow-list configuration fields at the
   API serialization boundary as defense against structural-type extras. Cover
   initial Enable, later Save and re-enable. No schema/API contract loosening.
2. Retain real native source IDs and group writable calendar choices by source
   identity for Create in account. Show each account once (iCloud in this case).
   With one account, show a simple Create in iCloud summary; show an account
   picker only when there are multiple eligible sources. Do not group by title
   alone, which can merge different accounts. Existing-calendar selection still
   lists calendars, including shared calendars.
3. Represent setup, partially linked/off, syncing, remote writer, and pending
   recovery as distinct UI states. Render one primary action for the current
   flow. Reconcile actual saved/server state after a failed attempt instead of
   leaving a stale form combined with linked controls. Keep native-header
   `Screen layout="tab-stack"` ownership and existing shared sheet/picker layout.
4. On the same phone, resume/retry the existing saved destination without
   re-registering a second writer or creating another calendar. Permit explicit
   disconnect/change through the existing Keep events / Remove synced meals
   choices. Pending or uncertain native work must still recover/settle first;
   retain source ownership markers, run fencing, journal and credentials.
   Do not silently switch to the other calendar or clear partial state.
5. Distinguish same-phone setup recovery from actual phone replacement in copy.
   Show actionable retry/change controls and reserve Open phone settings for
   actual permission problems rather than request-validation conflicts.

## Affected areas / limits

Mobile calendar screen, controller, native source projection, API serialization,
and their supporting tests; existing permission/native-sheet/layout contracts.
No new library, dependency upgrade, migration, backend permission change,
provider password, server-force-unlock, or manual live DB reset. Preserve family
app/widgets and Loryn's deferred update. Existing phone calendars are never deleted.
If inspection during implementation reveals a necessary backend or recovery
protocol change, revise this plan before expanding scope.

## Validation and delivery

Complete the repair before one coordinated targeted pass. Add meaningful tests
for real serialized configure bodies with status-shaped input; initial create
failure after registration/journaling; safe retry/reopen; same-phone reconnect;
explicit destination change; preserved pending/uncertain work; source-ID account
grouping; and one visible primary action per state. Keep existing manager/scope,
permission, no-duplicate and owned-event cleanup regressions. Run affected mobile
suites, TypeScript/lint and a native Release build; report device acceptance
separately. Do not run destructive tests against the Mac family database.

After validation, verify signatures/profiles and family API URL, install the
phone fix in place, then have Felipe resume the saved calendar or explicitly
change it. First confirm setup succeeds and avoids duplicate calendars/actions.
Use a separate test calendar for create/update/delete and repeated-sync checks.
Preserve the currently saved partial setup until the reviewed recovery flow is
available; no external calendar mutations during this investigation.

## Open questions

None needed to begin the reviewed repair. Full calendar access remains approved.
Felipe chooses whether to keep the newly created Meal Planner destination or
explicitly switch to the existing shared calendar when recovery is available.

## Implementation and validation

The settings-only projection is used for drafts/controller writes and the actual
API JSON boundary. Native destinations retain source IDs; Create groups by real
source identity, using a single-account summary or a multi-account picker. The
existing-calendar picker remains a calendar list. Full access stays unchanged.

Failed operations refresh persisted/server state. Same-phone retry uses the
saved journal/credential/destination; it does not create/register again. The
screen shows Finish calendar setup for a linked-but-disabled connection and
Resume calendar sync for unfinished work, suppressing the stale setup form.
Actual replacement copy is limited to a different writer. Permission-only
errors receive phone-settings guidance. Pending create/run state remains fenced
and cannot be discarded by a settings save or keep-events disconnect.

Final targeted pass: **9 suites / 136 tests passed**, zero failures/skips;
TypeScript and source ESLint pass. Coverage includes the actual serialized API
payload, failure after registration/calendar creation, reopen/retry, lost enable
response, explicit disconnect/change, account grouping and native source mapping,
permission classification, UI actions and existing router/reconciliation tests.
The first pass exposed a Jest dynamic-import limitation and a state-effect lint
violation; a small injectable SDK boundary preserves the production guarded lazy
import, and form closure happens in the operation callback. Final checks pass.
No dependencies, API code, migration or persistent database state changed.
Signed Release compilation, installation and physical recovery remain pending
at this source checkpoint; historical full-suite results are not rerun claims.

## Signed phone update

Source `ca3358d3231fd34d7441f1175acbb761bdb733bb` is transferred as an exact mobile-only
patch to the preserved Mac review workspace. Normalized hashes match all eight
committed production TypeScript files (Git archive applies CRLF checkout rules).
The prior signed family app is preserved before replacement; no native project
regeneration, dependency install, API restart or migration is performed.

Signed physical-device Release build succeeds. App/widget strict signatures,
certificate/profile coverage, shared Keychain/App Group, embedded family HTTPS
443 URL (temporary 8443 excluded), scene lifecycle and the new Finish calendar
setup JS marker pass verification. The app installs **in place** on Felipe's
phone only. Launch is blocked solely by the phone lock; unlock and open manually
or resume launch after Felipe confirms availability. The completed build job is
removed, signed/recovery artifacts are retained privately, and the existing
calendar journal/authority is preserved. No calendar events are changed by tools.

For the reviewed partial setup, the new screen should offer Finish calendar setup
for its saved calendar. Choosing the existing shared destination instead requires
Disconnect or change calendar, an explicit Keep events / Remove synced meals
choice, then setup with the new calendar. Native retry, source-picker geometry
and actual provider writes/cleanup still require Felipe's phone review. Loryn's
previously deferred update remains untouched. Changes are committed but not
pushed/merged as part of this implementation request.

Felipe subsequently confirms the phone is unlocked. The installed repair launches
successfully through devicectl and family API health passes. Private installation
and active-release records now reflect launch success. No setup/enable/sync or
calendar-event action is invoked by tools; physical recovery review is pending.

## Requested action/refresh polish — November 3

Felipe requests visibly button-shaped actions throughout this calendar slice,
including Disconnect/change, Cancel setup and Retry, and reports periodic page
refreshing. This is a focused follow-up to the approved repair. Reuse one shared
outlined SecondaryButton alongside existing PrimaryButton; apply it to calendar
page actions, time selection and the time-entry sheet's Cancel/Save frame.
Keep destructive choices inside explicit native confirmations.

There is no interval timer in Calendar sync. The installed Clerk Expo useAuth
wraps getToken in a fresh function on auth renders. The Calendar provider depends
on that function identity and recreates its controller, re-running page/status
loads; Screen also binds the pull-refresh spinner to every busy background task.
Stabilize only Calendar's token callback by actual session/household scope, always
calling the latest committed getter and rejecting results after scope changes.
Keep app-open/meal-change sync. Show pull-refresh animation only for a user's
pull, preserving drafts and keeping background refresh quiet. Test identity,
fresh/stale credentials, original sync signals and manual/background UI states.
No new timer, dependency, backend/schema change or existing-event mutation.

The separate stale Previous exports history flag is confirmed and still pending
its own reviewed backend follow-up; do not reset live calendar state in this UI
polish or silently discard recovery coverage.

Follow-up validation: 11 targeted suites / 157 tests pass, plus TypeScript and
source ESLint. This includes controller stability across auth renders, newest
credentials and stale-session rejection, foreground/meal-change sync, absence
of scheduled refreshes, visible button actions, explicit disconnect confirmation
and manual-only pull-refresh animation. Signed update and physical review pending.

Follow-up phone delivery: source `2622b77` passes signed physical-device Release
compilation and app/extension signature, profile, Keychain, scene and family API
verification. Eleven production files match committed source hashes. The previous
signed app is preserved; the update installs in place and launches on Felipe's
iPhone. The completed build job is removed and private artifact/provenance records
are updated. Family health passes. No API/database/native project changes or
calendar-event actions are performed by tools; Loryn's update remains deferred.
Physical button geometry and sustained-open refresh review remain pending.
