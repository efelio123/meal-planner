# Meal Planner — complete project handoff

**Prepared December 15, 2026 · America/Phoenix.** This is the transfer record for a new agent/model. Felipe specifically requests a detailed handoff and a summary back from the receiving agent explaining what it learned. Read the receiving-agent instructions at the end before taking action.

## 1. Read this first: current state and critical boundaries

Meal Planner is a working, privately tested family meal-planning application, with a separate product website and browser demo. The product is well beyond its original prototype, but is **not a completed public App Store/Google Play launch**.

There are four different states. Never collapse them into “the latest version.”

| State | Exact checkpoint | Meaning |
| --- | --- | --- |
| Accumulated development source | `f6e94fe83b2367d02bdbf4eb63a93fa1196f8164`, branch `codex/fix-plan-recipe-catalog-navigation` | Contains accepted product fixes, website work, account deletion and recovery source. Not all of it is deployed. |
| GitHub main | `225b62c42989e6ab337162cd17760066d6b3c3e7`, PR #17 | Behind the accumulated branch by 78 commits at handoff inspection. Do not start from main assuming it contains the family phone build. |
| Accepted family phone source | `8064bdcf275329e0fe3ad2c963c790de4fa88390`, branch `codex/family-recipe-release-20261129` | Isolated family-compatible mobile source, explicitly excluding unshipped account-deletion/recovery rollout. Both iPhones received this code; renewed December 7. |
| Live Mac family API/database | API source `1b3a970`, image `meal-planner-trial-api:family-widgets-1b3a970`, schema `widget_devices` | Private real family data. Account deletion and `deletion_history` are not enabled here. Do not migrate it to development HEAD. |

This handoff is on `codex/project-handoff-20261215`, branched from `f6e94fe`; its additions are documentation, not another app release. Repository: [efelio123/meal-planner](https://github.com/efelio123/meal-planner). **GitHub reports PUBLIC visibility**, verified December 15. Older plans/PR language calling it private is stale. Keep private operations details out of Git.

[Draft PR #18](https://github.com/efelio123/meal-planner/pull/18) preserves the accumulated development work. It is OPEN and DRAFT, not merged. Website CI passes; Mobile and API checks fail at documented gates. There is no approval to merge it merely because the family app works.

**Most recent task completed:** renew the unchanged accepted app/widgets on both family iPhones. Both were installed in place and successfully launched December 7 after on-device developer verification. Their earliest profile expired **December 14, 2026 at 4:57 p.m. Arizona time**. As of this handoff date that expiration has passed. Renewal is the likely next operational request; this handoff did not renew/install anything.

**Fresh read-only checks on December 15:** Mac family health returned `{"status":"ok"}`; active release still records phone source `8064bdc`, December 7 renewal and the expiration above. The backup LaunchAgent exists, retains its 03:15 schedule/RunAtLoad, and last exit code is 0. No new full backup/restore drill, device launch, provider delivery or app test is claimed by these observations. No listeners were found on the inspected usual Windows development ports; do not assume November's servers remain running.

### Explicitly deferred, not newly required for family use

On November 13 Felipe clarified that the Mac deployment is just his family's private trial. Further production Firestore provider pilot, deletion-history/retention rollout and public infrastructure work were paused. Preserve the implemented code and evidence; do not resume cloud provisioning, deploy deletion to the family database, delete old backups or make production-readiness claims without a new decision.

The current request is an **agent transfer**, not authorization to implement the backlog, renew phones, merge, publish the website, send mail, migrate a database or create cloud resources.

## 2. Transfer files, authority and reading order

Read these in order:

1. [Root working agreement](../../AGENTS.md) and [mobile working agreement](../../apps/mobile/AGENTS.md).
2. This entire handoff, then [the original feedback snapshot](ORIGINAL_BATCHED_FEEDBACK.md).
3. [Consumer plan](../CONSUMER_APP_PLAN.md), especially the current-priority override. It deliberately retains old starting-point/milestone text. Statements such as “no native application,” temporary Shopping startup, restrictive Member defaults and old phone builds are historical, not current facts.
4. [V1 closeout checkpoint](../qa/v1-closeout-checkpoint.md), [family review index](../qa/family-trial-review-checklist.md), [November 29 release record](../qa/family-recipe-release-20261129.md), [latest recipe QA](../qa/recipe-editor-followups-20261122.md).
5. [Complete document index](DOCUMENT_INDEX.md). It lists every existing plan, QA record and design reference index rather than discarding earlier work.
6. The **private operations companion**, supplied separately outside Git. It contains current machine paths, SSH invocation, phone identifiers, artifact/receipt locations and operational recovery pointers, but no secret values. It is necessary for remote operations and cannot safely be committed to the public repository.

Authority: Felipe's latest explicit decisions override earlier proposals. Current code plus dated verification determines implementation; Mac `active-release.json` and per-phone installation receipts determine deployment. A plan checkbox or compiled binary is not physical acceptance. This document consolidates status; linked source evidence retains the detailed test boundaries.

If the private companion or another required source is unavailable, name the missing piece in the readback. Never fill gaps by assuming credentials, defaults, source equivalence or deployment state.

## 3. Product purpose and owner preferences

The app originated in a separate home-server family dashboard. This consumer repository was intentionally separated so the dashboard stays stable. Do not fold dashboard authentication, data or unrelated home-server features into this product.

The practical problem: after work, an unplanned family can waste an hour deciding what to cook and checking ingredients. Planning ahead removes that daily indecision. The approved website headline is **“Dinner, decided.”**

The core loop is:

1. Save the family's own recipes against reusable Food Catalog items.
2. Plan meals by day and breakfast/lunch/dinner slot.
3. Explicitly review the planned recipes' combined ingredient requirements for a selected date range.
4. Adjust/select what the family actually needs to buy.
5. Add those choices to one shared household Shopping list, also usable for non-food supplies.

**Catalog is not pantry inventory.** Scheduling a meal must not prompt for quantities on hand or automatically mutate Shopping. The original legacy inventory/auto-add behavior was deliberately replaced. Review shopping needs is an explicit, transactional, retry-safe operation. Do not restore the old dashboard workflow from historical descriptions.

Felipe wants a useful consumer product and a credible resume/learning project. Explain decisions and practical tradeoffs clearly, but the public website should market an app, not become an engineering case study. No invented testimonials, downloads, ratings or pricing.

The current name stays **Meal Planner**. “All Set” was liked, researched, and judged unavailable/conflicted; later alternatives were rejected. Felipe ultimately chose the descriptive placeholder rather than delaying the product. Naming is not an active blocker. Recheck availability if he asks to rename; historical searches do not establish legal clearance or reserve titles. The theme's `TODO(app-name)` can remain while this name is retained.

### Working agreement to preserve

- Plan every medium/large feature in `docs/plans/`, present it, and wait for approval before implementation. A small low-risk follow-up can be implemented directly with an explanation and proportionate validation.
- The chat agent implements approved work directly. The old separate VS Code coding-agent handoff is retired. Do not spawn other coding agents or make concurrent shared-worktree edits unless Felipe explicitly requests it.
- Use focused branches and commits; preserve unrelated work. Do not implement directly on main by default.
- Finish the intended slice before a coordinated validation pass. Do not repeatedly run tests between partial edits. Fix failures and rerun relevant checks; broaden only when warranted.
- Differentiate source complete, automated tests passed, physical review passed, installed, launched, merged and deployed. Report skips/unrun cases honestly.
- Routine UI review uses the current appearance; run a dedicated light/dark pass before major deployment. Major schema/data changes need the full disposable-PostgreSQL suite; small client fixes need targeted checks.
- For new libraries/technology, verify current official docs against installed versions. Dependency changes need an approved plan or explicit approval; do not run `npm audit fix --force` or bulk-upgrade simply to make counts green.
- Total cloud/CI target is **$0/month**. No paid tier, billing account, card, domain purchase or charge without explicit approval. If a free quota runs out, wait rather than upgrade.
- Do not publish secrets, `.env`, personal data, phone IDs or private operational records to the PUBLIC repo. Do not send external messages unless explicitly authorized.
- Use existing context/access before repeatedly asking for permission or Mac access. Routine signing renewal is already authorized when requested. Ask only for a verified blocker such as actual Apple sign-in, Mac unlock, phone unlock or device absence.
- When user feedback reports a shared layout defect, audit related page families and prevent recurrence in the agreements. Do not patch only the first example with guessed padding.

## 4. Repository, stack and code map

The active implementation worktree is separate from the original Documents checkout. Exact private Windows paths are in the companion. The original Documents and Android worktrees were still at old `a4b9986` branches on December 15. Running Expo there produces the old SDK/app and was a source of confusion. Confirm `pwd`, branch and package versions before starting anything.

| Area | Responsibility / entry points |
| --- | --- |
| `apps/mobile/` | Expo/React Native consumer app; iOS, Android and web adaptations. |
| `apps/mobile/src/app/` | Expo Router route screens/layouts only. No tests, helpers or generic components here. |
| `src/features/` | `catalog`, `recipes`, `meal-plan`, `shopping-list`, `household-management`, `household-invitations`, `household-permissions`, `appearance`, `calendar-sync`, `widgets`, `account-deletion`, `identity`, `navigation`, `native-sheets` and their tests. |
| `src/components/`, `src/hooks/`, `src/lib/`, `src/constants/` | Shared UI/frame/keyboard/emoji contracts, theme hooks, HTTP/session infrastructure, permission contracts and semantic themes. |
| `apps/mobile/modules/meal-planner-widgets/` | App-owned Expo native module, Swift/WidgetKit and Kotlin/Glance, storage/outbox/core and native tests. |
| `apps/mobile/plugins/` | Native config generation/integration; inspect actual files before regenerating. |
| `apps/widget-lab/` | Historical isolated feasibility/probe code, fictional data; not the family app or deployment target. |
| `apps/web/` | Product website, independent local fictional demo, separate real-account deletion route and support form. |
| `services/api/` | Python FastAPI `/v1`, SQLAlchemy/Psycopg, Clerk verification, domain services and tests. `main.py` contains route/model wiring; widgets and deletion also have route modules. |
| `services/api/src/meal_planner_api/recovery/` | Signed backup, journal, isolated restore, encrypted daily backup, retention and authoritative deletion-history tooling. |
| `services/api/ops/` | Operator instructions, pinned native age installer and safe example configs/LaunchAgents. Examples do not activate anything. |
| `db/migrations/versions/` | Handwritten Alembic migrations; do not use autogenerate. |
| `docs/plans/`, `docs/qa/`, `docs/design/` | Reviewed scope, precise evidence/remaining checks and reference images. |

### Installed source versions, not an upgrade recommendation

Mobile manifest: Expo `~58.0.22`; Router `~58.0.29`; React `19.3.0`; React Native `0.88.1`; Clerk Expo `^4.14.1`; Gesture Handler `~3.3.0`; Reanimated `4.7.1`; Worklets `0.13.0`; Sortables **1.10.1 pinned**; Haptics `58.0.7`; Calendar `~58.0.6`; SecureStore `~58.0.2`; TypeScript `~6.0.3`; Jest `~30.5.2`/jest-expo `~58.0.13`. The package lock, not just these ranges, is the actual resolved dependency record.

API declares Python >=3.13, FastAPI, Pydantic, SQLAlchemy, Psycopg, Alembic and Clerk backend SDK; use `uv.lock`. Firestore `2.34.1` and google-auth `2.62.2` belong to the implemented but deferred recovery authority. Their presence does not mean a live provider exists. Operator tooling was separately validated on Python 3.14. Web requires Node >=22 and has a small Node build/server/test setup rather than a new framework.

The roadmap's proposed TanStack Query, React Hook Form/Zod, generated OpenAPI client, managed storage and observability are not proof those systems exist. Inspect current source before introducing abstractions. Current feature providers/hooks and shared HTTP client already carry session/household state.

### Authentication, tenancy and data invariants

- Clerk passwordless email-code auth is implemented, with SDK/SecureStore session persistence. Beta does not use Apple/Google social sign-in. Never log bearer tokens or persist extra raw access tokens.
- API accepts verified Clerk `session_token` bearer values, maps them to local users and gets identity attributes server-side. It provisions the local user on protected routes; `/v1/me` need not be called first.
- `CLERK_AUTHORIZED_PARTIES` must match a real native token `azp` if present; omit it when tokens lack `azp`. Do not guess `localhost:8081` or relax verification to fix auth failures. `CLERK_AUDIENCE` is optional only when actually configured.
- Household IDs from clients are not authorization. Check active membership and action permissions server-side; transactional household locks serialize destructive operations and last-owner rules. Parameterized SQL, revision/conflict handling and stale-session guards matter.
- Users can belong to multiple households; the active household is a device preference. Creating another household opens its details without silently switching the active household.
- Display names are non-unique, trimmed 1–80 Unicode characters with controls rejected. Existing nameless accounts complete their profile without requiring sign-out; existing first/last names are retained appropriately.
- Invitations currently use manually shared codes, verified-recipient email matching, expiry and single use. Only digests are stored. Lost codes are reissued/replaced by owners, not recovered in plaintext. Invite URLs/deep links are a future reviewed feature and must not auto-accept.
- Shopping has one canonical Catalog-backed row per household/item, case-insensitive Catalog identity, not arbitrary duplicate free text. To-taste recipe amounts are null, not zero. Ordered recipe occurrences have stable keys; do not deduplicate/rekey them during dragging/import.
- App reads and writes must be scoped to user/session/household. Old requests cannot overwrite a switched household or abandoned draft. Read refreshes must not masquerade as meal/calendar mutations.

### Migration chain and environment warning

The source chain is:

`identity_and_households → household_shopping_lists → household_management_profiles → household_catalog → catalog_starter_categories → catalog_category_emoji → household_recipes → household_meal_planning → household_shopping_catalog_items → meal_plan_special_entries → recipe_ingredient_sections → member_permissions → calendar_sync → widget_devices → account_deletion → deletion_history`.

Source HEAD is `deletion_history`; the family database remains **`widget_devices`**. A prior Windows local observation was `account_deletion`, so it may be behind source HEAD too. Re-inspect the intended DB before any migration. Never run `upgrade head` casually against the family or shared development DB because this document mentions it. Disposable tests must use `meal_planner_disposable_test` or explicitly owned isolated recovery containers, never family data.

## 5. Implemented product work and accepted interaction details

The complete ID inventory is copied into [original feedback and status](ORIGINAL_BATCHED_FEEDBACK.md). B01–B13, F01–F17 and R01–R33 there preserve implementation versus fresh per-item review; an unchecked fresh-review cell does not mean the feature was never built. Dates and device scopes matter.

### Foundation, Catalog, households and navigation

The signed-in tabs are **Plan, Recipes, Shopping, Catalog, Profile**. Plan is the intended startup destination; earlier placeholder/temporary Shopping-start text is superseded. Auth/onboarding, household create/join/select, Profile/display-name completion, household settings, owner membership/role/remove/leave and invitation reissue are implemented. Owner Delete household is an internal soft-delete/access-denial operation and differs from self-account erasure.

Catalog supports Food and Household items, categories/emoji, Stores, Shopping Units, default shopping preferences, optional recipe units and archive state. Store/category/unit management is reused across entry origins. Household items no longer show an empty More details disclosure. Earlier disclosure-arrow consistency issues were repaired; preserve consistent fixed-size expanded/collapsed affordances.

The original blank Catalog-edit report became unreproducible and Felipe later explicitly marked **B11 resolved by retest**. Do not invent a speculative loading fix. Category Edit now has a labelled bordered editable name field. Its Food/Household Type remains read-only with a simple Type label; Felipe rejected additional “cannot be changed” text.

The layout audit covered all page families, not just Household details/My households/Manage Categories. `Screen` requires a presentation-aware layout: `tab-root`, `tab-stack`, `stack-modal`, or `standalone`. Route wrappers pass that contract to shared forms/managers. Native stack headers and native tabs own different insets. Never infer visible tab chrome simply from a route folder.

### Recipes, ingredient entry and sections

- Create/edit/archive/search/view recipes; list/grid views and pull-to-refresh retain search and reveal another member's additions.
- Selecting a Catalog ingredient inherits its saved recipe unit, including ingredients created during the recipe flow. Existing explicit custom/no-unit/recipe overrides must not be overwritten.
- Blank amount means **To taste** even when a default unit is selected. Regular keyboard accepts fractions/mixed fractions such as `2 2/3`. The proposed decimal keypad with extra `/` and Space controls was tried, rejected and reverted. Do not reintroduce it.
- One unit list replaces a separate Volume/Mass/Count dimension picker; dimensions remain internal. Shopping-unit preference and recipe measurement units are distinct concepts.
- Ingredient search keeps Create Food item reachable beneath long results. Search-to-create seeds the missing ingredient/Store/Shopping Unit/category name once, without clobbering edits or leaking scope.
- Ingredient details has a chevron/clickable ingredient card opening the shared Catalog details/Edit screen. Back returns through the retained ingredient and recipe drafts, including Plan-origin recipe creation.
- Both the unit-search Use custom unit action and the custom-name confirmation remain visible above the keyboard/prediction bar. Use accepted search-footer styling, not a new visually unrelated button.
- Recipe Create **and Edit** warn before losing actual unsaved changes through Back or tab pop-to-root/double-tap; Keep editing and Discard changes, no warning after successful Save. Moving through retained tabs/sheets is not automatically discarding a draft.
- Named ingredient sections have persistent order/assignment and manage/add/edit/remove flows. Other ingredients appears **after** named sections. Larger section headings distinguish them. Manage sections sits beside Ingredients; section headers have a plus; the single main Add ingredient remains at the bottom.
- Add section sits top-right beside Ingredients when no sections exist, and below the ingredient content once sectioned. Section manager name and Edit/Remove/drag controls must be vertically centered. The details sheet's top-right Add submits like its bottom action; sectioned ingredient details open expanded, not cramped at medium height. Existing ingredient edits use Save.
- Import is inside Add ingredients, **below Create Food item from Catalog**, not a top-level Copy recipe action. Searchable recipes expand for sections; import a whole recipe or one section. Whole recipe imports independent editable ingredients **and all directions**; one section imports ingredients only. Directions append. No source recipe mutation, hidden scaling or invented section-to-direction association. Remove the rejected “includes all directions”/“ingredients only” captions. Sectioned directions remain a future companion feature.

### Dragging: original reorder plus the latest cross-section fix

Use three horizontal lines on the right, not a three-dot action menu or revealed Move up/down buttons. Hold to lift, animated neighbor reflow/drop, edge auto-scroll, stable occurrence keys and persisted order. Expo Haptics supplies one subtle grab vibration; Sortables automatic haptics are disabled. Separators must stay in place, with no travelling top border or top-drop flash. Keep accessible alternative actions even though no extra visual move buttons were requested.

The latest approved batch also supports moving ingredients **between sections**, including empty/single-row sections and Other ingredients. The target is a white overlay at **15% opacity**, not opaque white with different text colors. Final technical implementation:

- `recipe-ingredient-sections.tsx`: shared `Sortable.MultiZoneProvider`/zone ownership and destination highlight.
- `recipe-ingredient-list.tsx`: UI-thread row measurements, insertion anchors, positive release vs genuine cancellation, reduced-motion/within-section behavior and haptics.
- `recipe-ingredient-transfer.ts`: pure atomic validation/transfer preserving occurrence identity, amount, units and notes; rejects stale/deleted source/target/anchor and duplicate keys.
- Sortables creates a floating visual copy; `useIsInPortalOutlet()` prevents a second passive gesture observer there. Terminal touch state is monotonic: late Cancel cannot overwrite confirmed release, and late Up cannot overwrite genuine cancellation. This fixed upward drops that highlighted a destination but returned to their original place.
- React Native 0.88 removed `StyleSheet.absoluteFillObject`; use the installed `StyleSheet.absoluteFill` API. Do not resurrect the removed helper from an older example.

The same batch fixes Plan → Add meal → Create recipe → Add ingredient → Create Food item → Create/Manage Store/Unit/category. These management pages now stay in Plan's owning stack, with shared forms, proper Back and prefilled edits. `CatalogItemForm` and `CatalogChoiceManagement` take explicit `recipeRouteBase`; thin Plan wrappers register `plan/catalog-choices/[kind]/...` and `plan/sheet/choice`. Do not confuse recipe-origin Plan routes with Plan shopping-review routes.

Recipe cover → Use emoji no longer opens an empty sheet: `RecipeEmojiSheet` renders one direct bounded ScrollView under the owning native sheet, preserving EmojiInput and Use/Cancel/Back/Clear semantics, rather than adding the extra keyboard-safe wrapper that broke sizing.

**Rejected latest change:** a Save action above the direction keyboard. It was initially approved/implemented, then Felipe explicitly disliked it. `d80b2bc` removes the footer, focus refs/state and keyboard fallback. Preserve original multiline direction entry. The latest accepted source does not have that Save button.

Key commits: `470d9e5` original four-part implementation; `c7f8a1a` approval/QA; `d80b2bc` final drag/tint/directions correction. Felipe accepted final local Expo behavior November 29. The isolated source `8064bdc` combines the accepted pre-deletion `4fbcae2` mobile baseline with only the mobile patches from `470d9e5`/`d80b2bc`. It was not assembled by copying entire files from the account-deletion branch without review.

### Shopping and shopping-needs review

- Add/re-add semantics: explicitly adding an already-purchased item unchecks it even if amount is unchanged; preserve its current amount/unit/store. Ordinary Edit can retain purchased state. Reconcile canonical IDs and races rather than inserting duplicates.
- Clear purchased items leaves unpurchased rows; Clear entire list remains distinct. Household-wide scope includes all Stores, with explicit destructive confirmation and transactional server cleanup.
- Search initially filtered only the list. Felipe later chose combined **Shopping and Catalog search**, with Add/Add again and explicit scoped Create. Existing matches, purchased results, current Store filter explanations and confirmation/pending states remain understandable. It is not a hidden free-text duplicate-item creator.
- Category and Store sorts show labelled group headers/counts, missing-value groups last; alphabetical/recent sorts remain flat. Headers collapse/expand **even during search**, which Felipe explicitly chose. New search opens matches; temporary query collapses are usable; clearing search restores normal collapse choices.
- Inline search keyboard gap was fixed by measuring inside the native safe area, avoiding duplicate tab-bottom reservation. Do not wrap the tab Screen with another generic keyboard owner.
- Editing an Already on Shopping match during Review needs stays **in Plan**, with its nested Store/Unit/Catalog screens, and returns to the same review instead of switching to Shopping and losing dates/selections. Refresh the review token/reconcile affected data while retaining unrelated choices.
- Shopping amounts accept `.5` and normalize display to `0.5`; preserve fraction support.
- Shopping nav badge counts all unpurchased household rows independent of search/Store filter. Hide zero/unknown, show `99+` with exact accessible count. Shared state refreshes on appropriate lifecycle events; no false real-time or offline-first guarantee.

### Plan and custom ranges

Swipe-left deletion matches Shopping's circular trash/reveal pill and full-swipe threshold `0.65 * max(width, 260)`. Delete one scheduled occurrence, not the recipe. Avoid opening Edit after the swipe and retain normal Edit confirmation/web paths.

Add meal offers Leftovers/Eating out side by side; choosing one adds immediately. Optional leftover-meal/restaurant description is editable afterward and appears in Plan. They have no recipe/ingredient-shopping requirements. Selecting a recipe adds immediately too; selecting a replacement recipe saves that replacement immediately, while other Edit changes retain explicit Save. Guard rapid taps and unconfirmed failures.

Search recipe → Create recipe prefills the missing recipe name once, retains day/slot, and returns/adds the newly saved recipe appropriately. The Create action remains above keyboard suggestions.

Week start/view is personal, not a shared household preference. The horizontal seven-day strip snaps by day, with weekly arrows, Today and precise date selection. Review needs defaults to that window, with From/Through allowing **1–31 inclusive days**. Applying a different range clears range-dependent selections/manual amounts; Cancel preserves them. Backend review tokens/hash binding and idempotent selected additions must remain correct.

### Permissions and themes

Owners can do everything and exclusively administer members, invitations, household settings and calendar-manager assignment. **Members default to all product-content permissions**, including Shopping edit/check/uncheck. New invitees remain Members rather than Owners; owner-to-member demotion initializes full content access too. The earlier shopping-only default and warning were explicitly rejected/superseded.

Owners configure **25 stable product actions** across Shopping, Recipes, Meal planning and Catalog. Each section has an all/none/mixed checkbox, individual controls, far-right checkbox alignment, larger main section titles and explicit Save. No global Allow all/Shopping only presets. All enforcement is transactional on the server, not merely disabled UI. Broader cross-phone revocation/concurrency checks retain their individual pending status.

Appearance order: **Meal Planner** (default apricot/chocolate/navy), **Phone theme**, **Green**. All palettes have light/dark variants following phone appearance. Theme preference is installation-local and survives sign-out/household switching; palette changes preserve mounted routes and drafts. One semantic registry/provider supplies colors; no duplicated screens or feature branches by theme ID. The tiny plus in the sample circle was centered.

Main digital colors: Apricot Illusion `#E2C4A6`, Chocolate Fondant `#56352D`, Dress Blues `#2A3244`; supporting neutrals derive from them. Saved green remains an alternative and is now implemented as a selectable mobile palette. Use `useTheme()` semantic roles and `useThemeMode()`; do not hard-code feature colors except an intentional documented role such as the subtle drop-target overlay.

## 6. Calendar integration: settled scope, repairs and remaining gaps

Apple/iCloud integration is accepted in its agreed first-version scope. Full Calendar access was discussed; Felipe explicitly chose to keep it. The product updates/reconciles/removes its own exported events and can use an existing calendar, so do not silently replace the approved request with write-only access.

- One household manager, preferably the creator while an active Owner, and **one designated syncing phone**. Deterministic active-Owner fallback/transfer exists; Members view shared calendar events through provider sharing, not by running multiple exporters.
- Choose a new Meal Planner calendar in an available native account or an existing writable calendar. Account choices must be deduplicated by source ID, not list each existing calendar as an account. Creating a calendar does not automatically share it.
- Editable defaults: Breakfast 08:00, Lunch 12:00, Dinner 18:00; proposed default event length 60 minutes with 15/30/60/90/120 choices. These are calendar-display settings, not a redesign of shared Plan scheduling.
- Household IANA timezone controls timed event projection. Manage today−7 through today+90, independent of the viewed Plan week/shopping range. Older exported history can remain; moving/deleting meals must reconcile app-owned entries safely. DST repeated times choose the earlier occurrence; nonexistent wall times advance by the gap.
- One-way: calendar edits do not update Plan. Sync on app opening/foreground and **saved calendar-relevant meal/settings changes**, not every Profile navigation, GET/read, tab tap, unrelated mutation or polling interval. Other members' changes catch up when the designated phone next runs the app. There is no closed-app background delivery guarantee.
- No API-to-iCloud CalDAV/app-specific-password integration or shared multi-writer coordination. Those alternatives were discussed and deliberately reduced to the one-phone native first version. Do not ask for an iCloud password.
- Manager/writer credentials, revision checks, persistent run fences, owned-event markers/recovery and acknowledged source-ID ledger prevent blind duplicate cleanup or takeover. Native IDs/account metadata remain local. Uncertain work stays fenced; do not manually reset server rows to bypass recovery.
- Initial setup only: progress popup/spinner and explicit success/error. Routine refresh does not replay that popup. Cancel setup/Retry/Disconnect are recognizable buttons; Disconnect/change can retain red text.
- Fixed repairs: settings-only payload avoids 422 from spreading status metadata; partial setup resumes the same destination; duplicate Enable actions removed; same-phone reconnect does not pretend to be a different phone. Long medium-height calendar/account pickers scroll and expose every option.

Known gaps: there is **no later UI to delete previously kept exports from an old destination after starting a separate binding**; those may require manual provider cleanup. A stale Previous exports history flag after Remove synced meals is a separate known backend follow-up. Do not imply disconnecting the new calendar cleans an old one. Actual overnight widget rollover, every recovery edge case and Android Calendar acceptance remain unreported unless a newer record proves them.

See [calendar plan](../plans/meal-calendar-sync.md), [setup repair](../plans/calendar-setup-recovery.md), [feedback/today plan](../plans/calendar-feedback-and-widget-today.md) and [calendar QA](../qa/meal-calendar-sync.md).

## 7. Widgets, native feasibility and Android

The original request was small/medium/large Home Screen widgets with Shopping and Plan views, quick checkoff and a small “12 items” count. The agreed offline choice is **Pending checkoffs queued durably and retried**, clearly distinct from server confirmation.

An isolated `apps/widget-lab` SDK feasibility study found that the reviewed Expo Widgets tap/storage path did not cover the required authenticated closed-app shared writes/durable outbox. Felipe approved the app-owned native module: **WidgetKit/SwiftUI and AppIntents on iOS; Glance/WorkManager on Android**. Do not replace this with a local-only widget demo because the SDK has a widget package.

- Scoped revocable widget-device authority, server check versions/generation and membership/permission validation; never embed Clerk session tokens directly into public widget payloads.
- Protected snapshot/outbox storage and Keychain/shared groups on iOS; native durable state and worker process handling on Android. Retries reconcile acknowledgment/conflicts and retain explicit Pending semantics.
- Small count, larger Shopping/Plan content and day navigation. iOS Home Screen widgets do not support the requested conventional scroll interaction; **pagination controls were implemented and accepted** instead. Do not claim native scrolling was added.
- Plan defaults to Today. A user's manual day selection lasts that day and resets at midnight. Source fix exists; an actual overnight review has its own pending status.
- **Widgets are available automatically**, not behind a Profile enable switch. OS Home Screen placement remains manual. Profile Widgets stays for Refresh/status/recovery. Do not revive the old opt-in gate or erase pending actions due to old preferences.
- Account deletion/sign-out revoke device authority, clear private data/credentials/outbox, and leave an already placed widget showing “Open Meal Planner to sign in.” The user explicitly rejected removing placed widgets for account deletion. Only OS/app removal controls widget placement.

Evidence: separate iPhone probe taps in all sizes, offline Pending/reconnect, app-swiped-away and lock/unlock behavior passed at their recorded scope. PC Android emulator tests actually ran, including real launcher taps, process restart and durable offline retry; they were not just unit tests and were not Samsung tests. A launcher-only WorkManager initialization defect was found/fixed. Consumer iPhone widget appearance, pagination and family API registration were accepted. Native execution does not guarantee pre-first-unlock or arbitrary scheduled background delivery.

Dad's Samsung S26/Android 17 received corrected APK source **`46ed260`**. The first optimized release crashed because R8 stripped reflected WorkManager/Glance constructors; Android-only consumer keep rules fixed it. The corrected APK installed in place and cold-launched on the physical phone. Felipe later said the app looked good and handled authentication/family setup himself. Do not insist it is still waiting at sign-in merely because an old QA paragraph ends there.

**Still pending:** physical Samsung widget placement/sizes/Shopping/Plan/checkoff/offline/reconnect and Android Calendar acceptance. Android has not received the November 29 recipe release in this conversation. Do not claim platform parity from iPhone or emulator evidence.

Phone setup history: Samsung Spanish Developer options/USB debugging are `Opciones de desarrollador` / `Depuración USB`; Auto Blocker is `Bloqueador automático`. USB installation required temporarily disabling that blocker, accepting debugging, then restoring Auto Blocker and disabling debugging afterward; Felipe confirmed settings restored. Wireless ADB was discussed; Bluetooth is not established as an installation method. No need to uninstall or reset app data for a signed update.

Father uses his own auth and Tailscale account. His tailnet membership is approved with a restricted API-only policy. API browser health passed after choosing the correct shared tailnet instead of his personal one. Do not widen his access to SSH/other machines to deliver an APK. Google Drive installer upload/share/invitation was explicitly approved earlier but **was not carried out**; later cable installation succeeded. Do not send a stale invitation or share without confirming the current request.

Sources: [widget plan](../plans/home-screen-widgets-native-sync.md), [native gate](../qa/native-widget-gate.md), [Android launcher](../qa/android-widget-launcher.md), [consumer integration](../qa/widget-integration.md), [Android installation](../qa/android-family-widget-install.md).

## 8. Website design, demo, Privacy/Support and hosting

Felipe wants a website that looks like an app product being showcased/sold, not a resume or technical case study. The first warm generic landing design was rejected as looking AI-generated. Three alternatives were explored (Kitchen noticeboard, Market ticket, Independent studio); the second direction was preferred and developed into a product-first structure. Separate previews were supplied for mobile comparison. Historical visualization artifacts are design history, not source to deploy over `apps/web`.

Approved current design:

- Apricot/chocolate/navy, with the original green retained as an alternative. The Pantone references were Apricot Illusion 14-1120 TCX, Chocolate Fondant 19-1432 TCX and Dress Blues 19-4024 TCX; the approved digital tokens in source are `#E2C4A6`, `#56352D`, `#2A3244`. Do not claim a sampled screenshot is a physical Pantone color measurement.
- Full-window backgrounds/banners, **centered content around 1200px**, responsive gutters. An earlier all-content-full-width change was corrected to the AnyList-like full-bleed surface/contained-content approach. Do not make every row stretch edge to edge on a large monitor.
- Self-hosted Archivo and IBM Plex Mono, licensed local icons/fonts; no unnecessary CDN/tracking.
- Logo links Home, with no separate Landing nav item. Main nav: Features, Our story, Try the demo. FAQ, Privacy Policy, Support and Delete account in the footer.
- The demo must look like the actual app with matching colors, **not a receipt**. The website's surrounding graphic direction does not justify a receipt UI for the app itself.
- No engineering-details page, invented social proof, pricing, App Store badges or public download claim while the app is privately tested.

Approved copy:

> **Dinner, decided.**
>
> Plan your family’s meals ahead of time and build the shopping list around them. When evening comes, you already know what’s for dinner.

Features:

> **A plan for the week. One less daily decision.**
>
> Save your family’s favorite recipes, plan when to cook them, and build a shared shopping list around what you’re missing. Everything connected before the week gets busy.

Footer:

> **Less time sorting out dinner. More time together.**

Other refinements: family-wide language rather than couples only; remove tiny text below Try the demo and Sample Household caption; replace unclear “a week, a few favorites” messaging; Features includes lunch in the screenshot, “only buy what you're missing” shopping explanation and non-food household supplies; use the actual Add label rather than an artificial demo-link action. Footer columns align with the main grid. Our story focuses on the real after-work indecision problem; the extra right-side card was removed. Copy remains editable HTML, not a final frozen marketing script.

### Site implementation and isolation

`apps/web` is in this same repo, separated from mobile/API data. HTML in `src/site/pages/`, common layout and CSS, small Node builder/server, output `dist/`. Fictional demo state lives under `meal-planner-public-demo:v1` in browser localStorage, with in-memory fallback, guarded schema/parse reset and a reset action that clears only its own state.

The demo covers Catalog, recipes, meal slots, shopping review, partial amounts/fractions, list edits/checkoffs/filtering and reset. Compatible weight/volume units consolidate; incompatible requirements stay explicit. It is a **browser simulation**, not the real API: no actual household auth/invitations, multi-device sync, server transaction proof, native drag/sheet physics or full unit management. It currently has a bounded one-meal-per-day/slot model. Do not describe it as exhaustive server parity just because the intended “full flow” can be rehearsed.

Marketing/demo CSP intentionally prevents backend connections. Never import real API/Clerk code or family fixtures into the demo. The **separate** `/delete-account/` route can use real configured Clerk/API authentication; it does not touch fictional demo storage. Both deletion public configuration values must be deliberately supplied together; otherwise it stays disabled/private-testing. Generated host `_headers` need verification on the chosen static host.

### Privacy and hidden-recipient support

Approved implementation `9b5a7d0` adds `/privacy/` and `/support/`, footer links, readable private-testing disclosures, help topics and a contact form. **Never display the receiving email**, even as mailto/HTML/JS/config/notification-return leakage. Felipe rejected a public email and chose a form forwarding privately.

Formspree Free + custom reCAPTCHA v2 checkbox is the proposed reviewed provider implementation. Form defaults disabled and loads no external spam script until both public values exist:

- `WEB_PUBLIC_SUPPORT_FORM_ID`: opaque form ID, not an email/full URL/account key.
- `WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY`: public site key, not the matching secret.

Recipient and CAPTCHA secret belong only in the provider's private settings. Invalid/partial configuration fails before replacing output. Contact draft is not persisted to browser storage; no app/session payload or automatic message attachment. Submission success means **submitted**, not proven inbox delivery. Preserve input on errors and do not auto-retry email sends.

Historical provider research recorded 50 submissions/month, quota-held messages and dashboard-history limits. Reverify current free limits/terms before setup; do not mistake a 30-day dashboard view for message deletion or upgrade when quota is exhausted. Default mocked form tests do not prove real CAPTCHA, provider privacy or delivery.

44 website tests and build, desktop/narrow layout and fictional form states passed at the recorded source. Real provider account/recipient/CAPTCHA setup, domain restrictions, actual fictional test-message approval/inbox receipt and public publication remain **pending**.

### Hosting is proposed, not done

`docs/plans/website-form-hosting.md` proposes Cloudflare Pages Free, a free `pages.dev` hostname such as `meal-planner-demo.pages.dev` **subject to actual availability**, with initial manual Direct Upload of reviewed `dist`. No domain purchase, Functions, database, analytics or billing. Switching a Direct Upload project to Git integration was documented as requiring a different project; recheck current provider behavior when deciding.

The plan's private-repository argument is now outdated because GitHub visibility is PUBLIC. The actual choice of Direct Upload versus Git integration and final hostname still needs Felipe's review; no site was registered/published by this conversation. Formspree account access was requested but not completed before work returned to phone issues. Do not invent a live site URL/form ID/receiving mailbox. Publication of product/demo pages must not expose the Mac API or quietly enable real account deletion.

## 9. Account deletion and backup/recovery: implemented vs enabled

### Account deletion implementation and accepted isolated testing

Felipe noticed self-account deletion was missing before a first public release and approved in-app **and external web** flows. Current source includes the Profile/onboarding entry points, existing-account web sign-in, deletion review/confirmation, recent-auth re-verification, ownership/content choices, recoverable receipts and provider cleanup retries.

Agreed behavior:

- If the deleting user is the only Owner and other household members remain, let that user explicitly choose the successor. Do not silently promote an arbitrary person.
- Contributions are removed by default. Offer an explicit per-household handoff option; do not silently retain shared user-generated content merely by removing the author's name. Show dependent-recipe effects/review flags.
- Sole-person household data is purged as part of account erasure; this is different from ordinary owner Delete household soft deletion.
- Revoke membership/device authority and clear local household caches/calendar-writer secrets/pending widget actions appropriately. Placed widgets remain but show a data-free sign-in prompt.
- App data erasure and Clerk identity deletion have different failure boundaries. Durable pending status/retry prevents falsely reporting complete when the provider step is unconfirmed. Review choices survive a retry, but changed impacts may require review again.
- Fresh confirmation codes are Clerk recent-auth verification, not an app-invented password. Prepared Development test accounts/codes were disposable fixtures, not normal user login instructions.

Implementation: `1272c03` API, `726360f` mobile, `5dc7b20` web; follow-ups include seed-ledger purge and `6fa3042` widget signed-out state. Real disposable web and Expo iPhone sign-in/review/cancel/delete were accepted. A separate installed **Meal Planner Test** app then proved native small/medium/large widget behavior before and after deletion, preserving placements and showing sign-in instead of family data. Provider/local erasure and zero pending jobs were independently checked at the test scope.

The complete isolated environment was **torn down** at Felipe's request: separate test app/widgets, disposable identities and DB/volume, isolated servers/retry task and owned route/tunnel/build artifacts. Do not assume API8001/Expo8082 or a temporary private 8443 route remains active. The native raw widget-file/Keychain audit was unrun because iOS denied that path. Android deletion cleanup, Calendar-secret edge cases, accessibility and final public rollout retain separate gates.

Most importantly: **none of this enables account deletion on the Mac family database**. Routine phone renewal must not include the source HEAD's deletion UI/routes or migrate the API just because this feature exists and passed isolated testing.

### Why recovery work was built

Deleting an account in a live database does not make old backup copies disappear. Blindly restoring an old backup can resurrect deleted identities/content. The recovery work preserves authenticated deletion/ownership/handoff instructions independently, replays them before a restored DB can be used, and distinguishes local completion from provider cleanup. The intent is public-launch safety, not an extra daily burden for the two-user family trial.

Delivered source/tools:

1. Signed same-snapshot backup manifests and independent deletion checkpoints/journal.
2. Network-isolated, explicitly owned disposable PostgreSQL restore/migration/replay; fail-closed wrong identity/schema/hash/source guards, no family activation by a test.
3. Daily restore-verified encrypted backups using pinned native **age 1.3.2**, HMAC authentication, protected Mac/Windows key copies and ciphertext-only Drive queueing.
4. Retention inventory, signed copy tracking, short-lived expiry previews and guarded explicitly approved local expiry controls. No broad recursive cleanup.
5. Transactional encrypted deletion history: **PREPARED must be acknowledged/read back before erasure**; storage failure gives retry/no deletion. Post-erasure publication and Clerk cleanup have their own durable retry states. Current fenced authority and monotonic history are required for readiness, not merely a plausible old journal.

Source implementation of Firestore authority is present with bounded encrypted records, exact project/epoch/source identity, dedicated least-privilege roles, explicit credentials rather than ambient fallbacks, and no public client SDK. Real provider/IAM/quota/revocation acceptance was **not performed**. Fake-transport and cross-machine cryptographic tests do not establish live cloud durability or zero loss. The provider pilot was proposed, then deferred.

### What actually runs for the family

The November 11 approved backup rollout is live: `com.mealplanner.trial-backup`, daily 03:15 Arizona schedule plus RunAtLoad/recent-success guard, on a retained operations release. It backs up the family's pre-deletion `widget_devices` database, restores/compares it in isolation, encrypts it and queues only ciphertext to a private Drive child. The first real uploaded ciphertext was independently downloaded to Windows, hash/authentication checked, decrypted with protected Windows recovery keys, then fully restored/compared again on the Mac.

Protected keys exist on both computers; an independent offline/password-manager copy is user-managed and unverified. Later queued/uploaded backups are not automatically proven by that first readback. Current schedule last exit 0 was read December 15; latest backup contents/restore were not re-audited for this handoff.

**Not done:** end-to-end finite retention, approval/apply for legacy backups/cloud trash/revisions, current journal-aware writer rollout, production log rotation, real provider pilot, historical publication bootstrap and independent offline key custody. No real backup expiry/delete was performed. No “all copies deleted within 30 days” or zero-loss claim. These public-launch safeguards are deferred, not an instruction to overbuild family hosting now.

Representative historical validation (source boundaries are in linked QA): 46 recovery tests incl. nine PG scenarios; 62 daily/encryption tests incl. ten real PG scenarios; retention 104 targeted Mac tests; deletion-history full disposable API **423 with zero skips**, plus 11 separate real PG recovery scenarios. Windows platform/link skips were explicitly distinguished and some covered on Mac. Those results do not replace latest checkpoint CI or validate subsequent source edits automatically.

Read [deletion plan](../plans/account-deletion.md), [native deletion QA](../qa/account-deletion-native-phone.md), [recovery hardening](../qa/backup-recovery-hardening.md), [live backup rollout](../qa/mac-backup-rollout.md), [retention QA](../qa/backup-retention-controls.md), [deletion history QA](../qa/durable-deletion-history.md), and `services/api/ops/` before touching these areas.

## 10. Family hosting, signing and operational lessons

The family trial deliberately avoids Render wake-up delays. API/PostgreSQL live on the Mac Mini, reachable privately through Tailscale HTTPS. The Mac is intended to stay awake/on for testing. The separate legacy dashboard/home-server deployment remains separate and must not be restarted/migrated/reset casually while operating Meal Planner.

Render + Neon Free were provisioned earlier for isolated staging, and CI/main passed then. The latest recorded Render Auto-Deploy state is **Off**, checked during release work, not On because an earlier conversation considered enabling it. Recheck actual settings before a future main merge. Do not use staging as a family DB or claim it has current schema/source. Free-provider limits are dated research, not current guarantees.

### iPhone renewal procedure

Use [the signing renewal runbook](../qa/ios-signing-renewal.md) and private companion. Operational authority comes from the Mac's private `active-release.json`, not whichever branch is checked out locally. Current accepted source is `8064bdc`; current artifact/receipts are the December 7 renewal. Preserve original signed copies and source hashes.

- Reuse the existing pinned SSH host key and authorized key; local DHCP addresses can change. Resolve the Mac's hostname before repeatedly asking for an IP. Do not turn off strict host checks.
- Check app **and widget** profile expiry, intended-device coverage, certificate authorization, exact IDs, App Group/Keychain entitlements and the available private signing identity. Two phones can share a verified artifact only when both are covered.
- If cached profiles are valid, copy the accepted artifact, replace only embedded profiles, sign widget first then app in the logged-in desktop session, preserve entitlements/default Keychain ordering and embedded framework signatures. No source/JS rebuild is required for a signing-only renewal. Require **identical `main.jsbundle` SHA-256**.
- If fresh profiles are needed, try the preserved Release workspace/scheme with provisioning updates in the existing desktop session. “No Accounts” alone was misleading in earlier attempts: fresh profiles appeared despite a failed automatic build and then supported renewal. Check caches afterward.
- Do not set Xcode-managed profiles to manual signing to work around this: that attempt was rejected. Do not export keys/change Keychain ACLs, invent account tokens or bypass Apple auth.
- On December 6 the Mac had a new IP and a locked screen. Remote UI inspection timed out. After the OS update it was logged in, but the saved Apple-account list was actually empty and no profiles were created. That **verified** blocker required Felipe to sign in to Xcode. Once he did, both fresh profiles appeared and the existing same-certificate copy/sign path succeeded. Do not repeat the early assumption that every No Accounts error requires the user, or assume every UI timeout proves a lock.
- Both December 7 installs succeeded in place; iOS required developer Trust/Verify App on each phone. Felipe confirmed both. His launch then passed; the other phone briefly failed “preflight checks,” then passed after a short follow-up retry. Record installation and launch separately and avoid needless reinstall/uninstall when only verification is pending.
- Confirm family health, privately update per-phone artifact/source/expiry/launch receipts atomically, preserve the previous record and other phone's actual state, and remove only the completed owned LaunchAgent.

A standalone native Release must embed its JS and the real family origin with no temporary port. “No script URL provided” was caused by a Debug/no-bundle path; starting Metro is not the solution for the family's independent native Release. Preserve the working iOS scene lifecycle fix required by newer iOS versions. Free Personal Team builds did not support the unused Sign in with Apple capability, so it was omitted from the private native project; beta auth is email code.

Never regenerate `ios/` blindly or run `prebuild --clean` over the preserved signed workspace. Earlier regeneration moved/renamed the project, confused Xcode and caused duplicate Pods/DerivedData errors. Use the correct `.xcworkspace`/Release scheme, close stale duplicate workspace references if needed, and preserve signing/widget identity before any narrowly scoped native repair. Do not delete global DerivedData or unrelated projects reflexively.

## 11. Validation, CI gates and dependency history

### Latest verified GitHub state (December 15 readback)

PR #18 head `f6e94fe` has Website SUCCESS, Mobile FAILURE and API FAILURE, run `46305428683`:

- Mobile normal **and cold** runs: **97 suites / 1,034 tests passed each**; typecheck/lint passed; `expo install --check` failed because Expo's recommended SDK 58 packages advanced. Doctor was not reached. Do not report the job green because the tests passed, or upgrade all packages without an approved maintenance slice.
- API style and migrations passed; **410 passed / 24 skipped**. The existing zero-skips policy correctly failed. Recovery Docker/native-age cases require explicit prerequisites/opt-in configuration. Do not weaken the policy or present them as executed. Exact cases/configuration need review before a maintenance plan.
- Website CI passed.

Earlier initial PR-head runs had the same class of gates; this handoff re-read the latest job logs. Historical full tests against synthetic recovery infrastructure do not eliminate these CI setup gaps.

### Accepted family release evidence

At `8064bdc`: all 418 tracked mobile file hashes match the isolated snapshot; nine relevant suites **198/198** passed on the Mac; typecheck passed after Expo's normal ignored CSS declarations were generated; native Release build and signature/profile/group/JS checks passed. The November 27 development follow-up had seven suites **170/170**, then **13/13** affected component rerun after the RN helper correction, plus typecheck/lint. Do not combine those into an invented single full-suite total.

December 7 was signing-only: unchanged JS and entitlements, same signing certificate, valid app/widget profiles for both phones, successful in-place installs and launches; no new app/database tests were necessary or claimed. The last dedicated full-loop light/dark phone pass belongs to earlier reviewed release checkpoints, not every later minor follow-up.

### Security/dependency work already done

A critical shell-quote advisory was fixed in the earlier Expo patch-alignment slice and merged after CI. Straightforward high findings were addressed deliberately: remove optional `@expo/ngrok`/its tunnel chain and update compatible `brace-expansion` paths. Felipe agreed to focus meaningful/easily fixable highs rather than chase zero audit entries. SDK 58 later resolved the Expo Go SDK 57 mismatch and React/Router typing/API changes. Do not run from an old worktree and “upgrade again” to fix a path mistake.

Old audit totals and residual `braces`/`node-forge` findings are dated observations; advisory counts change without code changes. New audit/official compatibility research is needed for any fresh upgrade plan. Keep tunnel removal in mind before using `--tunnel`; native private trial access is not an excuse to restore an unreviewed dependency chain.

## 12. Starting development safely

Use the correct current worktree, not the old Documents checkout. Inspect ignored config by **key names/target only**, never print secrets. The private companion has the known local config locations. No local processes are promised alive by this handoff.

- PostgreSQL: existing Docker Compose service `postgres`, `meal_planner_dev`, loopback 5432. Start the existing container/project with its existing private config; do not invent a new password, recreate a volume or casually migrate it to HEAD. `meal_planner_disposable_test` is the destructive-test target only.
- API, from `services/api`: with the correct private env loaded, `uv run uvicorn meal_planner_api.main:app --app-dir src --host <trusted-LAN-IP> --port 8000`. The already-installed `.venv/Scripts/python.exe -m uvicorn ... --env-file <existing ignored API .env>` was also used. Verify `/v1/health`, database identity and Clerk settings before asking the phone to retry.
- Mobile, from `apps/mobile`: `npx expo start --lan --go --clear --port 8081`, with mobile `EXPO_PUBLIC_API_BASE_URL` targeting that local API and Metro advertising the actual LAN IP. Expo Go on a physical iPhone requires its current supported SDK; native Calendar/widgets require an installed native build. Stop only the owned server if asked; do not kill every Node/Python process or clean-install while Expo serves a phone without coordinating the disruption.
- Website, from `apps/web`: `npm run dev` serves loopback **4173** and rebuilds at startup, not automatic source reload. Restart after source edits. `npm test`, `npm run build`; no npm dependency installation is needed just for the static demo. Phone preview requires a deliberately configured LAN server, not that loopback URL.
- Mobile validation: `npm test -- --runInBand`, relevant suites for a focused change; `npx expo customize tsconfig.json` for standard ignored declarations before `npx tsc --noEmit`, `npm run lint`, dependency checks/Doctor as appropriate. A new native Release, not JS export alone, proves standalone packaging.
- API validation: `uv sync --locked`, Ruff and Pytest against a verified disposable DB. Recovery cases have extra opt-in Docker/native-age/pinned-image requirements in their fixtures/operator docs; do not guess environment values or aim them at a shared database.
- Web mock fixtures on 4182/4195 are fictional browser rehearsals, not live auth or email. Old account-deletion API8001/web4181/Expo8082/private8443 acceptance infrastructure was removed.

## 13. Remaining work, recommended order and approval status

No new feature is automatically authorized by this list. Felipe should choose the next slice after the receiving agent's readback.

| Priority/area | Actual remaining work | Boundary |
| --- | --- | --- |
| Immediate family continuity | If requested, renew both expired iPhone profiles from the accepted `8064bdc` artifact; check cached profiles/desktop auth first. | Expired Dec 14. Do not use accumulated development HEAD or alter the DB. |
| Repository closeout | Plan Expo SDK 58 package alignment and explicit recovery CI prerequisites; then run checks on an exact candidate and decide how to merge accumulated work safely. | PR #18 stays draft; do not bypass red gates or deploy deletion through a main merge. |
| Public website | Finish Formspree private recipient/CAPTCHA ownership/configuration and real delivery test; choose free hosting approach and available address; publish only reviewed output. | Provider access, hosting choice, terms/challenges and actual message/publication authorization remain pending. No paid domain. |
| Android acceptance | Father's Samsung widget placement/sizes/taps/Pending/retry/Plan/date behavior; Calendar only if included in intended release. | App is installed; don't redo account setup or broaden tailnet access without need. |
| Focused residual tests | Genuine overnight widget rollover, full long Calendar-picker scroll/state matrix, cross-phone permissions/revocation/concurrency, accessibility/larger text and relevant native draft exits. | General feature acceptance is not a complete per-case/platform matrix; avoid making Felipe redo all accepted work unnecessarily. |
| Calendar follow-ups | Historical kept-export cleanup UI and stale Previous exports flag. | Future/known gap, not fixed by new-destination disconnect. |
| Future product ideas | Weekly essentials/reminders (placement/ownership/reminder mechanism undecided); sectioned directions and section-direction imports; invitation URLs/deep links; later branding if desired. | Unimplemented/unplanned decisions, not blockers to finishing this iteration. |
| Public release | Agree audience/distribution/hosting, current store/privacy/support/deletion URLs and deployment-specific disclosures; revisit deferred deletion/recovery/logging/retention/monitoring requirements. | Private family testing is not public launch; no current legal/store/pricing claim from historical research. |

Explicit non-goals remain full pantry inventory, comprehensive offline-first sync, AI recipe generation, nutrition/macros, barcode scanning, grocery-delivery integrations, social/public recipe networks, public recipe/photo republication without rights, complex conversion and paid subscriptions. Curated/licensed starter recipes are a possible later layer; the household recipe library comes first.

### Do not repeat these mistakes

1. Wrong worktree → old SDK/old app; confirm branch/path before running commands.
2. Whole accumulated HEAD → unintended account-deletion rollout; choose source by deployment boundary.
3. Native sheet content wrapped twice → empty/overlapping sheet; honor native frames/keyboard ownership.
4. Fixed guessed bottom padding → covered footer or keyboard gap; use measured overlap, correct safe-area owner and `collapsable={false}` header/footer Views.
5. Emoji in ordinary constrained text/input → clipped glyph; shared EmojiText/EmojiInput with natural metrics.
6. Recipe/Shopping nested management pushed into another tab → invisible page and broken draft return; explicit owning-stack routes.
7. Late gesture cancel/duplicate floating observer → highlighted cross-section drop cancels; keep accepted terminal-state fix.
8. Reinstate rejected fraction keypad, direction Save button, shopping-only Member defaults, widget opt-in or receipt-style demo.
9. Treat cached “No Accounts” as proof user must sign in, or blindly keep retrying when caches really are empty/account absent; inspect actual state.
10. Treat install as launch, compilation as physical acceptance, first cloud readback as all later backups verified, or a skipped test as a pass.
11. Reopen a removed test tunnel or revoke family authority instead of the disposable one.
12. Launch production hardening/cloud resources merely because the implementation exists; November 13 deferral still applies.

## 14. Required receiving-agent readback

**Before implementing anything, the new agent must summarize what it learned to Felipe.** Do not just say “context loaded.” Use plain language and include:

1. What problem this app solves, the approved weekly flow and what Catalog is not.
2. Which worktree/branch it is on; distinction between main, accumulated source, actual phone source and family API/schema.
3. What is complete/accepted, platform-specific acceptance that remains pending, and work that is intentionally deferred.
4. Most recent activity: exact December 7 signing-only renewal, successful launches, and now-expired December 14 profiles; current handoff is read-only/documentation.
5. Latest real CI gates and historical-test limitations; do not conflate unit tests with native/public readiness.
6. Website's approved appearance/copy, fictional-demo isolation, hidden-recipient support requirement and unconfigured hosting/provider work.
7. No automatic family deletion migration, no backup cleanup, no paid services, and plan/review before medium/large work.
8. The first three recommended next actions with read-only versus approval-required boundaries.
9. Any unavailable private companion, environment credentials/tools, uncertain facts or stale evidence it could not verify.

Then ask Felipe whether that understanding and next-step order match his intent. Do not start a feature, deploy, run destructive tests, renew devices or publish/send anything merely to demonstrate initiative during handoff.

Suggested opening: “I read the handoff and the linked current-state records. Here is my understanding…” followed by a concise status table and meaningful explanation. If the agent/model cannot access this repo/private companion, disclose that before claiming a complete transfer.

## 15. Handoff validation and limitations

This document was assembled from the complete provided conversation, current repo source/agreements, plans, QA, live PR/check summaries and read-only Mac release/backup metadata. Original batches are retained separately without rewriting their wording; every existing durable plan/QA/design index is catalogued. This preserves detailed evidence without repeating all historical test output in this narrative.

It cannot transfer live login sessions, secret values, tool availability, implicit model memory or user authentication. The private companion points to protected local state instead. The receiving agent must revalidate mutable operational facts before acting. No app code, dependency, schema, phone, cloud configuration or family data was changed for this handoff. Documentation link/reference and privacy checks are separate from app tests; no new app test run is claimed.
