# F12 â€” one-phone native calendar sync

Prepared locally November 2, 2026 on `codex/native-calendar-sync`.
This is not a live rollout or physical-device acceptance record.

## Implemented

- Profile â†’ Calendar sync: native-stack page (`Screen layout="tab-stack"`).
  Manager setup, existing writable/new calendar, three editable meal times,
  common event length, household time zone, last success, retry, disconnect
  (Keep/Remove) and Owner manager transfer. Other members see read-only status.
- Time entry is a direct native sheet with real native root/header Views and a
  bounded scrolling body. Calendar and duration selection reuse ChoicePicker.
  No new custom modal/drag implementation or fixed navigation-height padding.
- SDK 58 `expo-calendar ~58.0.6`, class-based CalendarNext adapter. Lazy loading
  only after capability detection; Expo Go/web/older installed builds retain the
  rest of the app and explain that Calendar needs a rebuilt installed app.
- Full Calendar permission only, requested after manager Setup. No Reminders
  permission, provider password, cloud-provider SDK, paid service or background job.
- API integration migration follows `member_permissions`; new/existing homes
  default to an active creator-Owner, otherwise the earliest active Owner.
  Demotion/removal/leave/deletion invalidate authority under the household lock.
  Product-action checkboxes are unchanged.
- One authenticated writer per integration, device-only SecureStore credential,
  revision checks, persisted run authority, consistent source projection and DST
  resolution in the household zone. Existing Plan and Shopping limits are unchanged.
- Event ownership notes, local mappings and pre-create journal protect unrelated
  events. Source-only possible-export ledger prevents a replacement phone from
  blindly recreating exports before provider delivery. Native IDs/account data
  remain local; unrelated calendar contents are never uploaded.
- Automatic foreground and successful Plan/Recipe/household refresh/mutation
  triggers; work coalesces and serializes across provider remounts. Meal saves do
  not wait for calendar writes. Rolling coverage: local today âˆ’7 through +90.

## Automated validation

See the final validation entry below. PostgreSQL tests use only the explicitly
verified local `meal_planner_disposable_test`. Rebuilding this draft migration
cleared calendar test fixtures in that disposable database; no development or
Mac family content was used for tests.

The migration guard refuses downgrade when saved integration configuration
exists. No live Mac/Render migration, API restart, native-project regeneration,
phone installation, merge or push is part of this local implementation.

## Recovery behavior and limits

- A run timeout never silently grants a second writer. An outstanding native
  operation must settle/acknowledge before transfer or takeover.
- Unknown create success is recovered by a matching ownership note in the chosen
  calendar. If no matching event is visible, it remains paused; it is not retried
  blindly. Missing/changed ownership notes, moved-to-another-calendar events,
  duplicate markers and incomplete reads also pause rather than alter unrelated data.
- A replacement device recovers the same binding. After an explicit disconnect,
  choosing a separate destination creates a new binding and keeps old copies.
  That choice must be used with a different calendar to avoid intentional copies
  in the same destination. Existing exports cannot be matched by title/date alone.
- Cleanup verifies owned IDs/markers and acknowledges each completed removal.
  Retry retains partial progress. Never delete the destination calendar itself.
- Known IDs plus the integration's accumulated coverage recover older exports.
  Events manually moved beyond discoverable coverage after mappings are lost may
  need manual calendar review. Provider ID/marker behavior remains a device gate.
- A lost writer device with an unresolved run needs a separately reviewed manual
  recovery procedure. Do not clear the server fence merely to bypass that error.
- Calendar-provider default alerts, ID stability, account creation and sharing
  differ. Android app-created calendars are explicitly local-only. Prefer an
  existing shared family calendar; creating a calendar does not share it.

## Physical/native release gate â€” UNRUN

Felipe says an iPhone will be available later. Before calling this feature ready:

1. Preserve the Mac native project, bundle ID, Personal Team/signing and scene
   support in a recovery copy before prebuild. Build an installed app with the
   native module, embedded JS and the intended API URL; check both phone profiles.
2. iPhone: existing writable iCloud/shared calendar, new calendar source, full/
   denied/write-only/revoked access; ensure markers survive create/read/update/
   delete and IDs recover on reopen/provider refresh. Preserve unrelated events.
3. Samsung: existing Google/shared calendar, explicit local creation, runtime
   permissions, the same identity/mutation/retry/cleanup checks. Android trial
   installation and account access remain separate from this implementation.
4. All three meal kinds; rename recipe, move date/slot, remove, DST/zone travel,
   changes by the other family member, offline/error/relaunch, foreground sync,
   manager transfer/takeover, event edits/deletions and delayed provider delivery.
5. Confirm calendar setup/time/duration sheets, nested Back/dismiss, long results,
   keyboard, larger text, fixed actions and final scroll settling. Test the current
   appearance during development and light/dark before major deployment.
6. Take a fresh restore-verified family Mac backup and review the additive
   migration before any live rollout. Do not test against `meal_planner_trial`.

Native JS exports and passing Jest tests do not validate EventKit/Calendar
Provider operations, provider sharing, signing or native screen geometry.


## Local database approval and backup

After explicit approval, the local `meal_planner_dev` database was backed up to
`meal-planner-dev-before-calendar-sync-20261102124331.dump` in Windows temporary
storage, outside the repository. The dump was restored successfully into a
separate temporary verification database; eleven content/identity/grant table
counts matched. That verification database was removed afterward. The additive
migration then brought local development to `calendar_sync`, preserving those
same eleven counts. Every integration is disabled, with no registered writer.
No working server was stopped/restarted. The family Mac database, Render and
both installed phone apps were not changed.

## Validation results â€” November 2

- Full disposable-PostgreSQL API suite: **251 passed** on the final API changes;
  Ruff passes. The calendar migration upgrade/downgrade and backfill/guard checks
  pass against disposable schemas, including role/lifecycle and registration races.
- Full normal mobile run: **85 suites / 889 passed**, before the final
  pre-create-authority bookkeeping follow-up. The follow-up passes all **35**
  focused calendar tests, TypeScript and full mobile lint.
- Final cache-cleared mobile run on the completed implementation: **85 suites /
  889 passed**. TypeScript and full lint also pass.
- Expo dependency compatibility passes. Final-source iOS/Android JavaScript
  exports pass; these are not native builds. Config introspection verifies full Calendar access, Android read/write
  permissions and absence of Reminders permission descriptions.
- Actual Profile-stack navigation, unsupported-build/read-only state, native
  setup/time-sheet navigation, time edits and cancellation are covered in the
  router suite. Provider sharing, Calendar IDs/markers, native geometry and
  installed iPhone/Samsung operations are **unrun**.


Implementation commits: API/migration `50ca88f`; mobile `cd34fce`. Commits are
local on the feature branch; nothing was pushed, merged or deployed.

## First iPhone setup report and repair â€” November 3

Felipe confirms full access is acceptable and should stay. He reports repeated
calendar choices in Create in account, failed initial Enable, duplicated Enable
actions, and a misleading replacement/reconnect error after choosing a different
calendar. Read-only family evidence shows registration succeeded, configure
returned 422, sync remains off, and no run/export/scan/success is recorded.
The actual client passed runtime status metadata to the strict settings model.

`docs/plans/calendar-setup-recovery.md` is approved and implemented on
`codex/calendar-setup-recovery`: settings allow-list, source-ID account grouping,
same-phone partial setup recovery and a single connection action per UI state.
Final targeted validation passes **136 tests / 9 suites**, types and source lint.
The existing saved connection and full-access setting are preserved. Native
provider events are not modified by these automated checks; signed phone update
and the user's recovery/retest are next. Original historical validation above
retains its source boundaries. No backend/schema rollout is required.

Phone repair delivery: `ca3358d` passes signed physical Release compilation and
app/extension profile/signature/Keychain verification. The embedded JS contains
the expected repair marker and family API URL. Installed in place on Felipe's
phone; remote launch is awaiting unlock/open. Saved connection and family API/DB
are preserved, with no event mutations performed by tools. Physical recovery and
native event/provider acceptance remain unreported. See the repair plan for
private artifact provenance and the explicit existing-destination change flow.

After Felipe confirms unlock, remote launch of the installed calendar repair
succeeds and the family API remains healthy. Setup and event operations are
left to his explicit phone review; launch success is not provider acceptance.

## Calendar actions and refresh follow-up — November 3

Source `2622b77` makes page actions visibly outlined buttons, including Cancel,
Retry, phone settings and Disconnect/change. Meal-time entry uses shared buttons;
destructive event cleanup still requires explicit confirmation. Calendar controller
identity now follows the session/household instead of auth getter identity, with
latest committed credentials and stale-token rejection. Only an explicit pull
animates refresh; foreground and meal-change reconciliation remain enabled.

Targeted validation: **11 suites / 157 tests**, TypeScript and source ESLint pass.
Signed physical Release compilation and app/widget verification pass; the update
is installed in place and launched on Felipe's phone against the family API.
The API/database are unchanged and health passes. Physical geometry, sustained-
open behavior and provider acceptance await Felipe's review. The stale Previous
exports history flag after Remove synced meals remains a separate backend follow-up.

## Setup feedback and trigger filtering — November 3

Approved plan: `docs/plans/calendar-feedback-and-widget-today.md`.
First setup has page-scoped progress/result feedback; automatic reconciliation
never shows that popup. Disconnect is outlined with semantic red text. GETs,
shopping-review calls, ingredients/directions/cover edits and unchanged saves do
not signal calendar work. Status reads are distinct from event reconciliation.
True foregrounding and saved event-affecting changes retain the existing journal,
server-authority fences and full Calendar access.

Final targeted validation: **15 suites / 249 mobile tests**, TypeScript and source
ESLint pass. No backend/schema/family DB/calendar events are modified by tests.
Signed phone delivery and physical visual/overnight review remain separate gates.
Historical kept-export cleanup and the stale recovery flag are still future work.

Signed build delivery checkpoint: production source `be95b2b` is hash-verified in
the preserved Mac workspace. Only reviewed plugin-generated Swift source copies
are refreshed; no prebuild/dependency/API/DB change. Signed physical-device Release
build succeeds for the existing family profiles. Strict app/extension signatures,
both phone profiles, Keychain/App Group, scene lifecycle, embedded family API and
new JS/native date-selection markers are verified. Hermes stores the progress
string as UTF-16; the verification checks its actual encoding. Family health passes.

The verified installer is retained privately on the Mac and the completed build
job is removed. Both phones are unavailable at this checkpoint, so this update is
NOT installed; active phone-release metadata correctly remains on `2622b77`.
Physical popup geometry, tab navigation during setup, event-trigger behavior and
overnight home-screen rollover await phone review. No push/merge is performed.

Felipe subsequently makes his phone available and authorizes its update. Signed
source `be95b2b` is rechecked against the retained JS digest and strict app/extension
signature, then installed in place and launched successfully on his iPhone.
Family health passes and private per-phone provenance is updated. Loryn remains
on `2622b77`; no update to her phone is requested in this follow-up. Physical setup
popup, navigation/trigger behavior and overnight widget review remain pending.

## Apple integration accepted; selector scrolling follow-up — November 3

Felipe reports Calendar sync looks great and considers Apple integration done on
his installed `be95b2b` build. Record this as user acceptance of the Apple/iCloud
integration, not Android acceptance or proof of the widget's overnight rollover.
Historical kept-event cleanup remains a future feature; its existing recovery
limits and the stale-history-flag follow-up are not silently declared fixed.

The remaining report is a Calendar selector opening at medium height with lower
choices inaccessible by scrolling. It is the shared Catalog ChoicePicker, already
using a ScrollView. Apply the accepted native-sheet ownership pattern: render its
owned layout directly, preserve native root/header/footer Views, and bound every
flex container/list with minHeight:0 while keeping fixed actions outside results.
Calendar/account/event-length and related Catalog choices share the repair; keep
existing detents, search, custom-unit, Create/Manage and scoped Back behavior.

A focused regression verifies a long Calendar list and its final-choice selection,
the native-frame hierarchy, and related Catalog footer actions; actual routed
recipe/meal-plan tests cover nested returns. Physical medium/expanded detent,
keyboard and scroll-settling acceptance remain a device check after delivery.

Picker follow-up final targeted pass: **7 suites / 148 tests pass**, including
actual Expo Router recipe/meal flows, picker behavior, native-sheet lifecycle and
keyboard layout. TypeScript and source ESLint pass. No dependency/API/schema or
calendar/widget sync logic changes. Physical scrolling remains pending delivery.

Picker repair delivery: source `65de212` passes signed Release compilation and
app/widget signature, Felipe profile, storage entitlements and embedded family
API/new-picker-marker verification. The verified artifact is retained on the Mac,
installed in place and launched on Felipe's iPhone. Family health passes; active
per-phone provenance is updated and the completed build job removed. Loryn's app
remains unchanged. Physical scrolling at medium/expanded height, search keyboard
and final-row reachability after settling await Felipe's picker review. Apple's
Calendar integration acceptance remains recorded independently of this UI fix.
