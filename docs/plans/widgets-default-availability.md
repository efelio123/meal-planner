# Widgets available by default

Status: proposed November 3, 2026; awaiting Felipe review before implementation.
Branch: codex/widgets-default-availability, based on the committed calendar/picker
repairs at cab8b1e. Preserve that accepted work; no merge/main exception implied.

## Goal

Widgets work automatically for a signed-in user with a selected household on a
supported installed build. Visiting Profile and enabling them must not be required.
Keep Profile > Widgets for Refresh/status and necessary connection recovery.
Users still choose whether to place/remove widgets using the OS Home Screen picker.

## Confirmed current behavior

WidgetController loads a per-user widgets-enabled preference and otherwise starts
disabled, even disabling an existing native binding. WidgetSettingsScreen offers
Enable widgets and Turn off widgets. WidgetSyncProvider's controller depends on
the getToken function identity, which can change on auth renders and repeatedly
restart coordination. Native session/household fences, credential isolation,
authority expiry/revocation, pending checkoffs and manual recovery already exist.

## Proposed changes

- Remove the app-level opt-in gate and Enable/Turn off controls. Automatically
  prepare/register/refresh using the selected authorized household once auth,
  household and native support are ready; no setup popup or Profile visit.
- Retire the old enabled preference. Ignore old false/missing values rather than
  disabling an existing connection. No need to delete unrelated storage keys or
  clear native caches/outbox as an upgrade operation. Existing true/false/unset
  installs converge on the same automatic behavior.
- Keep one controller per genuine API/session/user/household scope; update the
  committed token getter without recreating it, and reject stale async results.
  Coordinate startup signals to avoid duplicate initial registration/refresh.
  Preserve settings/theme/week-start publication and existing relevant refresh
  signals. Do not create a fresh native generation on routine startup/refresh.
- Keep Profile > Widgets as the existing tab-stack Screen frame: Refresh widgets,
  last update, pending count, offline/error/recovery state, and Home Screen adding
  instructions. Android retains its explicit Add a widget action. Do not place
  widgets automatically, open the gallery automatically or prompt on every launch.
- Retain explicit reconnect when native authority is revoked/expired and recovery
  actually replaces the protected binding. Existing confirmation must explain any
  pending checkoffs that would be abandoned; ordinary auto-availability must never
  force-reset a connection or silently discard pending work. Refresh/status actions
  remain clearly button-shaped, following Felipe's existing preference.
- Keep signed-out/no-household/unavailable-build behavior explicit. No household
  data is shown without its valid scope, unknown data is never displayed as zero,
  and supported-account loading/offline states must not clear pending work.
  Signing out, confirmed access loss or switching session/household continues to
  fence/revoke old access. Widgets remain available to both owners and members
  according to their existing view/checkoff permissions.

## Scope and implementation ownership

Widget controller/provider/settings screen, their tests, and widget/roadmap docs.
No new package, native entitlement, widget layout/date/paging redesign, API or
schema migration. The original widget plan's app-level opt-in decision is replaced
by this explicitly requested default; Home Screen placement remains OS controlled.
After approval the chat agent may implement directly, as requested for this work.
Use focused commits on this branch; preserve prior fixes and all family data.

## Validation

Complete intended code/tests, then run a coordinated focused pass:
- Fresh signed-in user auto-registers without visiting Profile, including old
  true/false/missing preference installs; routine restart preserves valid native
  generation and queued checkoffs, without duplicate startup work.
- Token renewal/ordinary navigation keeps controller identity and uses the newest
  committed token. Real session/user/household changes stop stale work and fence
  old native content. No token/registration on missing auth/household/native support.
- Offline startup, unavailable module/Expo Go, failed registration, retry, expired/
  revoked binding and explicit reconnect with/without pending work retain distinct
  states. No automatic force reset or data loss.
- Profile page has no Enable/Turn off controls; Refresh, recovery confirmation,
  Android Add and iOS instructions work. Last controls remain above native tabs.
- Widget/controller/provider/screen and relevant session/permissions/router tests,
  TypeScript/source lint. Native widget storage code is unchanged, so prior native
  results are historical; rebuild/signature/profile/embedded family-origin checks
  still apply to a later phone update.

Physical acceptance: install in place on Felipe's available phone, confirm widgets
populate without Profile setup and refresh safely there; add/remove via OS picker,
check existing pending work and re-open. Loryn's update requires her availability/
request. A test account or isolated native fixture should cover first-use behavior
without resetting either family's real widget state. No live DB/calendar actions
as a shortcut to simulate first use. No push/merge implied.

## Review

No unresolved product question: automatic availability, no app-level off switch,
Profile refresh/status retained, manual OS placement. Await Felipe's explicit
approval of this plan before implementation under the repository agreement.
