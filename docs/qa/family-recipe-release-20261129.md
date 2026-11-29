# Family recipe release — November 29, 2026

## Scope and source

Felipe accepted the latest recipe fixes in local Expo and requested that the
current work be pushed to GitHub and installed on both family iPhones.

The accumulated work is saved in draft PR #18 on
`codex/fix-plan-recipe-catalog-navigation`. It is not merged to main.

The family phone source is isolated on `codex/family-recipe-release-20261129`,
commit `8064bdcf275329e0fe3ad2c963c790de4fa88390`. It starts at the accepted
pre-deletion source `4fbcae2` and applies only the mobile patches from `470d9e5`
and `d80b2bc`. This includes the earlier accepted Catalog/recipe/Plan fixes since
the prior phone source `b25c410`, the Plan-owned choice navigation, working emoji
cover sheet, and reliable ingredient dragging between sections with the subtle
white highlight. The rejected directions keyboard Save action is removed.

No account-deletion feature, recovery rollout, API change, database migration or
dependency upgrade is included in this family update. The iOS widget source is
identical to the prior accepted native workspace; the embedded widget is renewed
alongside the app with its existing identity and storage groups.

## Validation

- All 418 tracked mobile files match the isolated release's Git blob hashes.
  Archive text line endings were normalized only when the normalized bytes
  matched those hashes; binary assets were preserved.
- Nine targeted suites passed: **198 tests**, zero failures/skips. Coverage
  includes recipe and Plan routes, ingredient dragging/transfer/sections,
  themes, Catalog choices and keyboard-aware sheet behavior.
- Typecheck passed after Expo's standard generated declarations were refreshed.
  Initial typecheck lacked the ignored CSS declarations; no tracked source
  changed during generation.
- The standalone native Release build succeeded. The first provisioning attempt
  reported No Accounts but generated fresh cached profiles. A manual-signing
  attempt rejected the Xcode-managed profiles; restoring the exact original
  automatic-signing settings and building with the fresh cache succeeded.
  No local Apple authentication, account changes or Keychain changes were needed.
- App and widget signatures, both phone profiles, preserved Keychain ordering,
  App Group configuration, scene lifecycle, matching versions and embedded JS
  passed verification. The JS contains the family API and new recipe markers,
  and excludes the temporary test endpoint and account-deletion functionality.
- Family API health passed after installation. Its image, schema, data and
  scheduled services were not changed. Prior source/native configuration,
  signed app and delivery receipts remain preserved privately on the Mac.
- No new full PostgreSQL suite or dedicated light/dark physical pass was run
  for this focused mobile update. Earlier release evidence remains historical.
  Post-install native interaction review remains separate from local Expo
  acceptance and signature/installation checks.

## Phone delivery

Both family iPhones received the verified app and embedded widget in place on
November 29. No uninstall or app-data reset occurred.

Initial launch was denied by iOS's developer verification gate on both phones,
after Mac signature/profile verification passed. After Felipe completed on-device
Trust/Verify App, the exact family app launched successfully on both phones via
devicectl (exit 0 for each). The private release record now includes both launch
receipts. Family API health passed again. This confirms installation and launch;
a fresh full interaction review on the installed build remains separate.

The earliest renewed profile expires **December 6, 2026 at 12:44 p.m. Arizona
time**. Exact private device IDs, certificate details, artifact locations and
installation receipts are retained in the Mac operational record.

## Repository checkpoint CI

Draft PR #18's initial checkpoint (`d80b2bc`) produced:

- Website checks: passed.
- Mobile: **97 suites / 1,034 tests passed twice**, including the cold run;
  typecheck and lint passed. Expo dependency alignment then failed because its
  recommended SDK 58 package versions have advanced. Expo Doctor was unrun.
- API: style and migrations passed; **410 tests passed, 24 opt-in recovery/native
  age tests skipped**. The zero-skips gate failed as designed. Recovery test
  prerequisites still need explicit CI configuration.

These are recorded merge gates. No dependency check or skip policy was weakened,
and no main merge or staging/family API deployment was performed. The checkpoint
CI is broader than the isolated phone release and must not be described as green.
