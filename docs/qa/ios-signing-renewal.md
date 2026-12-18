# Renewing the private iPhone family app and widget

Last verified: November 10, 2026.

Felipe authorizes agents to handle routine renewal remotely when requested,
using the existing Mac connection, signing identity and available authorized
phone. Do not ask him to access the Mac merely because an automatic Xcode build
reports No Accounts. First check whether valid cached profiles permit signing.
Apple authentication, phone unlocking and actual availability may still require
his participation; never promise unattended renewal under every condition.

## Locate the current family artifact

1. Use the existing private SSH configuration and strict known-host verification.
   The Mac address can change; verify its existing host key before reconnecting.
   Never disable host-key checks. Keep addresses, keys and phone identifiers in
   private operational records, not tracked documentation.
2. Read `~/.config/meal-planner-trial/active-release.json` on the Mac. Locate
   `verified_phone_artifact`, `native_verification` and
   `phone_application_commit`. Use these current records rather than an old
   original workspace, stale DerivedData, a test app or the latest unshipped
   repository branch.
3. Check family HTTPS health and `xcrun devicectl list devices`. Install only to
   phones authorized and available for this request. An absent phone remains
   pending. Renewal does not authorize API/database updates or new app features.
4. Preserve the previous verified artifact. Create a fresh private receipt/build
   directory for this attempt; do not overwrite historical verification results.

## Prefer cached valid profiles for an unchanged release

An automatic Release build on November 10 reported No Accounts / missing
Xcode-Username. Nevertheless, cached family profiles for both the app and widget
were valid, covered both phones and matched an available signing key. Signing a
copy of the already accepted artifact succeeded without Apple reauthentication.
The automatic build error alone is not evidence that Felipe must visit the Mac.

Inspect profiles under both:

- `~/Library/Developer/Xcode/UserData/Provisioning Profiles/`
- `~/Library/MobileDevice/Provisioning Profiles/`

Decode with `security cms -D -i <profile>`. For each target, require:

- Future ExpirationDate and coverage of the intended phone in ProvisionedDevices.
- Exact application-identifier and matching team from the existing signed target.
  The app is `com.efelio.mealplanner`; its widget is that ID plus `.widgets`.
- Existing App Group and Keychain entitlements permitted by the profile,
  including wildcard-aware Keychain matching. Preserve the main app's default
  Keychain group ordering and the widget's shared group exactly.
- At least one DeveloperCertificates entry whose SHA-1 appears in
  `security find-identity -v -p codesigning` as an available valid identity.
  Do not infer the team from the certificate common-name suffix.

If those checks pass:

1. Copy the verified app with `ditto` into the new receipt directory.
2. Extract each target's existing entitlements with
   `codesign -d --entitlements :- <target>` into private plist files.
3. Replace only that copy's embedded.mobileprovision with its matching profile.
4. Sign the widget extension first, then the enclosing app, using the permitted
   certificate fingerprint and preserved entitlements:
   `codesign --force --sign <fingerprint> --entitlements <plist> --generate-entitlement-der --timestamp=none <target>`.
   Preserve embedded framework code/signatures; do not use deep signing to
   silently rewrite arbitrary nested code.
5. Run signing in the logged-in Mac desktop session when SSH cannot access the
   key. The proven approach is a uniquely named, one-shot LaunchAgent bootstrapped
   into `gui/<uid>`, with LimitLoadToSessionType Aqua, RunAtLoad true, KeepAlive
   false, explicit tool paths and private stdout/stderr logs. This reuses the
   existing session; never change Keychain ACLs, export keys or collect passwords.
6. Wait for actual completion and inspect exit status/logs. Remove only the owned
   completed job with `launchctl bootout gui/<uid>/<owned-label>`.

The private November 10 signing helper, logs and receipts are beside the current
artifact in its `renew-20261110` directory. They preserve the exact implementation
that worked. Review and adapt a copy for a new attempt: they contain fixed dates,
source assertions and exclusive-create guards and are not a blind rerun command.

## Verify before installing

- `codesign --verify --deep --strict <app>` plus individual target verification.
- Certificate authorized by each embedded profile; intended phone covered;
  entitlements, profile expiry, app/widget IDs and matching versions correct.
- Embedded main.jsbundle present, with the real family HTTPS API and no temporary
  test port/origin. For signing-only renewal, compare its SHA-256 with the prior
  accepted artifact and require equality. No source or JavaScript rebuild is
  needed for this route.
- Preserve required scene lifecycle and App Group/Keychain configuration.
- Use the existing family verification helper after reviewing it, adapting its
  artifact and output paths to the new receipt directory. Do not overwrite prior
  verification files or interpret historical verification as a new pass.

Install in place with `xcrun devicectl device install app --device <phone> <app>`;
never uninstall the family app to renew it. Launch the exact family bundle with
`xcrun devicectl device process launch --device <phone> --terminate-existing
com.efelio.mealplanner`. Record installation and launch separately; a lock failure
is not launch success. Ask for unlocking only if it is actually needed.

After confirmed installation, privately back up and update active-release.json
with the renewed artifact, verification receipt, same source commit, installed
phone, launch result and minimum app/widget profile expiry. Preserve the other
phone's actual version/install status; profile coverage alone is not installation.
Recheck family API health. Keep the artifact available for the second phone and
retain the prior recovery copy. State expiry in Arizona local time.

## When fresh profiles are actually needed

If no usable unexpired profile/key exists, try the preserved Release workspace
and accepted Release scheme in the existing desktop session with provisioning
updates allowed. Do not regenerate native projects or switch to Debug; Debug
requires Metro and can produce No script URL rather than a standalone app.

If that cannot obtain valid profiles, or Apple requests credentials/verification,
explain the concrete blocker and ask Felipe to reauthenticate locally in Xcode
Settings > Accounts. Do not remove/recreate accounts, weaken signing, use a paid
service or ask him to send credentials. Cached profiles cannot extend their own
expiry, and a locked/unavailable signing key must not be bypassed.

## November 10 result

The unchanged accepted family app and widget were re-signed from cached valid
profiles, verified, installed in place and launched on Felipe's phone. The
embedded JavaScript matched the prior artifact, and family HTTPS health passed.
The earliest profile expires November 17, 2026 at 8:14 a.m. Arizona time.
Profiles cover both phones; Loryn's installation remains pending until available.
No family API/database change or new application release was included.
