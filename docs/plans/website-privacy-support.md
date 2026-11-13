# Website Privacy and Support pages

Status: proposed November 13, 2026; awaiting Felipe's approval.
Planning branch: `codex/privacy-support-plan`, from clean `148e298`.
Planning only: no website, mobile, API, configuration or live-service changes.

## Goal

Give visitors clear information about Meal Planner's data practices and a simple
way to get help. Keep the accepted apricot/chocolate/navy design and product tone.
Describe the current private-testing service accurately; prepare reusable pages
for a later public launch without restarting deferred infrastructure work.

## Scope and affected areas

- Add static `/privacy/` and `/support/` pages under `apps/web/src/site/pages/`.
- Register routes, titles, descriptions and existing security headers in
  `apps/web/scripts/build.js`.
- Add footer links in `src/site/layout.html`; keep the main navigation unchanged.
- Reuse `src/site/styles.css`, adding only needed article/help styles.
- Update `apps/web/tests/build.test.js` and website documentation.
- Record source evidence/content decisions in a short QA note during implementation.

No dependencies, forms service, database, analytics, cookie banner or paid
resources are proposed. No app rename, API/migration work, phone installation,
hosting registration or publication. Mobile Profile links to these pages become
a separate small follow-up once stable public URLs exist.

## Privacy page

Use the explicit title **Privacy Policy**, a reviewed effective/updated date,
a brief plain-language introduction and readable sections with anchor navigation.

Cover these topics, checking every statement against the implementation:

| Topic | Content to explain |
| --- | --- |
| Who operates Meal Planner | Confirmed public operator name and contact; current private-testing status. |
| Account information | Email, display name, provider identifier and any profile image information actually stored; Clerk handles sign-in and verification. |
| Household content | Memberships/invitations, recipes, Catalog entries, shopping lists and meal plans; explain visibility to household members and owners. |
| Local storage | Appearance/preferences, app integration state and widget snapshots/queued checkoffs; identify what stays on the device versus reaches the API. |
| Calendar integration | Optional OS calendar access, including iOS full-access permission; selected-calendar meal exports and sync metadata. Do not imply the permission is restricted to one calendar or that personal calendar contents are uploaded to the server. Verify actual native access and transmitted fields before final copy. |
| Website and demo | Demo edits persist in the visitor's browser and Reset clears that demo state. The demo does not use real accounts. Distinguish ordinary marketing/demo pages from the separately configured account-deletion flow. |
| Providers and purposes | Clerk for account access; current service infrastructure and encrypted Drive backups where applicable. Recheck hosting, SDK behavior and operational logs rather than claiming that no third party processes data. |
| Retention and deletion | Explain current behavior, retained backup/security records, household handoff choices and calendar exports left outside the app. Separate implemented deletion behavior from whether a deployment offers it. |
| Choices and contact | Editing information, household controls, revoking Calendar permission, demo Reset, account-deletion path and privacy questions/requests. |

Keep provider roles, security measures and any sale/advertising/analytics claims
factual. The source review found no dedicated advertising/analytics integration;
that is not proof that authentication, hosting or diagnostic systems collect
nothing. Do not call the whole application end-to-end encrypted because its
backup archives are encrypted.

Do not publish the unenforced 30-day backup target as a promise. Do not invent
deletion deadlines, response times, data regions or age/jurisdiction policies.
Describe relevant retained information truthfully in the review draft; resolve
any missing factual disclosure before publishing that version. Public app launch
still needs matching operational practices and store disclosures. This page does
not approve those operational changes or require Firebase for family testing.

## Support page

Use **How can we help?** with a short introduction and:

1. An **Email support** button plus the visible, selectable email address.
   Use `mailto:` with a simple subject; no automatic send, attached logs or
   collection form. One confirmed public contact can serve support and privacy.
2. Short help sections for sign-in codes, household sharing, Shopping changes,
   Calendar permissions/sync and adding/refreshing widgets. Give safe steps;
   do not recommend clearing app data, reinstalling or deleting drafts as the
   first troubleshooting action. Keep private network addresses out of public copy.
3. A link to the existing FAQ for product questions and an account/data section
   linking Privacy and the existing `/delete-account/` route. Preserve the latter's
   private-testing/unconfigured state; no claim of a currently public live flow.
4. Guidance for useful reports: device/OS, app version, steps, expected result and
   optional redacted screenshot. Never request passwords, sign-in codes, access
   tokens or a whole household database. No guaranteed support response time.

Footer items remain navigation links; actionable controls use the existing button
style. The page works without JavaScript and shows the address if no mail app
is configured. Keep contact details consistent from one shared public source.

## Design and implementation decisions

- Preserve existing full-width backgrounds and centered content gutters.
- Use a narrower readable text column inside that layout, consistent headings,
  generous spacing and restrained dividers. No dashboard cards or design overhaul.
- Keep keyboard focus visible, links understandable and action touch targets
  usable on phones. Check long addresses, enlarged text and footer wrapping.
- Privacy/Support are static public-information routes without sign-in or API
  requests. Keep the offline Content Security Policy and self-hosted assets.
- Reviewed external provider/privacy links are normal navigation. Update the
  existing test that bans every external URL to allow those explicit links while
  continuing to reject external runtime scripts, trackers and network access.
- Do not modify the independent demo engine or account-deletion behavior.
- Draft locally after approval. Hosting, a domain and publication stay separate;
  a paid domain is not required for this work.

## Validation and acceptance

After the intended implementation is complete, run one coordinated website
`npm test` / `npm run build` pass. Cover both routes, titles, footer/internal
links, contact consistency, reviewed external links, security headers and absence
of unresolved placeholders or sensitive data in publishable output. Preserve the
account-route tests and demo isolation; no database/native suite for static pages.

Review desktop and narrow mobile layouts, keyboard navigation, enlarged text,
long email wrapping, article navigation and mail-link behavior without sending
email. Compare FAQ/Story/footer styling. Report unavailable browser checks as unrun.
Felipe reviews the actual copy and appearance before publication. Do not claim
store readiness or legal compliance solely because the pages render and tests pass.

## Open decisions

- Public support/privacy email; a dedicated free mailbox is sufficient. Do not
  create one, send messages or publish a personal address without instruction.
- Public operator name: Felipe Herrera or another confirmed identity. Do not
  invent a company or publish a home address.
- Final host/logging practices and any retention commitments for the public
  deployment are future launch decisions. Keep them explicit in draft notes;
  they do not prevent building/reviewing the pages locally.

## Planning evidence and official references

Reviewed the static builder/layout/FAQ/Story, account-route configuration, build
tests, account provisioning, Calendar storage, device cleanup and existing
backup/deletion QA. No live provider or family data access was needed. No tests
run for this planning-only change.

Official guidance checked November 13, 2026:

- [Apple App Review Guidelines, 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage): accessible privacy information and accurate data-use/retention disclosures.
- [Apple account deletion](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/): account and contributed-content deletion must be reflected accurately; handoff is not presumed to be an exemption.
- [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en): app/developer identification, contact, data handling and retention disclosures on an accessible policy page.
- [Google Play deletion path](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en): retain the outside-app deletion resource for eventual public distribution.
- [Clerk privacy policy](https://clerk.com/legal/privacy): distinguishes Clerk's own data from customer-controlled end-user data; linking Clerk's policy does not replace Meal Planner's disclosures.
