# Calendar setup feedback, sync triggers and widget Today

Status: approved by Felipe November 3; implemented on codex/calendar-feedback-widget-today.
Branch: codex/calendar-setup-recovery (clean at 9dae1d0 when investigated).

## Goal

Make first-time calendar setup visibly progress and confirm success, stop syncing
from ordinary navigation/reads, and have the Plan widget follow today's date.
Keep the existing one-manager/one-phone calendar model and family data.

## Confirmed findings

- api.ts notifies Calendar after successful meal-plan and recipe requests without
  restricting the HTTP method. GETs from browsing trigger requestSync, including
  review-shopping-needs reads. CalendarSettingsPage also refreshes status on mount;
  status loading and calendar reconciliation must be distinguished.
- CalendarSyncProvider starts sync for its actual scope and on every active state
  notification. Track real foreground transitions and coalesce signals; ordinary
  tab navigation, auth getter renewal and native picker transitions are not new
  app-open sync requests.
- iOS and Android widget stores present day=0 by default and persist a raw day
  index. There is no dated manual override or midnight rollover. View-tab buttons
  also pass the current index, so they must not masquerade as a manual date choice.
- Disconnect clears the local journal/credential. Starting a separate destination
  rotates the server binding and clears its prior export ledger. There is no
  UI/archive that can later clean a retired binding.

## Proposed implementation

### First setup feedback and button styling

- On confirmed Enable sync / Finish initial setup, show a small progress popup
  with ActivityIndicator and "Working on calendar sync…". It belongs to the
  Calendar sync page under Profile, not a global modal; the app's native tab
  navigation stays available. Use the existing tab-stack Screen/safe-area owner.
- Disable conflicting setup controls while this operation runs. Navigating away
  neither cancels OS work nor creates another connection. Preserve operation state
  per user/household/controller; clear it on actual scope change. Display its
  current result when returning, without replaying the popup on later app opens.
- Show "Calendar synced successfully" only after configuration AND initial
  reconciliation/finish succeed (including an empty meal plan). A partial failure
  remains a failure with a button to retry the saved destination; no success on a
  swallowed error or merely registering/creating a calendar.
- Show success with a visible Done button; errors get a clear Retry/Close path.
  Automatic opening/foreground/meal-change sync never shows this setup popup or
  the generic white Working text. Keep quiet status/Last synced and real errors.
- Disconnect or change calendar remains an outlined button with semantic red
  destructive text. Retain the explicit Keep/Remove confirmation.

### Only relevant calendar sync triggers

- Automatic reconciliation: initial active app/household load, a real return to
  the foreground, and successful saved changes that affect an exported event.
  Explicit Sync/Retry, setup, disconnect cleanup and saved calendar settings remain
  intentional user actions. No polling or navigation-triggered sync.
- GET/list/detail/search/review calls never emit a calendar mutation signal.
- Relevant changes: add/remove/move/change a planned meal; change its recipe/title
  or leftovers/restaurant detail; rename a recipe used by calendar entries; change
  household name/time zone or calendar meal times/event duration. Use current
  projected event fields as the contract, not all recipe/catalog form fields.
- Exclude ingredient quantities, directions, recipe sections/photos, catalog,
  shopping, theme, week browsing and identical/no-op saves. Compare relevant
  persisted before/after values rather than treating any PATCH as a change.
- Narrow operation notifications, ignore other households, coalesce bursts and
  preserve the existing journal/run fences and credential-generation guards.
  Calendar-side writes remain conditional on actual projected differences.
- Returning to Profile may load connection status; it must not reconcile events
  or display setup progress merely because that screen mounted.

### Widget follows Today

- Default selected date is today in the household time zone used by the snapshot,
  found by matching ISO dates rather than using the first weekday/index zero.
- Proposed manual behavior: a tapped date overrides Today for the rest of that
  household day. At the next midnight, return to Today. Switching Shopping/Plan
  tabs does not create or prolong a manual date override.
- Store the selected ISO date plus selection's day, not just a week-relative index;
  validate on every render/refresh and after timezone/week-start/snapshot changes.
  Treat legacy bare day values as no manual selection. Preserve shopping paging.
- iOS: prepare future timeline entries for midnight from valid cached dates, with
  appropriate next-refresh policy; date rollover must not require app launch or
  a network fetch. Android: implement equivalent date resolution plus supported
  date/time/time-zone/update triggers using the existing Glance/worker structure.
- Respect cache/credential expiry and unavailable next-week data. Never relabel
  yesterday's meals as today's meals; refresh or clearly show unavailable data.
  Do not promise exact-to-the-second OS delivery; avoid exact-alarm permissions,
  a new service, or minute polling just to update the day.

## Kept calendar entries: answer and boundary

Today, while the old binding is still retained, reconnecting to the ORIGINAL
calendar with Recover existing meal exports, then Remove synced meals on disconnect,
can recover and remove verified entries, subject to provider visibility/ownership.
After explicitly starting a separate destination and keeping old copies, the app
has no supported cleanup path for that retired binding; manual removal is required.
Do not imply that disconnecting the NEW calendar will remove the OLD calendar's
entries. Do not delete an entire calendar, guess ownership from titles, or reset
live recovery state. Explain this consequence before keeping old copies.

A future "Previously connected calendars / Remove saved meal exports" feature
would retain scoped historical destination/binding/mapping/coverage records,
preview confirmed owned events and require explicit cleanup confirmation. That
needs a separate approved protocol/data-lifecycle plan. Record it as future work;
this plan does not implement historical cleanup or perform any real deletion.
The stale Previous exports flag after completed cleanup also remains a separate
backend follow-up; do not silently clear authority/history in these UI fixes.

## Affected areas

Calendar screen/provider/controller, shared semantic button styling, request and
mutation notification boundaries, relevant meal-plan/recipe/household mutations;
iOS WidgetCore/Widgets timeline and Android WidgetCore/Glance date updates; focused
tests and Calendar/widget QA docs. No new dependency, migration or backend schema
is proposed. Use a new focused branch off the existing repair branch for this
follow-up, preserving all committed phone-repair work. No merge/deploy implied.

## Validation and delivery

After the intended changes are complete, coordinate targeted API-client,
provider/controller, screen and actual router tests; TypeScript/source lint;
iOS native store/timeline date tests and Android native date/store tests. Cases:
GET/navigation do not sync, relevant saved change does, no-op/unrelated edit does
not, real foreground once, burst coalescing, scope change, setup success/failure/
retry/navigation, red outlined button and popup safe-area/frame reachability.
Widget cases: midnight, same-day manual date, next-day reset, DST, time-zone change,
week boundary, custom week start, legacy state, offline/stale snapshot, credential
expiry, multiple sizes and tab switching without manual-date mutation.

Compile signed app/extension from verified source and validate both phone profiles,
family API origin, embedded JS and storage entitlements before any later delivery.
Actual phone setup feedback, foreground behavior and overnight widget review are
separate device acceptance checks. No live database/calendar-event actions during
implementation validation. Historical full-suite results remain historical.

## Decisions for review

- Manual widget day selection lasts until the next household midnight (recommended).
- Historical kept-export cleanup is future work; add clear consequence wording now.
- Felipe approved this plan and direct implementation November 3.

## Official references consulted

- Expo SDK58 Calendar (~58.0.6): https://docs.expo.dev/versions/v58.0.0/sdk/calendar/
- Apple WidgetKit timelines: https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date
- Android Glance state/updates: https://developer.android.com/develop/ui/compose/glance/glance-app-widget

## Implementation and validation

The Calendar request boundary only signals relevant mutations, using persisted
before-values from recipe/meal/household editors for no-op detection. Recipe rename
signals check exported mappings. Reads, shopping-review work and unrelated recipe
content are quiet. Only genuine background-to-active transitions sync, excluding
native inactive/active cycles. Signals coalesce; identical settings do not reconcile.

Initial setup owns explicit controller feedback until acknowledged, survives page
navigation, reports success only after a complete run, and retries saved unfinished
work. Screen's fixed footer preserves the tab-stack safe-area frame/native tabs.
Automatic sync is quiet. Disconnect is outlined with semantic red text. Kept-copy
consequences are explained; historical cleanup remains future work.

iOS precomputes future midnight/expiry timeline entries. Android uses dated manual
selection, local midnight work without network constraints and date/time-zone
broadcasts; fetched snapshots reschedule household midnight. No exact alarm, new
dependency, project regeneration or migration. Legacy raw indices are ignored;
expired/outdated weeks never masquerade as Today. Shopping paging is retained.

Final validation: **15 suites / 249 mobile tests**, TypeScript and source ESLint
pass. **13 iOS native XCTest cases** and **8 Android instrumentation cases** pass;
real extension and renderer compile. Initial failures exposed a Swift initialization
error, duplicated mock property, Jest dynamic-import incompatibility and assertions
needing persisted baseline arguments; corrected before the passing final checks.
Automated/native storage tests do not prove physical popup geometry or an actual
overnight home-screen transition. No live calendar events or DB changes in tests.
Signed delivery and physical acceptance are recorded separately in QA.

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

## Apple acceptance and picker follow-up

Felipe accepts Apple Calendar integration on the installed `be95b2b` build and
requests one focused UI repair: long calendar choices must scroll at medium
height. The shared ChoicePicker retains native sheet detents but now owns its
frame directly, preserves root/header/footer native Views and bounds its scroll
body. See Calendar QA for targeted validation and physical scroll acceptance.
Android acceptance, overnight widget review and historical cleanup stay separate.

Picker repair delivery: source `65de212` passes signed Release compilation and
app/widget signature, Felipe profile, storage entitlements and embedded family
API/new-picker-marker verification. The verified artifact is retained on the Mac,
installed in place and launched on Felipe's iPhone. Family health passes; active
per-phone provenance is updated and the completed build job removed. Loryn's app
remains unchanged. Physical scrolling at medium/expanded height, search keyboard
and final-row reachability after settling await Felipe's picker review. Apple's
Calendar integration acceptance remains recorded independently of this UI fix.
