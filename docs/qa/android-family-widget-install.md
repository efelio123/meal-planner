# Samsung app and widget installation - November 4, 2026

Branch: `codex/android-widget-release-compatibility`, based on the accepted
`codex/release-polish-auth-shopping` work. Felipe requests the current app and
widget on his father's Samsung. No cloud resource, API/schema change, iPhone
rebuild or family-data reset is needed.

## Device and network

Physical Samsung Galaxy S26 SM-S942U1; Android 17/API 37, One UI property 90000.
Felipe enables USB debugging/authorizes the Windows PC. Samsung Auto Blocker
initially blocks debugging; Felipe is instructed to disable it himself only
with the device owner's agreement and restore it/disable debugging afterward.
No security setting is changed remotely.

The device initially shows only itself in Tailscale. Felipe corrects the active
network and confirms the private API health URL returns ok in its browser. Mac
health is also ok. No ACL, tailnet membership, sharing or access expansion is
performed by this task. Tailscale remains necessary outside the local network.

## Initial build and discovered release defect

An isolated C:/temp build snapshots source 5c5e754 (accepted JavaScript b25c410),
installs the exact lockfile and generates Android only. Uses JDK 21, Gradle 9.4.1,
SDK 37/target 36/minimum 24, arm64 and the previously verified private Ninja tool.
No working-checkout dependencies, iOS project or signing key are regenerated.
The original private trial key is recovered from the Windows app's redirected
LocalCache and reused; secrets are not copied into Git or printed.

Initial assembleRelease succeeds and the signed APK installs on the Samsung.
The widget receiver registers, but cold launch crashes before JavaScript:
WorkManager startup cannot reflectively construct WorkDatabase_Impl. R8 usage
output confirms its public no-argument constructor was removed. The same output
shows the three app-owned Glance action constructors removed. Earlier debug
instrumentation/emulator results did not validate this optimized consumer APK.
Do not distribute the first 5c5e754 widget APK as working.

## Focused repair and ready installer

Commit `46ed2608b76e4448c4a86b4c2d100e49cad5f795` adds consumer keep rules to the
local widget module: preserve the WorkManager database constructor and app-owned
Glance ActionCallback constructors. Keep normal shrinking/optimization; no global
keep, dependency upgrade or Android behavior redesign. iOS source is unchanged.
Official Android optimization guidance was checked before implementation:
https://developer.android.com/topic/performance/app-optimization/library-optimization

Final optimized assembleRelease succeeds (1m38s; 643 tasks, 32 executed). Verify:
original signing certificate, package com.efelio.mealplanner, non-debuggable and
non-test-only manifest, no cleartext opt-in, arm64 libraries, embedded Hermes JS,
family HTTPS 443 origin/public Clerk configuration, current search/default-widget
markers, widget receiver and both consumer rules. All four constructors are no
longer listed as removed in R8's final usage output.

Corrected APK: 39,036,093 bytes. SHA-256:
`4b8624e40b6df203df5abd80e620c200184f94fca012493a83d3e427d9e8137c`.
Signing certificate SHA-256 (unchanged):
`cb8c8aec3c242cbc158f45f15fb99b55327b7cb4acd6b72d8d921a8d0ec2cd68`.
Retained under the existing private Android artifacts directory as
`Meal-Planner-Android-Widgets-46ed260.apk`, with matching verification metadata.
Build/verification logs remain outside Git in the isolated build directory.

## Deferred physical completion

Felipe unplugs the phone and directs installation to resume later, possibly by
Wi-Fi/Bluetooth. No corrected-build installation is attempted after that request.
The first, crashing APK remains on the device and must be replaced with the
corrected signed update; no uninstall/reset is needed. A signed build plus static
checks is not a physical launch or widget acceptance result.

Next: privately transfer/install the corrected APK (app and widget are bundled),
verify cold launch, let the device owner sign in with his own identity and join
Felipe's household, then Profile > Widgets > Add a widget or the Samsung Home
screen widget picker. Verify responsive sizes, Shopping/Plan, checkoff/Pending,
private API access and refresh. Do not broaden the API-only tailnet policy just
to enable file transfer, use someone else's login, or send an unsolicited invite.
Restore Auto Blocker and disable USB debugging when finished. Android calendar,
larger text, overnight date behavior and cross-phone/offline cases remain unrun.

No new JavaScript/database/native instrumentation suite is run for these narrow
release keep rules. Earlier suites remain historical. No push/merge performed.


## Corrected cable installation - November 4

Felipe returns with the phone, initially considers wireless delivery, then
explicitly requests cable installation. Drive discovery reads only; no upload,
replacement, sharing change or invitation is sent. After Felipe restores USB
debugging/authorization, the exact checksum-verified 46ed260 APK installs in place
on the same S26 with adb install -r. No uninstall or app-data reset.

Corrected app launch succeeds (warm start 282ms); its process remains alive and
an app-scoped UI read confirms Welcome back, email entry and Send code. This
verifies the WorkManager startup crash is resolved on this physical device.
The father handles his own authentication/household join. Widget placement and
actual taps are still awaiting that step; do not infer widget acceptance from
successful app launch. Final safety reminder: disable USB debugging and restore
Samsung Auto Blocker after finishing the cable setup.


Felipe confirms the corrected app is installed and calls this a good stopping
point. He will walk through authentication and adding his father to the family;
widget placement, interactions and broader Android acceptance resume later.
Do not reopen sign-in, create invitations or continue device operations until
he requests the next step.
