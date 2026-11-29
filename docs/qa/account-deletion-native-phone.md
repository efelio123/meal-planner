# Isolated native phone account-deletion / widget acceptance

**Current status: accepted; temporary native test environment fully cleaned up
on November 5 at Felipe's request. The test app/build paths/accounts below are
historical evidence, not active resources.**

November 5, 2026. Felipe requests a native test without affecting family data and
confirms the Mac and his iPhone are available. The Mac is reconnected using its
current LAN address and verified SSH host key. The separate native test app is
now installed/launched; physical widget/deletion acceptance remains pending.

## Scope and boundary

- Use an isolated Mac source/build directory from committed mobile source
  6fa3042. No reset/prebuild runs in a working family checkout.
- Temporary build identity: Meal Planner Test,
  com.efelio.mealplanner.deletiontest, extension suffix .widgets and scheme
  mealplanner-deletiontest. The existing plugin derives separate App Group and
  widget Keychain groups; preserve a separate default app Keychain group too.
  Verify generated and signed entitlements instead of assuming isolation.
- Build Release with embedded JavaScript and a clearly distinguishable test app/
  widget label. Install alongside the family app, never over its bundle ID.
- Use only the isolated Windows API8001 and PostgreSQL55438 database
  meal_planner_account_deletion_trial. Native widgets require HTTPS. Inspect
  existing private Mac routing, then prepare a temporary private HTTPS8443 to an
  owned loopback reverse SSH forward for API8001. Preserve/compare family443;
  never enable Funnel or public exposure. Verify health plus exact DB identity
  behind the test route before packaging. Remove only owned routing on cleanup.
- Create a new disposable Clerk Development identity and fixture household(s),
  adding only that exact subject to the existing test fence. The prior web/phone
  test owners are deleted; never reuse a family login for this test.
- No Mac family DB/API migration, data copy, app replacement or family Calendar
  setup is part of this test. No paid signing/hosting changes. If free signing
  cannot provision separate identities, stop and report the actual limitation.

## Build and review

1. Compile/run the updated Swift store tests in a disposable simulator. Preserve
   original Mac projects and simulators. Check the native app and extension build.
2. Verify test app ID, extension ID, scheme, groups, default Clerk/SecureStore
   Keychain isolation, signatures, current profiles/phone coverage, embedded JS
   and exact API destination. The production API origin must not be compiled in.
3. Install/launch on Felipe's explicitly available unlocked iPhone. Verify the
   family app remains installed under its original identity.
4. User signs in with the new test identity and adds its small/medium/large test
   widgets. Confirm synthetic list data loads and a test checkoff works. Family
   widget data must remain unchanged.
5. User completes test-account deletion. Verify test widgets remain placed but
   show Sign in / Open Meal Planner with no household names, meals, counts,
   cached items or pending checkoffs. Tap opens the test app sign-in flow.
6. Independently verify provider/local deletion, revoked server device access,
   and native cleared snapshot/outbox/session scope. Late responses/taps must
   not restore the old household. An app restart must retain the signed-out view.
7. Record actual results, including which widget sizes and interactions were
   reviewed. Source compilation or Expo Go acceptance is not physical widget UI
   acceptance. Calendar-secret and Android physical deletion checks keep their
   separate status if not exercised.

## Current preparation

The tracked mobile archive from 6fa3042 was SHA256-compared after transfer and
extracted into `/Users/felipe/meal-planner-releases/account-deletion-native-5jrkgary`.
It includes no environment files, node_modules, generated native projects or
private identities. Test-only display-name/ID/scheme overrides and public client
configuration are applied only in that isolated copy. Existing default app and
widget Keychain/App Group isolation checks pass; the Run scheme uses Release.

A fresh disposable native-test identity and Native widget trial household are
created only in the fenced Windows test database, with two Shopping items and a
synthetic recipe/planned dinner. Exact identities remain in private run receipts.
The stable deletion key is unchanged; the new exact subject is added to the fence.

Automatic review initially rejects creating the temporary access route. Felipe
then explicitly approves HTTPS8443 to loopback8012 to Windows API8001 with the
existing tailnet policy, no Funnel, no family443 change and cleanup after testing.
That exact connection is now active. Before/after Serve configuration comparison
confirms family443 and Funnel settings unchanged. Both health checks pass; test
HTTPS OpenAPI exactly matches isolated API8001. Felipe confirms test HTTPS health
from Safari on his iPhone with Tailscale connected.

Locked npm installation, native generation and CocoaPods installation complete.
All **15 Swift storage tests pass, zero failures**, on a disposable iOS27 simulator;
the real extension renderer is compiled there. Full unsigned physical-device
Release compilation also succeeds. The first signing attempt reveals that the
certificate CN suffix differs from the Personal Team identifier; the test targets
are corrected using existing family profile TeamIdentifier, without changing a
family project. Correct-team signing creates the separate test profiles but
fails at codesign with errSecInternalComponent over SSH. A one-shot desktop-session
signing job is prepared, without changing Keychain ACLs or accepting credentials.
The desktop-session signer succeeds; its completed one-shot job is removed.
Both app and extension pass deep/strict signature verification, current profile
and actual target-phone coverage, exact test bundle IDs, test-only App Group and
separate default/shared Keychain group checks. The app has a separate URL scheme
and test label. Embedded Release JavaScript is present; its only compiled
family-host origin is the approved test8443 address, with no family443 target.

Devicectl installs and launches only the verified test app on Felipe's connected
iPhone. Read-only before/after inventory confirms the original family app remains
installed and the new test identity is separate. No uninstall or replacement is
used. Felipe is asked to sign in with the prepared native test identity. Physical
small/medium/large widget placement, real data load, account deletion, persistent
signed-out widget UI and deep-link behavior remain pending. Private signing,
installation, launch and configuration receipts are retained in the isolated root.


## Accepted native iPhone review and cleanup - November 5

Felipe confirms sign-in reaches Native widget trial. Small/medium/large test
widgets load the two synthetic Shopping items/count and planned dinner; a widget
checkoff updates the test app. Read-only backend baseline confirms one registered
native binding, Trial soap checked, Trial apples unchecked and one planned meal.

Felipe then completes test-account deletion and explicitly confirms all requested
checks pass: all three widgets remain placed; signed-out prompts replace the old
household/items/counts/meals; tapping opens the separate test app sign-in flow;
closing/reopening preserves sign-out. This is accepted physical iPhone widget
behavior on the installed native Release from source6fa3042 with test-identity
label/group overrides. It is not Android physical, light/dark or accessibility
acceptance.

Independent server/provider verification confirms the native actor, sole test
household, memberships and widget device rows are absent. The deletion job is
completed in one attempt with no error and raw provider identifier cleared.
Structured Clerk resource-not-found verifies provider deletion. No pending
acceptance-environment deletion job remains.

A supported read-only Devicectl copy of only the test widget App Group is
attempted for an extra raw-file audit. iOS refuses its top-level store path as
outside the allowed Library/Documents/tmp directories. No attempt is made to
bypass that restriction or move production storage for inspection. Raw SQLite
row/Keychain inspection on this phone is therefore unrun. The actual signed-out
UI/persistence is accepted above; reset/outbox/late-response behavior is covered
by the 15 passing real Swift storage tests, not claimed as a physical raw-file
inspection or physical offline-pending test. Calendar-secret cleanup is separate.

After completion, only the owned temporary HTTPS8443 handler is removed. Exact
Serve JSON comparison matches the pre-test snapshot, and family443 health
returns ok. Only the verified loopback8012-to-Windows8001 SSH process is stopped.
The completed one-shot signing job was already removed. Both family and test
apps remain installed; no app/widget is uninstalled as part of account cleanup.
The test app/widgets remain signed out with their test API connection retired.
No family database migration, data write or family app replacement occurred.


## Explicit teardown after acceptance - November 5

Felipe requests cleanup once testing is complete. The separate test app is
uninstalled by its exact test bundle ID; its Home Screen widgets are removed as
part of that deliberate app uninstall. Family app presence and original private
Serve routing/health are verified afterward. This teardown is separate from the
accepted account-deletion behavior, which retained all three placed widgets.

Only the two matching local test provisioning profiles, the owned current-run
simulator artifacts and the verified isolated Mac build/source directory are
removed. Shared signing identities/Keychain ACLs, family profiles, source projects
and development tooling are preserved. Apple-side identifier registrations are
not revoked; no shared signing credential is removed.

All four prepared Development identities are confirmed absent. Three disappeared
through the accepted product deletion flows; the remaining successor fixture is
removed during explicit test-environment teardown only after exact stored subject,
verified test email and run metadata checks. It is not a family/operator account
cleanup procedure. Zero deletion jobs are pending before shutdown.

The owned Windows API8001, Expo8082, web4181 and child processes are stopped, and
the named five-minute retry task is stopped/unregistered. The exact label/port-
verified PostgreSQL container and its exclusively owned anonymous data volume
are removed. Ordinary API8000 and Expo8081 retain the exact same listener PIDs.
Private test environment copies/keys/logs/identities, native source archive,
obsolete review images/QR and generated Android test-host build outputs are
removed. Generated website output is rebuilt with account integration disabled,
so it no longer targets the retired test API. Source commits and QA evidence in
this repository are retained. Future testing must create a new scoped environment.
