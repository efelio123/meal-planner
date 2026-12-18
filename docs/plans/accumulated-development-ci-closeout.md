# Close the accumulated development CI gates

Draft for review. Scope this work to the accumulated development release.
Family Shopping builds use their accepted dependency baseline.

## Goal

Get PR #19 and the accumulated candidate from PR #18 fully green before
merging to main. Keep the dependency alignment, Expo Doctor, and zero-skips
checks in place. Use separate commits for mobile dependencies and CI fixtures.

## Expo SDK 58 alignment

PR #19 passed 1,037 tests on both normal and cold runs and failed Expo's
dependency alignment. Use the official SDK 58 guidance and re-run the
installed Expo checker to confirm the targets below before updating the
manifest and lockfile. Review Expo Router, Expo UI, React Native, screens,
safe area, and Worklets release notes for native changes.

| Packages | Expected ranges reported by CI |
| --- | --- |
| Expo, UI, Router | `expo ~58.1.4`, `@expo/ui ~58.2.0`, `expo-router ~58.1.1` |
| React Native platform | `react-native 0.88.2`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.31.0`, `react-native-worklets 0.13.3` |
| Expo modules | `expo-calendar ~58.0.8`, `expo-constants ~58.0.16`, `expo-font ~58.0.12`, `expo-glass-effect ~58.0.6`, `expo-haptics ~58.0.8`, `expo-image ~58.0.19`, `expo-linking ~58.0.17`, `expo-secure-store ~58.0.4`, `expo-splash-screen ~58.0.15`, `expo-status-bar ~58.0.6`, `expo-symbols ~58.0.5`, `expo-web-browser ~58.1.0` |
| Test preset | `jest-expo ~58.0.17` |

Once the intended changes are complete, run normal and cold mobile suites,
typecheck, lint, Expo alignment, Doctor, and iOS and Android JS exports.
Review native build and interaction checks separately before release.

## Recovery checks in API CI

The API job ran 410 tests and skipped 24. Inventory the exact skip conditions
from JUnit. Add an isolated Linux runner setup on the existing CI workflow
using pinned PostgreSQL and a runner built from the locked API dependencies.
Use the repository's checksum-verified native age installer. Supply configured
age paths and hashes and enable the existing Docker fixture opt-in. Use
network-none disposable recovery containers and synthetic identities and
keys. Keep the primary API suite on its named disposable database, with a
single zero-skips report. Keep provider credentials, family data, and paid
services out of CI.

Validate from a clean Linux runner. Record runner time, all test results,
migration heads, and the exact development candidate. Confirm every check
passes on GitHub, review the PR base and diff, and recheck Render
auto-deploy before merging main. Provider deployment is a separate action.

## Decision for review

Approve the SDK 58 dependency changes and isolated CI setup described here.
If the Expo checker has moved again, review any material changes to the
targets before expanding the slice.
