# Consumer Meal-Planning App: Product and Delivery Plan

Last updated: December 15, 2026

## Family shopping feedback — December 16, 2026

Felipe approved one optional household-wide Store Section per Catalog item,
alphabetical section groups on Shopping, and a personal multi-store view that
can combine named stores with unassigned rows. See the
[implementation plan](plans/shopping-store-sections.md). The family API and
phone release require separate rollout review.

## Agent-transfer checkpoint — December 15, 2026

The consolidated current-state record is
[the project handoff](handoff/PROJECT_HANDOFF_2026-12-15.md), with original user
feedback, a complete durable-document index and receiving-agent readback prompt.
The accumulated source is saved in open draft PR #18 and is not merged to main;
its Mobile/API CI gates remain unresolved. The isolated accepted family phone
source is `8064bdc`, renewed and successfully launched on both iPhones December 7;
its profiles expired December 14 at 4:57 p.m. Arizona time. The Mac API/database
remains the private `widget_devices` family release, healthy at this read-only
check. No renewal, migration, deployment or public publication was performed for
this handoff. The November 13 production-hardening deferral below still applies.
Earlier dated "pending" and starting-point paragraphs retain their historical
scope; they must not override this later delivery record.

## Current priority and scope — November 13, 2026

Felipe confirms the Mac database is a private family trial, not a public consumer
deployment. Pause the proposed Firestore provider pilot and further production
recovery/retention rollout work. Keep the implemented code, validation evidence,
working daily encrypted backups and tested off-Mac recovery. Do not create cloud
resources/credentials, migrate the family database, enable account deletion there
or delete old backups as part of this scope change.

The private trial can continue on its accepted setup. Production deletion-history,
retention and operational requirements must be revisited against the eventual
public hosting design; their current implementation is not a prerequisite for
ordinary family use or the next product review. This does not waive public-release
privacy/account-deletion requirements or claim public-launch readiness.

Naming decision, November 13: Felipe chooses to keep Meal Planner for now after
reviewing alternatives and the tradeoffs of a descriptive name. Naming is no
longer an immediate release task or blocker. Keep the existing app/site/theme
name; revisit branding later if desired, with fresh availability checks before
any rename. This is not a claim of exclusive trademark rights or store-title
reservation. Return to product/release closeout: remaining device acceptance, the exact release
candidate, and the public website's missing privacy/support information. See
`docs/qa/v1-closeout-checkpoint.md` for the current scoped next steps. The detailed
dated entries below retain historical results and do not override this priority.

Website follow-up: Felipe approves `docs/plans/website-privacy-support.md` and
direct implementation on `codex/website-privacy-support`. Privacy and Support
routes, footer links, private-testing data-practice copy and the hidden-recipient
contact form are implemented. The receiving email remains solely in the provider's
private settings; source expects only a public Formspree form ID and matching
public reCAPTCHA v2 key. Default preview cannot send and loads no external spam
script. Formspree Free's quota/storage limitations are documented; no paid setup.
Public operator name is Felipe Herrera. All 44 website tests and the production
build pass; desktop/narrow browser layouts and mocked form states are checked.
See `docs/qa/website-privacy-support.md`. Actual provider/CAPTCHA/inbox acceptance,
private recipient setup, enlarged-text/device checks and hosting/publication
remain separate. No family API, database, phone or cloud recovery changes.

Recipe follow-up, November 22: Felipe approves the four-part recipe editor batch
in `docs/plans/recipe-editor-followups-20261122.md`, including the Plan-origin
Catalog navigation fix. Source implementation now keeps nested choice pages in
their owning tab, repairs the emoji-entry layout, and supports dragging
ingredient occurrences between sections with a white target highlight. Existing
section/order fields support persistence; no API/schema/package changes. Targeted
automated checks, typecheck, changed-file lint and an iOS JS export pass, with
precise initial/rerun results in `docs/qa/recipe-editor-followups-20261122.md`.
Native phone acceptance and a separately reviewed family build remain pending;
this does not change either installed family app or enable deletion on the Mac.

Recipe review follow-up, November 27: Felipe requests reverting the direction
keyboard Save action, reports intermittent upward section drops cancelling
despite a visible highlight, and asks for a subtler highlight. Restore original
multiline direction entry; use a white target tint at 15% opacity. Remove the
floating row's duplicate pointer observer and prevent late cancel callbacks from
overwriting a confirmed release, while genuine cancellation still preserves the
draft. Follow-up validation and remaining phone review are recorded in the same
recipe-editor QA note. No family API, database or installed phone update.

## Purpose of this document

This document is the durable context and working roadmap for turning the meal-planning portion of Felipe's home-server dashboard into a consumer iOS and Android application.

Future agents should read this document before proposing architecture, data-model, product-scope, or release-plan changes. Update it when a material product or technical decision changes.

## Owner context and goals

- Felipe is a software engineer seeking a new job and intentionally using this project to deepen his backend, database, mobile, cloud, and production-engineering experience.
- Felipe wants to understand the code and tradeoffs. Agents may implement approved work, but should work incrementally, explain their decisions, and offer focused hands-on exercises when useful.
- Shipping a useful consumer product would be excellent, but the project is also successful if it becomes a strong, credible portfolio project demonstrating end-to-end product engineering.
- The work should stay focused. Do not overbuild speculative features before validating and completing the core workflow.

## Current starting point

The existing home-server project is a working private family dashboard.

Current stack:

- React, TypeScript, Vite, and PrimeReact web frontend
- Python and FastAPI backend
- psycopg and PostgreSQL 17
- SQL migrations and development seed data
- Docker Compose
- Nginx serving the frontend and reverse-proxying `/api` to FastAPI
- Mac Mini M1 production host for the private family system
- Tailscale for private remote access
- Scheduled PostgreSQL backups, Google Drive synchronization, and a tested restore workflow

Existing product features include:

- Shared shopping list
- Pantry/catalog items with food or household type, category, default unit, and archive state
- Recipe library
- Recipe ingredients referencing normalized food catalog items
- Duplicate-ingredient prevention
- Weekly meal-planning calendar
- Quantity-on-hand input for each planned meal
- Automatic addition of missing ingredient quantities to the shopping list

Current limitations that make the private system unsuitable for public consumers:

- One shared configured username and password
- One household/data namespace
- Cookie-oriented authentication designed for the current web deployment
- Production runs on a private Mac Mini
- No public account registration, recovery, invitations, or account deletion
- No native iOS or Android application
- No consumer-grade monitoring, support, privacy, or store compliance

The Mac Mini deployment should remain the functioning family dashboard and a development laboratory. It should not become the public consumer production server.

## Backup/recovery release gate — November 11, 2026

Felipe approves a read-only backup/recovery audit as the next v1 readiness task.
The Mac family DB remains at `widget_devices`; account deletion is not deployed.
Daily family snapshots are working and all 39 observed archive catalogs are
readable. This audit performs no full restore. Family backup retention is not
enforced, nested release copies exist, and no off-Mac family copy is verified.
The separate legacy dashboard has its own Drive-synced backups; those do not
protect the consumer family database. An existing Windows development dump is
another scoped retention location. No backup, account or family data is deleted.
Independent deletion-journal recovery, full isolated restore validation and
finite retention across all known copies remain release gates. Audit evidence is
in `docs/qa/backup-recovery-audit.md`; the proposed local tooling/test plan is
`docs/plans/backup-recovery-hardening.md`. Felipe approves local tooling and
synthetic restore-test implementation on November 11, then explicitly assigns
implementation to this chat and retires the separate coding-agent default.
Cloud storage, retention apply and live schedule/migration changes remain
separate reviewed operational steps.

The approved local tooling is implemented on `codex/backup-recovery-hardening`:
signed same-snapshot backup manifests, independent deletion-history checkpoints,
network-isolated restore/migration/replay and dry-run retention inventory. Final
recovery validation passes 46 tests, including nine real PostgreSQL17 scenarios.
The full API run passes 337 with nine opt-in Docker cases skipped there and passed
separately; see `docs/qa/backup-recovery-hardening.md` for the narrow final-follow-up
boundary. At completion of that local-tooling slice, nothing was deployed to
the family Mac schedule/API/database; the operational follow-up below updates
off-Mac storage, key recovery and scheduling. Retention and log policy remain gates.

November 11 operational follow-up: Felipe approved and this chat completed
`docs/plans/mac-backup-rollout.md` on `codex/mac-backup-rollout` (code `bd18a71`).
The family backup job now creates signed daily snapshots, fully restores/compares
them in disposable isolated databases, encrypts with pinned age 1.3.2, and queues
only ciphertext in a private child of the existing Drive sync folder. The first
real cloud copy was fetched through Drive, hash-checked, decrypted/authenticated
using protected Windows recovery-key copies, and restored/compared again in an
isolated Mac database. The 03:15 Arizona job and guarded login run are active;
launchd exited 0, family HTTPS health passes, schema stays `widget_devices`.
All 62 targeted tests pass on the Mac, including 10 real PostgreSQL scenarios.
See `docs/qa/mac-backup-rollout.md`.

Protected key copies now exist on both owned computers; an independent offline/
password-manager copy is still user-managed and unverified. Later Drive uploads
are queued, not automatically read-back verified. Existing-backup retention apply,
cloud trash/revisions, durable off-host deletion-journal/checkpoint publication
and its acceptable loss window remain separate gates. The API's unbounded Docker
logs remain a separate service-rollout task. Account deletion is still not enabled
on the family deployment; no 30-day maximum-retention or zero-loss claim is made.


November 11 retention follow-up: Felipe approved
`docs/plans/backup-retention-controls.md`; implementation `70764f8` on
`codex/backup-retention-controls` adds signed backup-copy tracking, one-hour
expiry previews and explicitly approved, guarded local cleanup. All 104 targeted
Mac tests pass, including 10 real PostgreSQL scenarios. Windows passes 76 with
18 platform/link skips, all covered by the Mac run. The actual read-only family
report protects the signed generation, flags 39 legacy Mac dumps and one known
Windows dump for review, and finds no executable expiry candidates. One Drive
object and revision are observed; fresh downloaded ciphertext matches the prior
verified recovery. Scoped cloud-trash enumeration remains unreliable, so cleanup
is blocked. See `docs/qa/backup-retention-controls.md`.

No real backup expiry, new daily-writer deployment or schedule change occurred.
Concrete legacy/cloud expiry and recurring activation require review. Durable
deletion-history publication and its loss-window decision follow separately before
enabling account deletion on the family deployment. Retention is not yet enforced
end to end.

November 12 deletion-history source follow-up: Felipe approved
`docs/plans/durable-deletion-history.md`; implementation `8957d26` on
`codex/durable-deletion-history` completes source/disposable-test gate A. Encrypted
PREPARED acknowledgement is required before erasure; publication/provider work
has separate retry/completion state. Open operations block recovery, and only
current fenced authority plus offline replay can produce operator readiness.
The migration is `deletion_history`. Full disposable API validation passes 423
tests with zero skips, plus 11 separate real PostgreSQL recovery scenarios.
The 11 mobile tests and 35 website tests/build pass. A real Windows synthetic key copy decrypts Linux-produced
records; its authenticated journal restores/replays in another isolated Mac DB.
See `docs/qa/durable-deletion-history.md` for exact historical/final boundaries.

No real Firestore resource or credential has been created/tested. The concrete
proposal in `docs/plans/deletion-history-provider-pilot.md` is deferred by Felipe
on November 13. Family API/schema/jobs remain unchanged at widget_devices.
Provider acceptance, historical receipt bootstrap, journal-aware daily backup
verification, retention/log enforcement and offline key custody remain gates
before a separately reviewed family rollout. No zero-loss/public-ready claim.

## Current consumer-app progress (November 5, 2026)

Account deletion is implemented locally on `codex/account-deletion`, after
Felipe approved the plan and directly assigned implementation. The mobile
Profile and onboarding paths and separate website flow use one self-only API.
A sole owner explicitly chooses a successor; contributed content is removed by
default, with independent opt-in household handoff. Acceptance erases app data,
revokes membership/device authority and durably retries Clerk deletion. Affected
surviving recipes need review. Signed recovery ledgers replay deletion before a
backup is exposed. The existing website was hash-preserved in baseline commit
`75fe3cf`; its fictional demo remains separate. See `docs/plans/account-deletion.md`
and `docs/qa/account-deletion.md` for exact validation and unverified boundaries.

This is not a public-release completion claim. Native disposable-account checks,
real Clerk web authentication/reverification, target deployment and retry
scheduling, backup-retention enforcement, store review of handoff disclosures,
and public website/API origins remain release gates. No live family database,
phone build or provider account has been deleted for this feature. Next: complete
those acceptance/operational gates, then package the release candidate.


November 5 isolated account-deletion acceptance: a separate PostgreSQL database,
API8001, website4181 and Expo8082 run are prepared with three disposable Clerk
Development identities and synthetic removal/handoff/ownership fixtures. A
fail-closed subject restriction protects the shared Development provider; no
family account/data or installed app is a test target. Real website email-code
sign-in and authenticated review passed. The test-only retry task runs every
five minutes and at logon, with successful status and no overdue work. Full API
validation passes 300 tests with zero skips; the website passes 35. Felipe then completed real web deletion after a focused seed-ledger purge fix.
Independent checks confirm provider/local account removal, owner transfers,
removal versus opt-in handoff, dependency review flags, personal-household purge
and revoked widget credentials. The separate phone fixture remains intact.
The targeted deletion suite passes 29 tests after that fix; the full 300-test
result predates it. Felipe subsequently accepts real iPhone Expo Go sign-in,
Back/reopen, Cancel and final deletion. Independent checks confirm the phone
provider/local account removal, both successor/content outcomes, personal-home
purge and all three revoked widget credentials. Both deletion jobs are completed.
Installed-native widget/cache and Calendar-secret cleanup, Android acceptance
and public release/deployment gates remain pending. Account cleanup preserves placed
Home Screen widgets: clear household data/pending actions/credentials and show
an Open Meal Planner to sign in state. Server widget-device removal revokes
access rather than removing the OS widget; native review must verify this. Felipe approves the
signed-out presentation follow-up, implemented in both native stores/renderers.
Android core/renderer compile and 10 real native tests pass, plus 16 focused JS
cleanup/controller tests. After Mac reconnection, all 15 updated Swift tests
pass and an isolated signed native Release compiles. Meal Planner Test is
installed/launched alongside Felipe's preserved family app with separately
verified identities/groups and the specifically approved temporary private route
to the disposable Windows database. No family DB/API update occurs. Felipe
accepts physical small/medium/large widget data/checkoffs and deletion: placements
remain, old data is replaced by sign-in prompts, widget taps open the test
sign-in flow, and app reopen stays signed out. Server/provider deletion and zero
pending jobs are verified. The owned temporary test route/tunnel are removed;
original family routing is restored and healthy. Raw widget-file/Keychain audit
is unrun because iOS denies direct access to that path; Calendar-secret, Android,
accessibility and final release checks retain their separate gates. See
`docs/qa/account-deletion-native-phone.md`. Felipe then requests full test teardown: the
separate test app/widgets, fixture identities, disposable database/volume,
isolated servers/retry task and owned build/config artifacts are removed.
Family app/data/routing and ordinary API8000/Expo8081 are preserved; the original
family API remains healthy. The source/QA record is retained, with no active
account-deletion acceptance environment left running. Clerk test-mode codes do not prove real email
transport. Public/family rollout gates above still apply. See
`docs/qa/account-deletion-live-testing.md` for exact scope and remaining checks.


November 4 recipe/Catalog review follow-up: Felipe directly authorizes local
implementation of shared Catalog detail/edit access from ingredient sheets,
clearer Category editing, immediate recipe add in Plan and scoped recipe-name
prefill from Plan search. B08 is reopened (custom-unit action hidden during unit
search); the subsequent compact-iOS modal-coordinate repair is accepted on the
phone after Felipe confirms both custom-unit actions visible above the keyboard. B07's decimal-keypad trial is rejected after phone review and reverted to the
regular keyboard. Follow-up aligns the custom-unit footer with other searches,
pins Plan Create recipe above the keyboard and extends tap-to-save to replacing
a planned recipe. B11 is closed by
Felipe's retest. See `docs/plans/recipe-catalog-review-fixes.md` and
`docs/qa/recipe-catalog-review-fixes.md`. No API/schema/dependency or installed
family phone changes in this batch. Felipe subsequently accepts the complete
November 4 review batch, including the regular-keyboard revert, matching footers,
short Category Type label and immediate recipe replacement.

November 4 Android family extension: Felipe requests the current app/widgets on
his father's Galaxy S26 (Android 17). The first signed consumer release installs
but exposes R8-stripped WorkManager/Glance constructors. A focused Android-only
consumer-rule fix is committed on `codex/android-widget-release-compatibility`;
the corrected signed APK builds and passes static verification. Felipe confirms
private API browser health after correcting the phone's Tailscale network. He
initially disconnects the phone, then returns and requests cable installation.
The corrected 46ed260 APK installs in place; physical cold-start initialization
reaches the sign-in screen with the app process alive, resolving the release
startup crash. Felipe confirms installation and stops here to handle account
setup/family join himself. Widget placement/taps and broader Android acceptance
remain pending. See `docs/qa/android-family-widget-install.md`.
No API/database/iPhone changes.


November 3 release notes: Felipe accepts automatic widget availability. Before
release he reports clipped welcome/login headings, chooses combined Shopping-list
and Catalog search with Add buttons, and records weekly essentials/reminders as
a future idea. The focused entry-typography repair is implemented separately;
`docs/plans/shopping-search-and-add.md` was approved and implemented: Shopping
search also finds active Catalog items with Add, purchased Add again, explicit
Create with scoped prefill, and Store-filter explanations. Phone review remains
separate from automated validation; see `docs/qa/shopping-search-and-add.md`.
F17 weekly essentials is captured in the family-trial inventory, with ownership,
reminder delivery and placement intentionally undecided; it is not release scope.


November 3 widget-default request (approved and implemented locally): Felipe wants widgets
available automatically, without enabling them in Profile. Keep the Widgets page
for Refresh/status and necessary recovery; OS Home Screen placement stays manual.
Existing old enabled preferences must not gate availability or erase pending
checkoffs. See `docs/plans/widgets-default-availability.md`. This supersedes the
original app-level opt-in decision. 162 targeted tests, TypeScript and source lint
pass. The signed `8f26cad` update is installed in place and launched on Felipe's
phone; physical review remains pending. Delivery is recorded in widget QA.

Latest acceptance (November 3): Felipe accepts the Apple/iCloud calendar sync
integration after testing source `be95b2b` on his iPhone. The remaining reported
UI defect is the medium-height Calendar selector not scrolling through a long
list; the focused shared-picker frame repair is implemented, validated and
installed on Felipe's phone (`65de212`), pending his scrolling confirmation on
`codex/calendar-feedback-widget-today`. Android Calendar acceptance, the widget's
actual overnight rollover review, previously kept-export cleanup and the stale
recovery-history flag retain their separate status; Apple acceptance does not
claim those checks/features are complete. Loryn remains on the earlier `2622b77`
phone build until her next explicitly requested update. See
`docs/qa/meal-calendar-sync.md` for the accepted scope and picker follow-up.

Release checkpoint: the accepted family-trial improvements and approved SDK 58
patches merged through PR #15 as `d36b141`. PR and main Mobile/API CI pass,
including all 187 API tests with no skips. Isolated final mobile normal/cold runs
each pass 735 tests with no skips, plus types/lint, Expo compatibility, Doctor
20/20 and native JS exports. Felipe reports the final full-loop light/dark phone
review passed. Render Auto-Deploy is verified Off and unchanged. The Mac trial
API is now updated against the original DB container/volume at
`meal_plan_special_entries`; the fresh backup was restore-verified and all
original data was preserved (70 Catalog items, 9 recipes, 14 planned meals).
The scheduled backup helper works with the new revision. On November 1, Felipe
confirms the new native Release is live on both iPhones and the household will
continue collecting issues during another week of everyday use. The final GUI
Release artifact passes signature, embedded-JavaScript, private API URL and scene
lifecycle checks; its profile covers both phones. This completes the release
checkpoint. The earlier full-loop light/dark review passed; individual native
edge cases and cross-phone concurrency remain part of ongoing testing. Android
acceptance and broader private-beta readiness remain outstanding. The free
signing profile expires November 7 at 7:00 PM Arizona time; rebuild/re-sign before
then to keep the trial running. See `docs/plans/family-trial-release.md` for
provenance, operational paths and recovery.

November 1 continuation: the family-trial inventory is reconciled with the
live release. Confirmed original bug fixes and F01-F08/F11/F13 are shipped;
B11 stays on unreproduced regression watch. Felipe accepts F10 recipe importing November 1 and calls the current feature complete. F16 widgets are now implemented locally pending consumer native acceptance; F12 calendar sync is prepared locally with native-device acceptance pending. F14 themes is implemented
locally and accepted by Felipe November 2 (below). F15 member
permissions is implemented locally, with page appearance accepted and broader
permission checks still pending (below). Felipe accepts F09 ingredient sections and calls it complete after
the final November 1 UI adjustments. Felipe approved F09 ingredient-only
sections and assigned implementation directly to this chat on
`codex/recipe-ingredient-sections`. The shared recipe editor/detail, native
section sheets, additive storage migration and compatibility guard are implemented;
initial validation at `5ce3e85` passed 745 mobile tests normal/cold, 196 API tests,
types/lint and native JS exports. Subsequent presentation repairs have focused
validation; Felipe's overall feature acceptance is recorded in
`docs/plans/recipe-ingredient-sections.md`. F10 recipe importing is implemented separately on `codex/recipe-import`;
validation and overall acceptance are tracked in `recipe-copying.md`. The live Mac API/database and two-iPhone testing release
remain unchanged; deploying F09 requires a separately approved rollout.

November 1 recipe-editor follow-up: Felipe approved a discard warning for both
Create and Edit, including recipes created from Plan. Implemented on
`codex/recipe-unsaved-changes`: protect unsaved drafts on Back and native
pop-to-root, offer Keep editing / Discard changes, preserve retained tab/sheet
flows, and bypass the warning after a confirmed Save. 214 focused tests and
types/lint pass. Included in the accepted recipe slice; individual native exit
checks are still unreported. See
`docs/plans/recipe-unsaved-changes.md`. The branch is committed and the slice is
complete; merge/deployment and broader release checks remain separate. This is
not deployed to the Mac trial. F10 was approved and implemented directly in this chat on `codex/recipe-import`;
see `docs/plans/recipe-copying.md` for validation and review status. Felipe revises the flow to Import from the Add ingredient footer,
below Create Food item in Catalog, with searchable expandable recipes and whole
or singular-section ingredient selection. Draft additions remain independent and
unscaled. Felipe confirms that importing a whole recipe includes all directions;
importing a singular section adds ingredients only. Directions append to the
existing step list; section-specific directions are not inferred. Felipe accepts F10 as complete for this iteration. Sectioned directions are a
future companion feature to plan, including their relationship to section imports.
Current singular-section imports remain ingredients-only. Merge and live rollout
remain separate.

November 1 F15 implementation: `docs/plans/household-member-permissions.md`
is approved and implemented directly in this chat on `codex/member-permissions`,
with permission-page appearance accepted by Felipe November 2. Owners exclusively administer households and configure
25 per-member product actions through four section checkboxes (all/none/mixed),
individual checkboxes and explicit Save. New invitees and existing active Members
at migration retain full product access; Owner-to-Member demotion also starts
with every product action enabled, while removing household administration. Server enforcement is transactional across all product mutations;
mobile guards/refresh preserve open drafts. Local `meal_planner_dev` is backed up
and migrated to `member_permissions`, with content counts preserved. The live Mac
release remains unchanged. Full mobile normal/cold runs passed 819 tests each;
the later unchanged-access-response follow-up passed 142 relevant tests. API full
disposable-PG suite passed 232 tests; types/lint, compatibility and native JS
exports passed. Broader cross-phone permission/revocation checks and later coordinated live
rollout remain outstanding. Themes follow this slice and are recorded below;
calendar and widget integrations remain larger separate features. No merge, push, native installation or deployment
is included. See the dedicated plan for exact validation boundaries.

November 2 F14 implementation: `docs/plans/app-color-themes.md` is approved
and implemented directly on `codex/app-themes`; Felipe accepts the theme slice
as complete for this iteration after follow-up `6760c3c`. Profile →
Appearance and a once-per-install native chooser offer Meal Planner (the default
Apricot/Chocolate/Navy palette), Phone theme and Green in that order, all following
phone light/dark mode. Meal Planner is a placeholder display name to replace when
the app has an official name; existing saved theme choices are preserved.
One semantic registry/provider updates the existing app without resetting drafts;
installation-local persistence survives sign-out/household switching, with guarded
reads, ordered writes and retry. No account sync, API/schema/dependency change or
live rollout. Full normal/cold mobile runs pass 851 each; normal precedes the last
auth-button follow-up, which passes 33 focused tests and the final full cold run.
Types/lint, compatibility, contrast checks and iOS/Android JS exports pass. Latest
default/name/icon follow-up passes 86 targeted tests plus types/lint. Overall slice
acceptance does not imply every six-appearance or Android case was reported;
native builds and deployment remain separate. Remaining
remaining original major feature awaiting consumer native acceptance is F16 widgets. F12 calendar integration is implemented locally pending its native gate.

November 2 F12: approved for direct implementation on
`codex/native-calendar-sync`, with the one-manager/one-phone native design in
`docs/plans/meal-calendar-sync.md`. Local code provides Profile setup/status,
new/existing calendars, editable timed presets, safe reconciliation and cleanup,
server authority/projection, manager lifecycle and the additive `calendar_sync`
migration. A source-only export ledger and persistent run fence protect recovery
and phone takeover; native IDs and calendar-account metadata remain local.
No iCloud app-specific password, server provider integration, background guarantee
or paid service is added. Changes by others catch up when the linked phone opens
or refreshes. Felipe asks to prepare local work while an iPhone is unavailable.
Native calendar operations/marker persistence/sharing, installed iPhone/Samsung
builds and physical UI checks remain unverified; see
`docs/qa/meal-calendar-sync.md`. The family Mac API/database and installed apps
are unchanged. F12 is not released or accepted based on automated tests alone.

November 2 F16 exploration: `docs/plans/home-screen-widgets.md` proposes a native
feasibility gate before the remaining major widget feature. Current SDK 58 Expo
Widgets supports iOS/Android, but local widget interaction is not equivalent to
an authenticated shared Shopping mutation with the app closed. Review signing,
secure extension state/networking, readable week density and offline checkoffs
before selecting the implementation. Apple's current capability table lists App
Groups for free Apple Developer accounts; actual Personal Team extension signing
remains unverified, so do not assume a paid membership or promise a working build.
Felipe confirms offline widget checkoffs should show Pending and sync later,
with an explicit distinction from server-confirmed purchases. The feasibility slice is then approved and implemented separately on
`codex/widget-feasibility` in `apps/widget-lab/`, using only fictional data.
The pinned SDK supports local widgets but its reviewed public tap/storage path
cannot complete authenticated closed-app Shopping writes or a durable outbox;
Android also lacks iOS timeline readback/size context. Local type/compatibility,
JS exports, SDK bundles/runtime contract checks and Android native generation
pass; phone rendering/signing/networking are unrun. Per the approved gate, stop
before production integration and review `home-screen-widgets-native-sync.md`.
No consumer-app dependency/config, API/schema/data or installed-app changes.

Felipe then approved the app-owned native approach on November 2. Work continues
on `codex/native-widgets`, beginning with isolated SwiftUI/WidgetKit and Glance
targets. Both platforms compile and seven native simulator/emulator tests pass
(protected credential storage, durable Pending and authenticated fictional
acknowledgement, including a separate Android widget process). A direct Xcode build subsequently succeeds: baseline app/extension signatures and profile authorization for their matching App Group/Keychain groups are verified. A separate private HTTPS fixture and updated confirmed/pending phone probe are prepared; the updated desktop-session build succeeds and the verified separate probe is installed/launched on the test iPhone with explicit authorization. Felipe confirms taps in small, medium and large iPhone widgets and successful offline Pending/reconnect/retry. Felipe also confirms taps after swiping away the main app and after phone lock/unlock without reopening it. The final fixture aggregate is eight unique acknowledgements. The completed temporary fixture/route is removed and family API health verified; physical Samsung acceptance remains pending. These are user-driven execution checks, not a promise of locked/pre-first-unlock or scheduled background execution. See `docs/qa/native-widget-gate.md`.
Felipe then directs the Android gate to the PC emulator. Actual launcher taps, native process restart, offline Pending surviving process termination and acknowledged retry, plus small/medium/large responsive layouts pass. A launcher-only WorkManager initialization defect is found and fixed; the final three Android native tests pass. The agreed native execution gate is now passed; physical Samsung/OEM and Android HTTPS/Tailscale checks remain unrun for later acceptance. See `docs/qa/android-widget-launcher.md`. Consumer integration is now implemented locally: scoped device authority and check versions,
transactional protected snapshot/outbox storage, real WidgetKit/Glance renderers,
config generation and Profile Widgets settings. Disposable API validation passes
265 tests; mobile passes 87 suites/902 tests. Native execution/build details and
remaining checks are in `docs/qa/widget-integration.md`. Felipe then explicitly approves a restore-verified Windows development update:
all 22 restored table schemas/full row fingerprints match, the rehearsal passes,
and `meal_planner_dev` migrates to `widget_devices` with original content preserved.
The updated Windows API health/routes/auth checks pass; no widget connections are
created. Mac family data/installations remain unchanged, with its deployment,
signed consumer profiles and actual household phone acceptance pending. F16 is
not released or accepted based on automated validation.

November 2 family widget activation: Felipe accepts the consumer widget look
and iPhone pagination, reports the app/all widget sizes look good in both modes,
and explicitly requests restoring the Mac family target and removing test
widgets. API source `1b3a970` rolls out to the existing Mac database/volume after
consistent rehearsal and fresh final backups restore-verify every original
schema/row fingerprint (19 tables). Four additive migrations reach
`widget_devices`, preserving all original values; scheduled backups are updated.
Final disposable PostgreSQL validation passes 265 tests with no skips. The signed
family-target Release installs in place on Felipe's phone and launches; one
family widget binding and successful authenticated summaries confirm connection.
The original Windows development authority is revoked, the separate probe app
and temporary HTTPS 8443/SSH forward are removed, and family HTTPS 443 remains
healthy. Loryn's earlier app remains installed and compatible; it is not upgraded
in this request. Current code includes the accepted sections/import/themes and
permission work; calendar stays opt-in/disabled and its native acceptance remains
pending. Broader family widget concurrency/offline/Samsung cases retain their
specific unreported checks. No merge/push/cloud update is performed. See
`docs/plans/family-widgets-rollout.md` and `docs/qa/widget-phone-review.md`.
The new widget build's free signing expires November 9 at 9:23 PM Arizona time;
Loryn retains her older build/expiry.

November 3 calendar setup follow-up: Felipe confirms keeping full native Calendar
access. His first iPhone setup creates/registers a destination but configure is
rejected with 422 because the client spreads status metadata into settings. He
also reports duplicate Enable actions, a repeated calendar/account picker and
misleading same-phone reconnect behavior. The approved repair on
`codex/calendar-setup-recovery` projects settings at the controller/JSON boundary,
groups creation accounts by native source ID, resumes the saved destination and
keeps uncertain work fenced. 136 targeted mobile tests, TypeScript and source
lint pass. The signed phone update is verified, installed in place and launched after
Felipe confirms unlock; actual provider/recovery acceptance remains pending. No dependency/API/schema
change or manual family-state reset is performed.
See `docs/plans/calendar-setup-recovery.md`.

November 3 testing follow-up (approved and implemented locally): both family phones now
have the verified calendar repair/widget build. Felipe requests first-setup-only
progress/success feedback, calendar sync only on real app opening and saved
calendar-relevant changes, a red-text outlined Disconnect button, and widgets
following Today with midnight rollover. Investigation confirms reads currently
emit calendar-change notifications and widget selection defaults to index zero.
See `docs/plans/calendar-feedback-and-widget-today.md` for implementation and
`docs/qa/meal-calendar-sync.md` / `docs/qa/widget-integration.md` for validation.
Previously kept exports have no later cleanup UI after a separate binding is
started; track scoped historical-destination cleanup as future work. Avoid
implying new-calendar disconnect can clean an old destination. The stale recovery
flag after successful removal remains a separate backend follow-up.

Batch C scope (October 27): Felipe requests bottom-clipping review across the
whole app rather than only the original three pages, and a standing rule for
future pages. The source audit classifies all 64 page-route files and 11 layout
files and finds additional nested pages without explicit bottom-inset handling.
`docs/plans/app-wide-page-reachability.md` proposes shared typed layout contracts,
all-page migration, keyboard-action fixes, Household disclosure cleanup, and
specific category create/edit alignment. Felipe approved the expanded plan and
it is implemented on `codex/app-wide-reachability`, retaining the accepted B05/B
fixes. Screen now requires an explicit layout, supplied by route wrappers for
shared modal/stack forms. Measured sheet/keyboard overlap keeps fixed actions
reachable, and Create/Edit category alignment follows the approved treatment.
Full normal and cache-disabled mobile runs each pass 55 suites / 400 tests, no
skips; TypeScript, lint, and web export pass. The page-family physical checklist
in `docs/qa/app-wide-reachability.md` remains pending. No backend, dependencies,
live Mac runtime/data, native build, hosted deployment, or unrelated work changed.
An emoji-clipping follow-up replaces constrained text metrics with a shared
natural-metric emoji renderer across category and recipe displays. Six targeted
suites / 126 tests, TypeScript, and lint pass; glyph appearance still needs an
iPhone retest. The earlier full 400-test results precede this typography edit.
Felipe then reports display clipping fixed in most places, with Category emoji
input still clipped. Shared EmojiInput now uses padded native multiline glyph
layout for Category and Recipe entry while retaining explicit Done semantics.
Three targeted suites / 110 tests, TypeScript, and lint pass; the editable field
was awaiting his physical retest. Felipe subsequently reports “okay this all
looks good now” at `fa3186f`; the reviewed UI/emoji fixes are accepted on his
iPhone. This is not an exhaustive per-route/state matrix result or Android
acceptance. Next agreed inventory batch is D: Shopping re-add must uncheck an
existing purchased entry even when its amount is unchanged.
Felipe approved `docs/plans/shopping-readd-correctness.md`, implemented on
`codex/shopping-readd-correctness` October 28. Re-add uses a state-only unchecked
PATCH, preserves current Shopping amount/unit/store, and merges the canonical
row. Every Add-picker tap has Add intent; ordinary editing stays on the main
list and retains purchased state. Duplicate adds recover by Catalog identity;
deleted rows reconcile with retry in the same open picker. Pending operations,
old loads and household/session changes are guarded. Felipe reports “okay this
looks good” and accepts the reviewed fix October 28. Full cross-phone and Android
acceptance are not inferred from that report. No live Mac runtime/data or
deployment changed. Felipe then approved F08 search-to-create name prefill and
assigned implementation directly to the chat agent. It is implemented on
`codex/search-create-prefill`: scoped current search initializes the editable
name once across existing creation origins, including Categories/managers,
without overwriting drafts or crossing household/session scope. Ten targeted
mobile suites / 219 tests, TypeScript and lint pass; actual-router manager
Create/Cancel coverage passes in a subsequent 89-test run. Phone acceptance
remains pending. No API/schema, dependency, live Mac or deployment changes.
See `docs/plans/search-create-name-prefill.md` for validation and phone checks.
October 29 follow-up: Felipe reports missing Back arrows on Shopping-origin
Store Create/Manage. Shopping's full-screen choice modals now explicitly reuse
AppBackButton on Manage/Create/Edit routes, also covering Units and Categories,
on `codex/shopping-choice-back-navigation`. Route tests now press the visible
arrow and verify one-level returns with drafts intact. Physical retest remains
pending; see the focused plan for results. No API/schema or live Mac changes.
Felipe then clarifies that Back must reveal the picker dialog rather than the
item form. Shopping now retains that native picker below its full-screen
Create/Manage pages, preserving its query and updating its choices after
management. Done closes the picker; direct Create success still selects and
returns to the form, while manager subpages return to their manager. Focus
guards and Activity-aware removal cleanup cover the retained layer. Full mobile
validation passes 58 suites / 479 tests, TypeScript and lint. The clarified
native flow was awaiting physical retest at that validation pass. Felipe then
reports “Okay looks great” October 29 and accepts the reviewed Shopping picker
flow. Individual checklist cases, other origins and Android acceptance are not
inferred from that report. Felipe then approved F02 and assigned implementation
directly to the chat agent. It is implemented on `codex/recipe-unit-list`:
one optional default recipe-unit field, all API-backed measurement choices and
automatic internal dimension selection. Existing selections, ingredient
overrides and shopping preferences remain unchanged. Plan's Food wrapper uses
its existing unit-sheet route with per-flow opening height. Seven targeted
suites / 184 tests pass after one test-fixture correction; TypeScript and lint
pass. Felipe subsequently accepts the reviewed change October 29 (“Okay looks
good”); individual device-checklist cases and Android acceptance are not inferred
from that report. See `docs/plans/recipe-measurement-unit-list.md`. F02 needed
no API/schema, dependency, live Mac or deployment change; the earlier 479-test
full result predates F02.

F03 was then approved and implemented directly on `codex/clear-purchased-items`:
Clear purchased items and Clear entire list, all-Store household scope and one
bulk confirmation. The new API atomically removes currently purchased rows and
returns their IDs; mobile reconciles those IDs and refreshes safely across
shared updates, failures and household/session changes. 218 targeted mobile
tests / 5 suites and 25 API tests on verified local disposable PostgreSQL pass,
plus TypeScript and both mobile/API lint. Felipe accepts the reviewed change
October 29 ("Okay looks good"); individual device-checklist cases and Android
acceptance are not inferred. No schema/dependency, Mac runtime/data, push/merge
or deployment change. Full
suite results predate this slice. See
`docs/plans/clear-purchased-shopping-items.md` for validation and phone review.

F05 Shopping list search was then approved and implemented directly on
`codex/shopping-list-search`: local name matching with existing Store/sort,
Purchased matches visible during search, scoped query preservation and unchanged
household-wide cleanup. Shopping reuses measured keyboard clearance only while
its inline search is focused, preserving the native tab/sheet inset contract.
274 tests across 8 targeted mobile suites, TypeScript and lint pass; physical
review remains pending. No API/schema, dependency, live Mac or deployment changes.
See `docs/plans/shopping-list-search.md` for validation and device checks.
October 29 phone follow-up: Felipe reports search mostly looks good, but a gap
above the keyboard. Moved measured keyboard clearance inside Screen's native
safe area to avoid reserving the tab bottom inset twice. Four targeted suites /
179 tests, types and lint pass; physical retest is pending. The earlier 274-test
result predates this correction. No API or Mac runtime/data changes.
Felipe subsequently accepts the reviewed Shopping search and keyboard-spacing
correction October 29 ("Okay that looks good now") after `23140e9`. Individual
device-checklist cases and Android acceptance are not inferred; deployment and
native builds remain separate.

F04 Category/Store headings were approved and implemented directly October 30
on `codex/shopping-group-headings`: identity-based groups/counts inside To buy/
Purchased, alphabetic displayed labels/items, missing-value groups last and no
new collapse controls. Category emoji reuse EmojiText; accepted search, Store
filters, swipe actions and household-wide cleanup are preserved. Six targeted
mobile suites / 256 tests, TypeScript and lint pass; physical review remains
pending. No API/schema, dependency, keyboard-layout, live Mac or deployment
changes. See `docs/plans/shopping-group-headings.md` for results and phone checks.
Felipe subsequently accepts the reviewed headings October 30 and requests
header-tap collapsing. He chose tappable headers even during search; the plan
was revised before implementation. The follow-up is implemented directly on
`codex/shopping-group-collapse`: independent normal/query choices per mode,
section and group; new queries open matches, temporary collapses remain usable,
and clearing search restores normal choices. Counts/shared arrows stay visible;
scope changes and successful full clear reset choices. Seven targeted suites /
281 tests, types and lint pass. Felipe accepts the reviewed collapsing October
30 ("Okay this looks great"); individual device-checklist cases and Android
acceptance are not inferred. No API/schema, dependency, keyboard-layout, Mac
runtime/data or deployment changes.
See `docs/plans/shopping-group-collapse.md`. Broader device cases are not inferred.

F01 recipe ingredient reordering is implemented on
`codex/recipe-ingredient-reordering`; Felipe accepts the reviewed interaction,
separator polish and grab feedback October 30. Recipes Create/Edit and Plan
Create reuse three-line handles, stable occurrence keys, guarded completed drops
and the existing ordered Save/revision contract. A single animated parent scroll
supports edge auto-scroll. Sortables 1.10.1 is pinned; its automatic haptics are
disabled. Expo Haptics 58.0.7 supplies one subtle grab cue, with no movement/drop
cues. Separately installed apps gain that module on their next native rebuild.

Latest grab-feedback validation: 60 targeted tests, TypeScript, lint and iOS JS
export pass. The earlier full mobile result (61 suites / 594 tests) and targeted
disposable-PostgreSQL order test cover the initial implementation, before the
separator/haptic follow-ups. SDK 58 patch-update recommendations remain open.
`docs/plans/recipe-ingredient-reordering.md` records all decisions and validation.
Broader physical/Android cases are not inferred; no Mac trial deployment or data
changes have been made.


F06 planned-meal swipe deletion is approved and implemented directly October 30
on `codex/planned-meal-swipe-delete`, from planning commit `6559fe4`. Plan and
Shopping share the accepted circular trash action, expanding pill and exact
`0.65 * max(width, 260)` rule. Stable reveal, canceled/release Edit suppression,
ordinary editing and action/scroll/navigation cleanup are covered. Removal affects
one scheduled occurrence, reconciles confirmed IDs before refresh and requires
fresh data/new action after unconfirmed failures or conflicts. The existing
Edit-sheet confirmation and web removal path remain.

Final validation: 62 mobile suites / 633 tests, TypeScript, lint, whitespace and
iOS JS export pass, plus 1 targeted meal-plan integration test against verified
local disposable PostgreSQL. Felipe accepts the reviewed swipe feature on his
phone October 31 at `55382a0`; broader checklist/Android coverage is not inferred;
no API/schema, dependency, Mac trial, native build or deployment changes. See
`docs/plans/planned-meal-swipe-delete.md` for scope and review checks. F13 Shopping
badge is approved and implemented directly October 31 on
`codex/shopping-tab-badge`, from `65c8e50`. Native/web tabs and Shopping share one
validated user/session/household data owner. Count all unchecked household rows,
independent of filters/search; hide zero/unknown, show `99+` with exact accessible
count. Canonical mutations, Plan batch reconciliation, rollback and scoped
refresh keep the list and badge aligned. Foreground/browser visibility and
Shopping tab return refresh without polling or real-time delivery; nested sheet
return preserves the accepted list behavior.

F13 validation: 64 mobile suites / 665 tests, TypeScript, lint, whitespace and iOS
JS export pass; import-only test polish has 13 additional passing targeted tests.
Felipe accepts the reviewed badge on his phone October 31 at `5bebb90`; broader
checklist/Android/browser coverage is not inferred. No API/schema, dependency,
Mac trial, native build or deployment changes. Local servers remain running.
See `docs/plans/shopping-tab-badge.md` for lifecycle decisions and review checks.

F07 Leftovers/Eating out is approved and implemented directly October 31 on
`codex/meal-plan-special-entries`, from `698433e`. Shared native Add/Edit offers
both fixed choices with optional meal/restaurant text; typed occurrences preserve
recipe behavior, revisions and occupancy. Special entries have no recipe link or
ingredient-shopping needs. Counts, dots, editing and the accepted swipe work for
all kinds; recipe-create return and per-kind drafts are guarded.

The additive `meal_plan_special_entries` migration preserves old recipe rows and
refuses downgrade while special entries exist. All 66 mobile suites / 679 tests,
all 176 API tests on verified disposable PostgreSQL, types, mobile/API lint,
whitespace and iOS JS export pass. Local development was backed up and migrated
with legacy plan-data/row-count preservation checks; its API was restarted and
Expo remains running for review. Felipe subsequently accepts the reviewed phone
interaction at the scope recorded below; broader device cases remain unverified.
Mac trial data/runtime and native apps remain unchanged; coordinated
trial phone/API upgrade and a fresh Mac backup are still separate. See
`docs/plans/meal-plan-special-entries.md` for validation and rollout boundaries.
October 31 follow-up: Felipe requests compact side-by-side choices and one-tap
addition. Add now submits a blank-detail special occurrence immediately; optional
details remain in Edit with explicit Save. Pending, retry and late-dismissal
navigation guards preserve normal recipe flow. Latest validation: 65 targeted
Plan tests, types, lint, whitespace and iOS JS export pass. The earlier full
mobile/API results predate this client-only follow-up. Felipe accepts the reviewed
interaction on his phone October 31 at `f6a969a`, including compact choices and
immediate special-meal Add. Individual checklist cases and Android coverage are
not inferred. No API/schema/database, dependency or server-process change.

F11 personal planning windows and custom shopping ranges are approved and
implemented directly October 31 on `codex/personal-planning-ranges`. The seven-day
strip snaps by day, with weekly arrows, precise calendar selection and Today
aligned to a per-user device-local weekday. Shopping review defaults to that
window and supports From/Through periods of 1-31 inclusive days. Applying a new
range resets selections/manual amounts; canceling preserves them. Explicit API
endpoints bind review tokens and request hashes, retaining legacy retry behavior.
No schema or dependency change. Full mobile: 69 suites / 714 tests; full API:
187 tests on verified disposable PostgreSQL, all without skips. After a subsequent
compiler-oriented selected-day memoization rewrite, all 105 Plan tests, types,
mobile/API lint, whitespace and iOS JS export pass; the full mobile result predates
only that rewrite. Local API restarted for phone review and Expo remains running.
Physical acceptance and broader device/CI/native checks remain pending. Mac trial
data/runtime and installed phones are unchanged. See
`docs/plans/personal-planning-ranges.md` for behavior, validation and boundaries.

October 31 F11 review follow-up: Felipe accepts the reviewed range UI and reports
that editing an existing Shopping match closes review and changes tabs. The
approved repair is implemented on the same feature branch: shared Shopping edit
and nested Store/Unit/Catalog screens now stay on Plan, and return reconciliation
preserves unaffected review dates/choices/amounts with a fresh token. All 497
affected tests across 32 suites pass (broad pass plus complete router rerun),
with types, lint, whitespace and iOS JS export. No API/schema/dependency or server
restart; full mobile/PostgreSQL results above remain historical. Phone review of
the navigation repair remains pending. See
`docs/plans/shopping-review-in-place-edit.md` for exact coverage and limits.

Family-trial batch B (October 27): Felipe approved recipe entry/refresh fixes
on `codex/recipe-entry-reliability`, retaining SDK 58 and the B05 follow-up.
New ingredients now inherit the Catalog recipe unit, including Food created
within a recipe; existing recipe-specific/custom/no-unit choices are preserved.
Ingredient amounts use the ordinary keyboard for mixed fractions. Recipes now
connects its existing refresh state to pull-to-refresh in grid/list without
resetting search. Four targeted suites / 34 tests, TypeScript, and lint pass;
Felipe accepts these three fixes on iPhone. No API/schema, dependency,
live Mac, or deployment changes. See the family-trial inventory for scope and
validation limits. Felipe accepted the nested Store edit fix on iPhone after
`4e4cad6`; that does not imply completion of every B05 native acceptance case.
He subsequently accepted fraction entry and recipe refresh on iPhone and
confirmed unit defaults populate. A small follow-up restores blank amount ->
To taste in editor and saved recipe displays while retaining the selected unit
and storing a null amount. Two targeted suites / 33 tests, TypeScript, and lint
pass. Felipe confirmed all three fixes, including To taste, look good on his
iPhone at `5d8d5fa`. Batch B is accepted at that device scope; Android, hosted CI,
native builds, and trial deployment remain separate. Next proposed work is
batch C: page reachability, keyboard-safe actions, and category form consistency.

SDK 58 migration (October 25): Felipe's installed iPhone Expo Go rejects the
SDK 57 project. He approved upgrading directly in a separate branch,
`codex/expo-sdk-58-upgrade`, preserving the committed B05 repair. The approved
plan in `docs/plans/expo-sdk-58-upgrade.md` covers React Native 0.88 / React 19.3,
compatible Clerk 4.x, required Router/strict-type migrations, isolated local
dependencies, and coordinated validation. This does not update installed trial
apps, the Mac runtime/database, or the separate website/Android work. Native
rebuilds and physical-device acceptance remain separate gates.
The local upgrade is now implemented and validated: SDK 58.0.19 / Router
58.0.26, React Native 0.88.0 / React 19.3.0, and Clerk 4.14.1. Normal and
cache-disabled mobile runs each passed 53 suites / 350 tests with no skips;
TypeScript, lint, Expo compatibility, Doctor (20/20), and web/iOS/Android JS
exports passed. Required Router migrations include explicit protected-route
fallbacks, completed-removal sheet cleanup, and complete-state household
history resets. Six high upstream tooling-chain audit findings remain recorded
in the upgrade plan; none are critical. This is local automated validation,
not native build/device acceptance, hosted CI, or a deployment to the trial.
On October 26 Felipe confirmed that the SDK 58 app opens in iPhone Expo Go;
this is launch acceptance, with broader device checks still pending.

Post-trial improvement planning (October 25): Felipe and his wife completed more
than a week of use and supplied the 29-item inventory in
`docs/plans/family-trial-improvements.md`. A local Mac database backup was
restore-tested before new work (19 tables, 70 Catalog items, 9 recipes; matching
table counts, live data unchanged). B11's blank Catalog editor is currently
unreproduced on retest. Members should default to Shopping additions and
check/uncheck access, with owner-configurable per-member permissions in a
separate future plan. Each user's Plan window is personal; Review shopping
needs should default to its seven days but allow an arbitrary start/end range.
Felipe approved B05 first and assigned bug-fix implementation to the chat agent
on focused branches from main. See `docs/plans/recipe-choice-navigation-repair.md`.
Other features and live deployment are not approved by this first repair.
The B05 repair is implemented on `codex/recipe-choice-navigation-fix`: selectors
and Create/Manage destinations share their owner stack and use one replacement
action rather than Back plus a scheduled Push. Targeted navigation/shared-flow
checks passed (8 suites / 103 tests across final relevant runs), with TypeScript
and lint passing. Native iPhone/Android acceptance and deployment remain pending;
the existing trial native configuration is preserved separately from this
main-based branch. See the repair plan for exact validation limitations.

- The separate `meal-planner` repository has an Expo/React Native mobile app and a FastAPI `/v1` API. Clerk passwordless email-code authentication, household onboarding, and the global light/dark theme are implemented.
- Local PostgreSQL 17, Alembic migrations, and the identity/household schema are in place. The existing invitation-code acceptance contract enforces verified-email matching, expiry, and single use.
- Household create/join/select/sign-out flows are implemented; signup and household creation have been exercised on a physical iPhone against the local API. The owner-facing, manually shared invitation-code UI merged through PR #8. Felipe reports testing invitation creation, a recipient joining on a second device, and matching shopping lists; the second device's OS is not recorded, so Android acceptance is not claimed. A previously issued raw invitation code cannot be recovered because only its hash is stored; owner-initiated replacement-code reissue is implemented in PR #10.
- The household-shared shopping-list implementation (handwritten migration, household-scoped API operations, eager list creation/backfill, and themed mobile screen/tests) merged to `main` through PR #5 on September 26, 2026. Felipe's earlier matching-list check was a basic second-device invitation/join test; it did not complete broader or platform-specific acceptance. His later Render-backed two-device check is recorded in the cloud-staging status below.
- The five-tab signed-in navigation foundation merged through PR #6. The tabs are now Plan, Recipes, Shopping, Catalog, and Profile: Catalog merged through PR #13 and Recipes through PR #14. Plan is the permanent startup destination and remains a placeholder; Shopping is the temporary startup destination. Felipe completed physical iOS testing of the earlier navigation slice; Android device testing and a native-build smoke test remain outstanding. Expo SDK 57 package patch alignment and the function-form `app.config.ts` refactor merged through PR #7, though newer patch recommendations are deferred below.
- The Profile hub replacement merged into `main` through PR #9 on September 28, 2026. It replaces Settings with Profile while preserving the five-tab order and temporary Shopping startup. All Profile detail routes share one tab-level stack for native headers and Back history. Felipe's iPhone testing confirmed the layout looks good, Back works through nested pages, and VoiceOver announces Back correctly. Android device testing and native rebuilds remain outstanding; the later staging flow report is not OS-specific Profile acceptance. A lost raw invitation code cannot be retrieved, but an owner can request a replacement code.
- Household management merged into `main` through PR #10 on September 30, 2026. It adds extra-household creation without switching, owner household edits, active member details and role/remove/leave flows, owner invitation listing/revoke/reissue, and owner-only “Delete household” backed by internal soft deletion. It preserves shared content and enforces transactional last-owner and delete/write safeguards. Creation opens new-household details without changing the active household; editing returns to that same household's updated details. Approved display-name choices are non-unique names, trimmed 1–80 Unicode characters without control characters, profile completion for existing nameless accounts on their next app visit without sign-out, and retaining combined first/last names for existing named users. The Clerk Development instance's First and last name setting and the resolved `@clerk/expo` 4.6.5 signup/update type support were verified before implementing the `firstName` mapping. The earlier migration/integration suite passed 50/50 at `household_management_profiles (head)`; the latest full API run passed 56 tests with 0 skipped, including disposable-PostgreSQL tests. Latest mobile normal and cold runs each passed 27 suites / 178 tests. Felipe reports iPhone checks confirmed role updates and pull-to-refresh work; this is not complete device acceptance. Broader iPhone checks, Android device testing, and native rebuild/smoke testing remain outstanding; the later staging flow report is recorded separately and does not establish OS-specific acceptance. Public-release account deletion/retention policy is a separate follow-up.
- Household-scoped Catalog merged through PR #13. It replaces Pantry with reusable household items, optional type/category/unit/store metadata, member-managed choices, searchable/grouped browsing, and archival; it is not inventory. Recipes can link Food Catalog items, but shopping-list linkage remains for meal planning. The emoji field uses the ordinary keyboard with validation rather than an in-app chooser. The later disposable-PostgreSQL run passed 90 tests with no skips at `catalog_category_emoji (head)`; Felipe reports the emoji sheet looks good on iPhone. See the Catalog plan and validation updates below for the limited device scope.
- Cloud staging/CI is merged to `main` through PR #11. The hosted workflow passes mobile normal/cold runs (27 suites / 178 tests each), TypeScript, lint, Expo dependency compatibility and Doctor (21/21), plus all 56 API tests with 0 skipped after disposable-database identity and Alembic-head checks. Render and Neon staging resources are provisioned on the approved Free/$0 plans; the API is manually deployed with auto-deploy off. Felipe reports two physical devices successfully completed the Render-backed invited-user/shared-household flow and saw the same shopping list; their operating systems were not recorded, so no Android- or iOS-specific staging acceptance is claimed. After Render slept, Felipe reports the app showed a loading indicator for about one minute, then loaded successfully. This is an observed successful cold wake; failed-wake retry behavior remains untested, and acceptance of the roughly one-minute latency remains undecided. The local API remains the everyday development default; staging data is test-only and Felipe will manually review and clear it within 30 days. Android-specific testing, native-build/smoke testing, production reliability, and broader release readiness remain outstanding. See `docs/plans/free-cloud-staging-and-ci.md`.

Focused Catalog emoji-sheet follow-up (2026-10-04): the Android keyboard
reproduction is addressed by using the existing Catalog picker’s `padding`
keyboard-avoidance behavior on both platforms and reducing only the keyboard-
open bottom inset; the keyboard-closed safe-area spacing and the iPhone gap
correction are retained. The latest full mobile normal and cold runs each
passed 34 suites / 232 tests; TypeScript, lint, and whitespace checks passed.
The coding agent could not attach ADB in its session, but the Codex chat agent
subsequently verified the keyboard-open/closed emoji sheet on the running
Pixel 10a Android emulator: its field and actions stay visible above the
software keyboard. The Store removal action also rendered with the same
bordered destructive treatment as category deletion. This is focused Android
coverage; iPhone retest and broader device flows remain open. Separately, the
chat agent verified both the URL and live database identity as
`meal_planner_disposable_test` on an isolated PostgreSQL 17 container,
migrated to `catalog_category_emoji (head)`, and ran the full API suite:
90 passed, 0 skipped. The disposable container was removed afterward;
`meal_planner_dev` was not accessed.

Catalog validation update (2026-10-04): this later result supersedes the older
67-passed/1-failed and pending-cleanup statements in the Catalog progress
snapshot and immediate-milestone text above. The Codex chat agent independently
verified the configured and connected database as
`meal_planner_disposable_test`, migrated it to
`catalog_category_emoji (head)`, and ran the full API suite: 90 passed, 0
skipped. The latest mobile normal and cold runs each passed 34 suites / 232
tests; TypeScript and lint passed. The Pixel 10a check covered the emoji sheet
above the software keyboard and Store removal styling only. The synthetic QA
Catalog item remains active. Felipe reports that the emoji sheet looks good
on iPhone; this is limited to that focused check. Broader gesture/device
acceptance remains outstanding. No database tests were rerun for this commit.

Catalog merge and Recipes implementation update (2026-10-05): Catalog merged
into `main` through PR #13 at `78051f6`, after four hosted checks passed.
Felipe reported that the final iPhone emoji sheet looks good; broader gesture
and device acceptance is still outstanding. The approved household-scoped
Recipes slice in `docs/plans/household-scoped-recipes.md` was implemented on
`feat/household-recipes-plan` and merged through PR #14 as
`ac5dcf0`, but has not been deployed. The approved screen direction uses a
grid/list switch, name initials by default with optional emoji/photo cover,
Food Catalog-linked ingredients, editable amounts/units/notes, numbered
directions, separate hours-and-minutes prep/cook input, and optional details.
A recipe needs a name and at least one Catalog ingredient. Recipe screens do
not add items to Shopping; that belongs to later meal planning. Felipe chose
to defer photo upload (initials and emoji only), accept positive numbers and
fractions for ingredient amounts with ranges in notes, and expose Archived
recipes with Restore under Profile → My households → the specific Household
details page for all active members. Felipe approved the archived-list visual
reference; Felipe approved the full Recipes plan for implementation on
October 5, 2026. Earlier validation for the implementation: mobile
normal and cold baseline tests each passed 38 suites / 248 tests; TypeScript,
mobile lint, API Ruff, and 75 selected non-database API tests passed. A later
mobile-only phone-UX follow-up passed normal and final no-cache runs of 39
suites / 258 tests each, plus TypeScript and lint. It reuses the full Catalog Food form from Recipes and
addresses ingredient navigation, unit entry, validation feedback, and detail
styling; its native appearance remains to be reviewed. The full
disposable-PostgreSQL migration/API suite was not run at that earlier point.
On October 6, a fresh disposable container was verified by URL and live
database name, migrated to `household_recipes (head)`, and the full API suite
passed 120 tests with no skips. Current mobile normal and no-cache runs each
passed 40 suites / 262 tests, plus TypeScript, lint, API Ruff, and whitespace
checks. At that point, broader physical-device/reference acceptance remained
pending and the custom Ingredient Details drag was rejected on iPhone; the
subsequent native-sheet slice replaced it. No new mobile dependency was added.

This is a status snapshot, not a change to the long-term scope below. Update it as milestones are validated.

Native-sheet direction (2026-10-06): Felipe reports that the development-only
stacked Recipes `formSheet` prototype has the desired drag feel on iPhone. The
approved retroactive migration of interactive selection/entry sheets is in
`docs/plans/native-sheets-app-wide.md`. The first implementation had full-screen
pages and overlapping Recipes sheets; the corrected version restores Catalog
Category dragging, and Felipe reports the ingredient screens now look good on
iPhone. He considers Recipes v1 and this sheet slice finished for now. Broader
stacked-sheet interaction and remaining sheet flows still await review. Full
detail/manage pages and destructive
confirmations are outside that presentation change. Android, web interaction,
production draft/state behavior, and reference-image parity still require
validation. Both hosted PostgreSQL checks
on PR #14 passed; both hosted Mobile jobs failed only at Expo's patch-version
compatibility check. Felipe approved merging with that known result and
deferred the five approved SDK 57 patch alignments to a later follow-up.

## Current delivery status (October 13, 2026)

The October 4 snapshot above and the original execution schedule below are
historical records. This section supersedes their statements about which core
slices are still pending.

- `main` at `2955089` includes household authentication/onboarding and
  management, the inventory-free Catalog, household Recipes, the weekly Plan
  and explicit consolidated-ingredient Shopping review, and the Catalog-backed
  shared Shopping v1. The core recipe → plan → review/select → Shopping →
  check-off loop is implemented. Shopping quick add, edit, store filtering,
  sorting, clear-list confirmation, and swipe removal are included. One recipe
  per day/meal slot and manually shared invitation codes remain intentional v1
  choices.
- The app-wide visual-consistency pass and seven-day Plan-strip correction
  were merged and pushed to `main` at `2955089`. After the final week-strip
  correction, the full mobile suite passed 51 suites / 336 tests; TypeScript
  and lint also passed. The latest recorded
  identity-verified disposable-PostgreSQL suite passed 145 tests after
  Shopping's backend changes; this visual branch has no backend changes.
- Felipe accepted selected iPhone Recipes, Plan, Shopping, native-sheet, and
  visual behaviors during iterative testing, including the corrected full
  seven-day Plan strip. The complete Shopping manual checklist, full
  cross-feature weekly loop on two devices, Android acceptance, and an
  installable native-build smoke test are not yet recorded as complete.
- Render/Neon Free staging previously proved an invitation and shared-list
  flow on two physical devices. On October 13, Felipe approved a staging
  parity rollout and confirmed a quiet test window. A no-expiry Neon snapshot
  was created, exactly two disposable legacy Shopping rows were removed, and
  the dedicated `meal_planner_staging` database was advanced six revisions to
  `household_shopping_catalog_items (head)`. Both households remain. Render
  manually deployed exact `main` commit `228e165` and reports Live; health
  and the four core feature routes responded, and Auto-Deploy remains Off.
  Felipe subsequently reported that the app opened all main pages and a
  single-phone full flow including Plan and Shopping worked on staging. New
  Recipe had a bottom tab-bar overlap; a focused fix awaits phone retest.
  Two-device full-loop and Android acceptance still need recording; public
  health and route discovery are not substitutes. Hosted CI for
  `228e165` passed its API/PostgreSQL job and mobile tests/type-check/lint but
  failed the Expo SDK dependency patch check; Felipe accepted that known
  failure for this staging-only deployment, not as a green release check. A
  seven-package SDK 57 patch alignment and critical `shell-quote` fix later
  fast-forwarded into `main` at `ab83bb8`. Hosted mobile and API/PostgreSQL
  jobs passed on that exact commit, and Felipe reported the app looked good on
  his iPhone after reloading. This mobile-only merge did not change Render.
  A separate approved dependency-security follow-up on
  `codex/mobile-dependency-security-triage` removes optional Expo tunneling
  and updates vulnerable transitive `brace-expansion` versions; its local
  normal and cold mobile suites each passed 340/340, while hosted CI and phone
  smoke are pending. See the [patch-alignment plan](plans/expo-sdk-57-patch-alignment.md)
  and [security triage plan](plans/mobile-dependency-security-triage.md).
  Keep test data only and the $0/month ceiling. See the
  [staging parity result](plans/staging-core-loop-parity.md) and
  [device checklist](qa/core-loop-acceptance.md).
- The product is at a **core-loop build complete, acceptance pending** point:
  roughly the code portion of milestone M3, not yet private-beta or store
  readiness. No repeated-use evidence from outside households is recorded
  here. Account deletion and retention, backup/restore, monitoring, an
  accessibility and slow/offline pass, and native end-to-end validation remain
  release work. Deep-link invitations, optional sides, recipe photo upload,
  and an on-hand aid are deferred; singular/plural unit display is a separate
  polish item.

### Current next milestone: M3 core-loop acceptance

1. Completed October 13: review and fast-forward merge the visual-consistency
   branch into `main` at `2955089`.
2. Completed October 13: verify staging identities, snapshot and clear the two
   disposable legacy Shopping rows, migrate Neon to head, and manually deploy
   exact `main` to Render Free. Single-phone smoke passed for main pages and a
   reported full flow; the New Recipe bottom-inset fix awaits phone retest.
3. Record a full recipe → Plan → week-wide review → Shopping → check-off
   cycle with two members, including an Android device. Check second-device
   refresh, household separation, sheets and keyboard, slow/failing requests,
   and the remaining Shopping manual regression cases.
4. Smoke-test installable native builds; record platform, build, and result.

Then begin the release-readiness work and repeated-use product validation
before adding deferred convenience features.

## Product decision

Create a new consumer product based on the lessons and domain model of the home dashboard. Do not simply wrap or publish the current Vite website.

The separate `meal-planner` repository now exists so the home dashboard can remain stable and the consumer product does not inherit unrelated dashboard functionality or private-server assumptions.

## Product thesis

The application is centered on this weekly loop:

```text
Save family recipes
        ->
Plan meals for the week together
        ->
Review the week's recipe ingredients together
        ->
Choose what to buy; combine matching ingredients and units
        ->
Use one shared shopping list
```

The working product hypothesis is:

> Busy couples and families need a faster way to plan meals collaboratively from their own recipes and decide what to buy without maintaining pantry inventory.

The likely positioning is:

> A low-maintenance family meal planner that uses your own recipes, shows the week's combined ingredients, and lets the household choose what goes on its shared shopping list.

## Competitive context

The broad category is validated but crowded. Existing products include Paprika, MealBoard, AnyList, Plan to Eat, Samsung Food, and Mealime.

- Paprika already provides recipe import, meal planning, grocery lists, and pantry tracking.
- MealBoard supports recipes, planning, pantry quantities, shopping lists, and pantry deduction.
- AnyList is strong at live shared lists, recipe organization, and household meal planning.
- Plan to Eat turns a personal recipe collection and calendar into an automatic shopping list.
- Samsung Food is strong at recipe discovery, importing, nutrition, meal planning, and shopping.
- Mealime is strong at personalized meal suggestions and consolidated grocery lists.

Therefore, `recipes + planning + pantry + shopping` is not sufficient differentiation on its own.

The most promising wedge is reducing pantry-management friction. The approved consumer v1 has a reusable Catalog, not inventory: it shows ingredients from the displayed week's meals, combines matching item/unit requirements, and asks members to select what they want to buy. Adding a meal does not prompt for on-hand quantities or alter Shopping.

Example:

```text
Monday recipe:     2 Unit tomatoes
Wednesday recipe:  2 Unit tomatoes
Friday recipe:     2 Unit tomatoes
Review row:        6 Unit tomatoes; member chooses whether to add it
```

Additional differentiators worth testing, but not all building at once:

- A household-first Sunday planning workflow
- Meal suggestions, voting, and cook assignment between partners
- Leftover, takeout, away, and repeat-meal handling
- Remembering family ratings, substitutions, and preferences
- Avoiding meals made too recently
- An optional on-hand aid, only if later user research justifies it
- Planning around expensive proteins or foods that need to be used soon

Do not initially compete on having the largest recipe database, AI-generated recipes, nutrition tracking, grocery delivery, barcode-complete inventory, or a social recipe network.

## Version 1 scope

Version 1 should include:

- User registration and login
- Email verification and account recovery
- Create or join a household
- Invite a partner or family member
- Shared household recipe library
- Create, edit, archive, search, and view recipes
- Food catalog with normalized names, categories, and default units
- Weekly meal-planning calendar
- A week-wide, explicit shopping-needs review with member-selected additions
- Consolidation of ingredients shared by multiple planned recipes
- One household-shared Shopping list with Catalog-backed, case-insensitive
  canonical items; no duplicate row for the same Catalog item
- Check, uncheck, edit, remove, store-filter/sort, and explicitly clear Shopping
  items, with an immediate row-only response to check/uncheck
- Loading, error, empty, and offline-aware states
- Household settings
- Account and household deletion
- Production backups, monitoring, and error reporting

## Explicit non-goals for the first release

Defer these until the core weekly loop is validated and reliable:

- Complete household-supply inventory
- Public recipe publishing
- Social feeds, comments, followers, and ratings
- Large proprietary recipe catalog
- Nutrition and macro calculation
- Grocery delivery integrations
- AI recipe generation
- Barcode scanning
- Complicated cross-unit conversion
- Paid subscriptions
- Full offline-first synchronization

## Target architecture

```text
Native iOS and Android application
React Native + Expo + TypeScript
                  |
                HTTPS
                  |
             FastAPI /v1
                  |
         Managed PostgreSQL
```

Supporting production services will eventually include:

- Clerk for managed authentication
- Transactional email for verification, recovery, and invitations
- Object storage for recipe images
- Error and crash reporting
- Structured logs and operational metrics
- A background worker or job service when asynchronous work is introduced
- A small public website for product information, privacy, terms, support, and account deletion

Environments:

- Local development
- Cloud staging
- Cloud production

Production secrets must live in the platform's secret manager. They must never be committed to Git.

## Recommended mobile stack

- React Native
- Current supported Expo SDK at implementation time
- TypeScript
- Expo Router
- A native-oriented component system
- TanStack Query for server state and caching
- React Hook Form and Zod for forms and client validation
- Clerk's Expo integration with SecureStore-backed session caching; do not persist raw access tokens separately
- An OpenAPI-generated TypeScript API client

The existing PrimeReact components and web CSS cannot be reused directly in React Native. The mobile screens will be rewritten with native components. Reusable knowledge and assets include:

- TypeScript experience
- API and endpoint design
- Domain names and workflows
- Validation rules
- Non-UI utilities where appropriate
- FastAPI concepts
- PostgreSQL schema and migration lessons

Do not use a thin web wrapper as the final consumer application. The mobile product should feel native and provide meaningful mobile behavior.

## Recommended repository structure

```text
meal-planner/
|-- apps/
|   |-- mobile/
|   `-- web/
|-- services/
|   `-- api/
|-- packages/
|   `-- api-client/
|-- db/
|   |-- migrations/
|   `-- seeds/
|-- docs/
`-- .github/
    `-- workflows/
```

Mobile source organization:

- Expo Router's `apps/mobile/src/app/` contains route screens and navigation
  layouts only; tests and supporting code live elsewhere.
- Feature-specific support code and tests live under `src/features/<feature>/`.
  App-wide UI stays in `src/components/`, shared hooks in `src/hooks/`, shared
  infrastructure in `src/lib/`, and theme/constants in their current shared
  locations. Do not create a generic `shared/` directory or empty scaffolding.
- Move only code that belongs to the feature being changed, update imports and
  tests, and preserve unrelated authentication/onboarding organization.

The initial web application only needs to support:

- Product/landing page
- Privacy policy
- Terms of service
- Support information
- Account deletion request or completion flow

A full consumer web application can be considered later.

## Core data model

The consumer database must become multitenant.

Core identity and household tables:

- `users`
- `households`
- `household_members`
- `household_invitations`

Core product tables:

- `catalog_items`
- `recipes`
- `recipe_ingredients`
- `meal_plan_entries`
- `meal_plan_entry_ingredients`
- `shopping_lists`
- `shopping_list_items`

Possible later inventory tables:

- `inventory_items`
- `inventory_transactions`
- `storage_locations`

Household-owned records must have a direct or unambiguous inherited `household_id`. Every API operation must verify that the authenticated user belongs to the relevant household.

Useful audit fields include:

- `created_by_user_id`
- `created_at`
- `updated_at`
- `archived_at` or `deleted_at`

Catalog names should use household-level, case-insensitive uniqueness so `Milk` and `milk` cannot become separate items in the same household.

Recipe visibility may eventually support:

- Private to a user
- Shared with a household
- Public/curated

Only household sharing is required for version 1.

## Security and multitenancy

Preventing cross-household data exposure is the highest-priority security requirement.

Required practices:

- Every household-scoped query is authorized against membership.
- Never trust a `household_id` received from the client without membership verification.
- Add automated tests in which one household attempts to access, update, and delete another household's resources.
- Use parameterized SQL.
- Validate all input at the API boundary.
- Return consistent, non-sensitive error responses.
- Apply rate limiting to authentication and expensive endpoints.
- Use structured logs with request IDs, without logging secrets.
- Consider PostgreSQL row-level security later as defense in depth, not as a substitute for application authorization.

## Authentication direction

Replace the current shared account with consumer authentication.

Prefer a managed identity provider initially rather than building password security, resets, token rotation, and abuse prevention entirely from scratch.

Required capabilities:

- Registration
- Email verification
- Passwordless email-code sign-in and sign-up, including returning-user access
- SDK-managed session persistence, rotation, and restoration
- Session revocation
- Brute-force protection
- Optional Apple and Google sign-in later
- Account deletion

Clerk manages the mobile session. Its Expo integration uses SecureStore-backed token caching, and the API client obtains a fresh token for each protected request rather than persisting raw access tokens itself. The FastAPI backend verifies Clerk session tokens and maps them to local users.

The first beta uses email verification codes only: no app password and no Google or Apple sign-in. If third-party login is introduced later, verify current Apple and Google store rules before implementation.

## API engineering plan

- Introduce API versioning under `/v1`.
- Keep route modules small and organized by domain.
- Move business logic into service modules instead of route handlers.
- Introduce repository/data-access modules where this improves testability.
- Use database transactions for multi-step operations.
- Create a consistent API error shape.
- Add pagination, filtering, and search where collections may grow.
- Generate the TypeScript API client from FastAPI's OpenAPI schema.
- Add idempotency to retry-prone operations.
- Add health and readiness endpoints.
- Add structured logging and request IDs.

Scheduling a meal must not write Shopping items. The later, explicit operation that adds selected reviewed ingredients to Shopping should be transactional and idempotent; a lost response must not duplicate items.

## Mobile experience priorities

Critical user journeys:

1. Register and create or join a household.
2. Invite a partner.
3. Create, import later, or select a saved recipe.
4. Place meals on a weekly calendar.
5. Review the displayed week's consolidated recipe ingredients.
6. Select what to buy and explicitly add it to Shopping.
7. Shop collaboratively and check items off.
8. Adjust the plan when the week changes.

Shopping-list interaction should be optimistic so checking an item feels immediate.
The approved Shopping redesign replaces the temporary free-text Add form with
a Catalog-item picker opened from the header `+`. Missing items go through
Catalog creation first. Each main-list row shows only amount and optional
store below the name; planned-meal usage belongs in Edit. Plan review cannot
add a duplicate Catalog item or silently combine unlike quantities. Clear
list requires confirmation and removes both to-buy and purchased rows across
all stores without altering Catalog, recipes, or meal plans. The design and
implementation boundary are in `docs/plans/household-shopping-redesign.md`.
The approved Add/Edit Shopping follow-up reuses the Catalog editor and
household unit/store forms inside the Shopping flow, and accepts mixed-fraction
amounts such as `2 2/3`. Its scope and remaining device checks are in
`docs/plans/shopping-add-details-catalog-actions.md`.
The implemented Shopping quick-add flow removes the intermediate Add details
step: selecting an existing Catalog item adds quantity `1` with its Catalog
unit and store defaults. The picker stays open for consecutive additions,
marks added items On list, briefly confirms each addition, and closes with
Done. A listed item opens Edit, where amount, unit, and store remain
adjustable. The picker and Shopping choice sheets use taller native opening
heights and keyboard-safe Create actions. A Shopping row supports a short
left-swipe trash reveal and a deliberate 65%-width full-swipe removal. See
`docs/plans/shopping-quick-add-flow.md` for this intentional change to the
earlier Add-details reference.
Shopping v1 is feature-complete for Felipe's current iPhone review, merged
and pushed to `main`. The identity-verified disposable-PostgreSQL run passed
145 tests with no failures or skips, and the dev migration is complete.
Felipe accepted the current iPhone picker/keyboard, repeat-add, rapid
checkoff, and swipe behavior. The full manual regression checklist, Android,
and two-device acceptance remain open; see
`docs/qa/shopping-manual-regression.md`. Later
mobile validation is recorded in the Shopping plans.

### Household invitation delivery

- For the current local-testing/shared-list slice, use manually shared invitation codes. The recipient enters the code in the existing join flow; invitation-link handling is out of scope for this slice.
- Later, owners should be able to share an invitation URL by text or another sharing channel. Opening the URL should open the installed app and prepopulate the invitation code, continuing through sign-in/sign-up when necessary.
- A link must preserve the existing server-side invitation checks: matching verified recipient email, expiry, and single-use acceptance. Opening a URL must not automatically accept an invitation.
- Plan and review cross-platform link routing, behavior when the app is not installed, and safe handling of codes before implementing this follow-up.

Initial offline behavior should be deliberately modest:

- Cache the last successfully loaded shopping list and current meal plan.
- Allow optimistic shopping-list interactions.
- Retry failed mutations.
- Clearly indicate unsynchronized changes.

Full offline conflict resolution can wait until real usage proves it necessary.

## Recipe exploration strategy

Treat the household recipe library and public recipe exploration as separate product layers.

- Version 1: recipes created, saved, and shared inside a household
- Version 1.1: curated starter recipes owned or properly licensed by the product
- Later: public/community recipes or licensed external recipe data

Do not copy or republish recipe instructions or photographs without appropriate rights. Imported recipes should preserve provenance and attribution. The product may store a source link plus user-authored adjustments rather than republishing protected content.

## Quality strategy

Backend:

- Unit tests for domain calculations
- Integration tests against PostgreSQL
- Authorization and tenant-isolation tests
- Migration tests from an empty database
- Migration tests from representative older snapshots
- Transaction and idempotency tests
- API contract tests

Mobile:

- Component tests for reusable UI and forms
- End-to-end tests for the critical weekly loop
- Physical-device testing on iOS and Android
- Slow-network, intermittent-network, and airplane-mode tests
- Accessibility testing

Operations:

- Automated database backups
- Point-in-time recovery when supported by the managed database
- Periodic restore drills
- Crash reporting
- API error monitoring
- Availability checks
- Database and resource usage alerts

## Product validation before the large build

Moving forward is an explicit decision, even though competitors exist. Validation should happen alongside early engineering rather than being skipped.

### Competitor test

Use Paprika, AnyList, MealBoard, Samsung Food, and Plan to Eat or Mealime for a real planning cycle. In each product:

- Save three personal recipes.
- Plan five dinners.
- Review what the household actually needs without an inventory ledger.
- Generate a shopping list.
- Share the workflow with a partner.
- Shop from the result.
- Change the plan during the week.

Record every slow, confusing, manual, or missing step.

### Current-product observation

Continue using the deployed home-dashboard version and log:

- Time required to plan the week
- Repeated data entry
- Incorrect generated quantities
- Stale pantry information
- Manual shopping-list cleanup
- Features used without prompting
- Features ignored
- Problems caused by midweek plan changes
- Whether the household voluntarily returns the next week

### Interviews

Interview approximately 10 to 15 couples or families. Ask about existing behavior before pitching the solution:

- How do they decide what to eat?
- Where are recipes kept?
- How is the shopping list created and shared?
- What repeatedly goes wrong?
- Which apps have they tried and abandoned?
- Why do they avoid or stop maintaining pantry inventory?
- What do they duplicate, forget, or waste?

Positive evidence includes several households describing the same recurring pain, agreeing to test weekly, and showing willingness to pay or switch from an existing workaround.

## Delivery roadmap

The following estimate assumes solo, part-time development. A realistic target is approximately five to eight months for a disciplined first public release. A tightly scoped full-time effort could reach beta sooner.

### Phase 1: Product definition (1-2 weeks)

Deliverables:

- One-page product brief
- Defined target household
- Version 1 scope and non-goals
- Screen map
- Five critical user journeys
- Household permission rules
- Ingredient and quantity rules
- Initial success metrics
- Competitor-friction notes

Exit condition:

- The core user and weekly problem can be explained clearly without listing features.

Suggested product metric:

> A household plans at least three meals and uses the resulting shopping list during the same week.

### Phase 2: New repository and cloud staging (2-3 weeks)

Deliverables:

- New repository and directory structure
- Expo application shell
- FastAPI `/v1` foundation
- Managed staging PostgreSQL
- Automated test workflow
- Automated staging deployment
- HTTPS staging domain
- Migration pipeline
- Health/readiness endpoints
- Structured logs
- OpenAPI TypeScript-client generation

Exit condition:

- A mobile development build can securely call a deployed staging API.

### Phase 3: Users, households, and authorization (4-6 weeks)

Build in this order:

1. Consumer authentication
2. Users
3. Households
4. Household membership
5. Invitations
6. Household-scoped catalog
7. Household-scoped recipes
8. Meal plans and shopping lists
9. Cross-household isolation tests

Exit condition:

- Two separate test households can use the service without seeing or mutating each other's data.

### Phase 4: Mobile foundation (2-3 weeks)

Deliverables:

- Registration and login
- Session restoration
- Onboarding
- Create/join household
- Navigation architecture
- Reusable native styling and form components
- API loading, error, and empty states
- Secure token storage
- Theme and accessibility foundations

Exit condition:

- Installable development builds work on a physical iPhone and Android device.

### Phase 5: Core vertical slices (6-10 weeks)

Implement in this order:

1. Shared shopping list
2. Food catalog (reusable items, not inventory)
3. Recipe creation and library
4. Weekly meal planner
5. Week-wide ingredient consolidation and explicit shopping selection
6. Household invitations and settings

Exit condition:

- A household can complete the recipe -> plan -> review/select -> shopping -> checked-off loop on both platforms.

### Phase 6: Security, quality, and operations (3-5 weeks)

Deliverables:

- Tenant-isolation test suite
- Critical end-to-end tests
- Migration and restore tests
- Rate limits
- Production secret management
- Crash and error monitoring
- Accessibility pass
- Slow/offline-network pass
- Account and household deletion
- Privacy-minimal analytics, if any

Exit condition:

- The team can detect failures, restore data, and demonstrate that household boundaries are enforced.

### Phase 7: Private beta (3-5 weeks)

Recruit roughly 10 to 20 households.

Track:

- Weekly planning completion
- Shopping-list usage
- Week-two and week-four retention
- List corrections and duplicate items
- Shopping-review abandonment or confusion
- Invitation success
- Crash-free sessions
- Support requests and confusion points

Exit condition:

- Multiple households repeatedly complete the core loop with limited direct assistance.

### Phase 8: Store preparation and release (3-6 weeks)

Deliverables:

- Final product name
- App icon and launch assets
- Confirm the already selected iOS bundle identifier (`com.efelio.mealplanner`)
- Confirm the already selected Android package name (`com.efelio.mealplanner`) and Expo scheme (`mealplanner`)
- Privacy policy
- Terms of service
- Support page and email
- Account deletion page
- Store descriptions and screenshots
- Apple privacy disclosures
- Google Data Safety declaration
- Reviewer/demo account
- TestFlight build
- Google internal and closed testing
- Staged production rollout

Exit condition:

- The application is approved, downloadable, monitored, and supported on both stores.

## Current store considerations

These requirements change and must be rechecked against official documentation near submission time.

As of this document's date:

- Apple Developer Program membership is USD $99 per year.
- Google Play registration is USD $25 once.
- Apple individual enrollment displays the developer's legal name as the seller.
- Organization enrollment generally requires a legal entity and D-U-N-S number.
- Newer personal Google Play accounts require a closed test with at least 12 testers opted in continuously for 14 days before applying for production access.
- Applications offering account creation must provide compliant account-deletion capabilities.
- Google distributed builds require a Data Safety declaration and privacy-policy link.
- Google Play submissions must meet the current Android target API requirement.
- Apple submissions must use the current required iOS SDK/Xcode toolchain.

Decide early whether the app should be published under Felipe's legal name or a business/brand. If the latter is important, consider forming the legal entity before opening final store accounts.

## Monetization

Keep the initial beta free.

Do not add subscriptions until real households repeatedly use the weekly workflow. Paid digital features introduce store billing, entitlement management, customer support, refund handling, and additional policy work.

Possible later paid value:

- Multiple households or advanced collaboration
- Rich planning history and reusable plans
- Advanced imports
- Pantry expiration and waste-reduction tools
- Budget and store intelligence
- Premium household automation

Any monetization plan must be validated and checked against current Apple and Google billing policies before implementation.

## Approximate early operating budget

- Apple Developer Program: $99/year
- Google Play registration: $25 once
- Domain: approximately $10-$25/year
- Early cloud infrastructure: roughly $30-$100/month depending on database, API host, email, storage, monitoring, and traffic

Provider pricing should be checked when selecting services.

## Original first 30-day execution plan

This is the initial sequencing baseline, not the current sprint checklist. The status snapshot above records what has actually been completed.

### Week 1

- Write the one-page product brief.
- Select a working product name.
- Create the new repository.
- Diagram the current and proposed data models.
- Write the five critical user journeys.
- Begin competitor workflow testing.

### Week 2

- Create the Expo mobile application.
- Establish routing, theming, and reusable native form patterns.
- Create the FastAPI `/v1` project structure.
- Configure backend and mobile tests.
- Generate an initial TypeScript client from OpenAPI.

### Week 3

- Evaluate and select managed authentication.
- Implement users, households, and memberships.
- Write the first tenant-isolation tests.
- Deploy the authenticated API to staging.

### Week 4

Build the first end-to-end vertical slice:

```text
Register
  -> create household
  -> invite partner
  -> add shopping item
  -> see it on the partner's device
  -> check it off
```

This milestone validates authentication, multitenancy, mobile networking, shared state, database persistence, and cloud deployment before rebuilding the more complicated recipe workflow.

## Major risks

- Building a generic feature clone without a compelling reason to switch
- Cross-household data exposure
- Shopping review becoming too tedious for sustained use
- Incorrect ingredient matching, consolidation, or unit conversion
- Recipe-content copyright or licensing problems
- Offline mutation conflicts
- Overbuilding public recipe exploration before the private household loop works
- Delaying real-user testing until after months of development
- Treating app-store submission as a final-day administrative task
- Adding monetization before retention is demonstrated

## Milestones

- **M0 - Existing prototype:** The private family dashboard proves the domain workflow.
- **M1 - Secure cloud foundation:** Staging API, managed database, authentication, and household isolation work.
- **M2 - Shared-list vertical slice:** Two household members use an installable mobile build and a shared list.
- **M3 - Core-loop build:** Recipes, planning, week-wide ingredient review, and member-selected shared-shopping additions work end to end.
- **M4 - Private beta:** 10-20 households test the app repeatedly.
- **M5 - Store ready:** Security, reliability, privacy, account deletion, support, and store assets are complete.
- **M6 - Public release:** iOS and Android versions are available through staged rollout.

## Historical immediate milestone (October 7, 2026)

The cloud-backed, household-isolated shared-shopping-list foundation is in place. Catalog merged through PR #13 and Recipes through PR #14 as `ac5dcf0`; the Recipes migration is not deployed to staging. On a separately verified `meal_planner_disposable_test` container, migrations reached `household_recipes (head)` and the full API suite passed 120 tests with no skips. The separate native-sheet slice has since replaced the rejected custom Ingredient Details drag; Felipe considers Recipes v1 and the sheet UI finished for now, while broader device/reference acceptance remains pending. Its local mobile normal and no-cache runs each passed 41 suites / 263 tests, plus TypeScript, lint, web export, and whitespace checks. Hosted Mobile CI for PR #14 failed the five Expo patch-alignment recommendations; Felipe explicitly approved merging with that known result and deferred those updates. Catalog remains inventory-free. The household-scoped weekly Plan and explicit shopping-review slice is implemented in focused commits on `codex/household-meal-planning`; it has not been pushed or deployed. Details and exact validation limitations are recorded in `docs/plans/household-scoped-meal-planning.md`. In this session, the normal mobile run passed 44 suites / 281 tests, API Ruff and non-database validation passed, while the cache-cleared cold run had five 5-second test timeouts in other suites. API pytest reported 85 passed and 50 PostgreSQL-backed tests skipped because `DATABASE_URL` was absent. Migration/head verification and all database integration tests are pending a verified `meal_planner_disposable_test` connection. The four visual references were reviewed before coding, but side-by-side running-device and native sheet behavior acceptance remain outstanding; no Android emulator was available and no iPhone check was performed. The optional-side image remains deferred and outside v1 scope.

Cloud staging and CI merged through PR #11 and are provisioned for test-only use on Render Free and Neon Free. The committed workflow passes on push and pull-request triggers, including disposable PostgreSQL validation (56 tests, 0 skipped) and mobile checks; the approved Expo patch alignment passes compatibility/Doctor checks. Felipe reports that two physical devices completed the invited-user/shared-household flow through the Render-backed API and saw the same shopping list; device operating systems were not recorded. After Render slept, the app showed a loading indicator for about one minute and then loaded successfully. This is an observed successful cold wake; failed-wake retry behavior remains untested, and acceptance of the roughly one-minute latency remains undecided. Keep the total cost at $0/month, local API as the everyday development default, and staging data test-only with Felipe manually reviewing and clearing it within 30 days. Staging does not establish production reliability, backup/recovery readiness, broad release validation, or store readiness; Android-specific acceptance and native-build/smoke testing remain outstanding. See `docs/plans/free-cloud-staging-and-ci.md`.

## Decision log

- Continue with the consumer application despite existing competitors because it remains valuable as a portfolio project and may find a useful product niche.
- Use the current home dashboard as a proven prototype and learning source, not as the consumer production deployment.
- Use the separate `meal-planner` consumer-product repository.
- Keep FastAPI and PostgreSQL.
- Build a native React Native/Expo mobile application rather than wrapping the existing website.
- Use Clerk for passwordless email-code authentication in the first beta; defer social sign-in.
- Use `com.efelio.mealplanner` for the iOS bundle identifier and Android package, with `mealplanner` as the Expo scheme.
- Make household multitenancy and authorization foundational work.
- Keep the current invitation-testing slice code-only; add text-shareable invitation URLs that open the app and prepopulate the code in a later approved slice.
- Prioritize the low-maintenance, household meal-planning loop: combine matching recipe ingredients for the week, then let members select what to buy without tracking on-hand inventory. Members can edit each known combined amount before adding it to Shopping (for example, 3 pounds needed but only 1 pound to buy); see `docs/plans/meal-plan-shopping-amount-adjustment.md`.
- Keep one recipe per day/meal slot for the first Plan version. Consider an optional side attached to a planned meal later, without making it part of the saved main recipe.
- Keep the initial beta free and defer speculative features.
- Profile hub implementation merged to `main` through PR #9 and accepted by Felipe after iPhone testing; it replaces Settings with Profile while retaining account, household, and household-targeted invitation destinations. Household management merged to `main` through PR #10; only the reported role-update and pull-to-refresh iPhone checks are accepted, while Android and broader device acceptance remain outstanding. Cloud staging/CI merged through PR #11; its CI checks pass, and the Free/$0 Render/Neon staging API is deployed for test-only use. Felipe reports a two-device invited-user/shared-list flow succeeded against staging, with OS unconfirmed, and a Render cold wake displayed loading for about one minute before succeeding. Failed-wake retry behavior remains untested, and acceptance of the roughly one-minute latency remains undecided. Keep local API as the default, manually clear staging-only test data within 30 days, and treat Android-specific acceptance, native-build/smoke testing, production reliability, and broader release readiness as outstanding. See `docs/plans/profile-hub-replacement.md`, `docs/plans/household-management.md`, and `docs/plans/free-cloud-staging-and-ci.md`.
