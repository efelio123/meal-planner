# V1 product closeout checkpoint

November 13, 2026. This is a source/record review, not a new device test,
deployment approval or claim of public-launch readiness.

## Scope decision

The Mac is for private family testing. Felipe defers the Firestore pilot and
further production recovery/retention rollout. Existing daily encrypted backups
and the tested off-Mac recovery remain in place. Keep source and evidence; no
new infrastructure, credentials, family migration or old-backup deletion.

Public release still needs appropriate hosting, privacy/deletion behavior and
operational safeguards. Choose those against the actual public deployment rather
than treating every proposed production component as a family-testing requirement.

## Product status

| Area | Current evidence and next action |
| --- | --- |
| App name | Decided for this iteration: Felipe keeps Meal Planner on November 13 after reviewing alternatives. No immediate naming work or rename; future rebranding is optional. This does not establish trademark clearance or reserve a store title. |
| Core family flow | Meal planning, Recipes, Catalog and Shopping are implemented and repeatedly accepted by Felipe. Preserve accepted behavior; no new convenience-feature batch is proposed. |
| Last recipe/keyboard fixes | Felipe confirms the November 4 follow-ups, including both custom-unit actions visible and the remaining batch passing. Historical original notes stay in the family review checklist. |
| iPhone calendar/widgets | Apple integration and widget behavior accepted at their recorded scopes. Overnight widget date rollover and other individually unreported checks remain distinct. |
| Android | Corrected signed app installed on Dad's Samsung; Felipe subsequently reports it looks good so far. The earlier deferred sign-in record must not be treated as proof that the app remains at sign-in. Widget placement/checkoffs/offline behavior and Android Calendar have no reported physical acceptance. Resume only when Felipe requests it with the phone available. |
| Account deletion | Implemented and tested with isolated disposable accounts, including native iPhone widget sign-out presentation. Not enabled on the family Mac; do not mix the deletion-history branch into a routine family phone renewal. |
| Website | Home, Features, Demo, Story, FAQ and account-deletion page source exist in apps/web. The demo stays fictional and separate from app data. No Privacy or Support page source is present in the inspected site tree. This is a source finding, not a live-site audit. |
| Backups | Automated encrypted family backups and one downloaded-cloud-copy recovery are verified. Additional production-hardening proposals are deferred, not newly failed family-use gates. |

## Recommended order

Naming is settled for now: keep Meal Planner and revisit only if Felipe wants
to. It is removed from the immediate to-do list.

1. Prepare a small website Privacy/Support slice for review. Reuse the accepted
   visual design, map actual data use before writing privacy copy, and add a
   support form with a private receiving email (no publicly displayed address),
   as requested by Felipe. Describe current behavior accurately. Do not publish
   unsupported retention promises or imply that account deletion is already
   available on the family deployment. A feature plan and approval precede site
   implementation; public hosting/publication remain separate decisions.
   Proposed plan: `../plans/website-privacy-support.md` (November 13); awaiting
   Felipe's review, with private recipient/operator identity still open.
2. Finish the remaining focused native checks when devices are available:
   Android widget sizes, list/Plan content, checkoff and Pending/reconnect;
   Android calendar only if it is included in the intended Android release.
   Do not repeat all accepted iPhone tests merely because older records contain
   pending per-case entries. Record fresh results explicitly.
3. Identify the exact accepted source and build for the next distribution step.
   Review branch/merge/CI status and separate family-compatible app work from
   undeployed deletion migrations. Prepare a concrete release plan before
   changing main, the Mac API or installed phones. Run final validation on that
   actual candidate, not whichever development branch is currently checked out.
4. Before public distribution, agree the launch audience, free hosting limits,
   privacy/support/deletion URLs and distribution method. Revisit deferred
   production safeguards at that boundary. No paid service/account is authorized.

Weekly essentials/reminders, sectioned recipe directions and other future ideas
remain backlog items. They are not required to close this product iteration.

## Validation for this checkpoint

Read the consumer plan, family review index, Android installation QA and current
website page/route sources. No app code, migrations, dependencies or live services
changed. No tests run: this update only records scope, source findings and the
recommended sequence. Existing test results retain their original source boundaries.
