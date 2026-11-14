# Website Privacy and Support pages

Status: approved by Felipe November 13, 2026 ("Okay that all sounds good. Implement it").
Revised at Felipe's request: use a support form; never display the receiving email.
Planning branch: `codex/privacy-support-plan`, from clean `148e298`.
Implementation branch: `codex/website-privacy-support`, from the approved plan
revision `07c1d74`. Public operator name uses the proposed Felipe Herrera;
recipient configuration remains private and pending. No live-service setup.

Source implementation is complete: 44 website tests and production build pass;
desktop/narrow browser and fictional form behavior checked. See
`../qa/website-privacy-support.md` for results and unrun boundaries. Real Formspree/
reCAPTCHA configuration, actual email delivery and publication remain pending.

Implementation choice within the approved spam-control scope: custom reCAPTCHA
v2, documented on all Formspree plans, permits inline submission feedback without
turning off CAPTCHA. Build configuration needs the public form ID and public v2
site key together; the matching secret stays with Formspree. Default previews
disable sending and load no Google script. No new package or paid resource.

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
- Add isolated support-form handling/configuration and focused tests, if needed
  for the reviewed provider submission flow.
- Record source evidence/content decisions in a short QA note during implementation.

Propose one free hosted form service; no custom mail server, database, analytics,
new JavaScript dependency or paid resource. No app rename, API/migration work, phone installation,
hosting registration or publication. Mobile Profile links to these pages become
a separate small follow-up once stable public URLs exist.

## Privacy page

Use the explicit title **Privacy Policy**, a reviewed effective/updated date,
a brief plain-language introduction and readable sections with anchor navigation.

Cover these topics, checking every statement against the implementation:

| Topic | Content to explain |
| --- | --- |
| Who operates Meal Planner | Confirmed public operator name and a link to the support form for contact; current private-testing status. Do not expose the receiving email. |
| Account information | Email, display name, provider identifier and any profile image information actually stored; Clerk handles sign-in and verification. |
| Household content | Memberships/invitations, recipes, Catalog entries, shopping lists and meal plans; explain visibility to household members and owners. |
| Local storage | Appearance/preferences, app integration state and widget snapshots/queued checkoffs; identify what stays on the device versus reaches the API. |
| Calendar integration | Optional OS calendar access, including iOS full-access permission; selected-calendar meal exports and sync metadata. Do not imply the permission is restricted to one calendar or that personal calendar contents are uploaded to the server. Verify actual native access and transmitted fields before final copy. |
| Website and demo | Demo edits persist in the visitor's browser and Reset clears that demo state. The demo does not use real accounts. Distinguish ordinary marketing/demo pages from the separately configured account-deletion flow. |
| Providers and purposes | Clerk for account access; current service infrastructure and encrypted Drive backups where applicable. Recheck hosting, SDK behavior and operational logs rather than claiming that no third party processes data. |
| Support requests | Visitor-supplied reply email, optional name, topic and message are processed by the form provider and sent to the operator's private mailbox. Disclose provider/spam-check processing and support-record storage; no automatic household data or diagnostic upload. |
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

1. A matching support form: optional name, required reply email, topic
   (Help / Report a problem / Privacy or data request) and required message,
   with a **Send message** button. No sign-in, screenshots/file uploads or
   automatic diagnostic attachments. The recipient address stays in the service's
   private settings, never HTML, JavaScript, source maps, form fields or public
   configuration. Privacy links directly to `/support/#contact`.
2. Short help sections for sign-in codes, household sharing, Shopping changes,
   Calendar permissions/sync and adding/refreshing widgets. Give safe steps;
   do not recommend clearing app data, reinstalling or deleting drafts as the
   first troubleshooting action. Keep private network addresses out of public copy.
3. A link to the existing FAQ for product questions and an account/data section
   linking Privacy and the existing `/delete-account/` route. Preserve the latter's
   private-testing/unconfigured state; no claim of a currently public live flow.
4. Guidance for useful reports: optionally include device/OS, app version, steps
   and expected result in the message. Never request passwords, sign-in codes, access
   tokens or a whole household database. No guaranteed support response time.

Footer items remain navigation links; actionable controls use the existing button
style. Show validation, submitting, success and failure states accessibly. Prevent
duplicate clicks, preserve typed input on submission failure, and clear only after
confirmed acceptance. Never show success for an unconfigured/offline form or
claim that acceptance proves inbox delivery. Do not store drafts in localStorage.
If JavaScript is needed for inline feedback, provide a usable native-form fallback
or a clear no-JavaScript state, never a button that appears to send but cannot.

## Form delivery, privacy and cost

Recommend **Formspree Free**, using a form-ID endpoint rather than the older
email-in-URL format. Its free tier currently includes 50 submissions/month,
private recipient email, domain restrictions and spam filtering. It works with
the existing static site and does not require a custom domain or app API access.
Web3Forms is an alternative with 250 free submissions/month, but its advertised
domain restrictions require Pro; Formspree is the initial proposal for this small
site. A custom API mail endpoint would add public infrastructure/maintenance to
the family server, so is outside this slice.

Only the form ID is public; it is not an email-sending secret. Configure the
recipient privately and verify it in Formspree after approval. Never accept a
recipient address supplied by the visitor or allow arbitrary notification routing.
Inspect any provider-hosted confirmation/challenge as well as our own page for
recipient-email exposure. Normal replies from Felipe's mailbox may reveal that
replying address to the person being helped; this is website privacy, not anonymous
email correspondence.

Use the supported free spam filtering, honeypot and final-site domain restriction.
Verify the provider's documented CAPTCHA/challenge behavior with the chosen native
POST/inline submission flow before enabling it; allow only the exact necessary
origins on Support. Do not silently remove protection to make AJAX succeed or add
an unreviewed script/library. Offer privacy-request messages without requiring an
app login; the form is not an automatic or unverified account-deletion endpoint.

The provider may accept messages over quota into an Over Limit queue without
emailing them. Monitor the included usage notifications; processing waits for
capacity/reset rather than a paid upgrade. Do not promise immediate notification,
an automatic retry delivery or a response deadline. Preserve a clear submitted
versus emailed distinction in UI/copy. Review this limit before wider distribution.

Free dashboard access to 30 days of submissions is not a 30-day deletion policy:
Formspree says older submissions remain stored. Disclose support information held
by the provider and mailbox; confirm handling before publication, without claiming
that the form sends data solely to Felipe or automatically deletes old messages.

Plan approval precedes implementation/provider setup. No form account, recipient
configuration, mailbox, test message or hosting is created by this revision. Live
acceptance later uses one explicitly approved fictional test message to Felipe's
verified recipient, checking the inbox without sending to other people. No paid
plan, billing or cloud/family API changes.

## Design and implementation decisions

- Preserve existing full-width backgrounds and centered content gutters.
- Use a narrower readable text column inside that layout, consistent headings,
  generous spacing and restrained dividers. No dashboard cards or design overhaul.
- Keep keyboard focus visible, links understandable and action touch targets
  usable on phones. Check form labels/errors, enlarged text and footer wrapping.
- Pages remain statically hosted and do not use the Meal Planner API. Support
  alone gets the exact provider form-action/connect/challenge policy it needs;
  Privacy, other marketing pages and demo retain their existing offline policy.
  Self-host assets; public form configuration contains no recipient or secret.
- Reviewed external provider/privacy links are normal navigation. Update the
  existing test that bans every external URL to allow those explicit links while
  continuing to reject unrelated runtime scripts/trackers. Scope the Support form
  module and allowed submission requests separately from demo/account code.
- Do not modify the independent demo engine or account-deletion behavior.
- Draft locally after approval. Hosting, a domain and publication stay separate;
  a paid domain is not required for this work.

## Validation and acceptance

After the intended implementation is complete, run one coordinated website
`npm test` / `npm run build` pass. Cover both routes, titles, footer/internal
links, form configuration, reviewed external links, security headers and absence
of unresolved placeholders, receiving email or secrets in output. Add focused
submission checks for invalid fields, duplicate click, success, offline/provider/
quota errors and retained input. Mock network for automated tests. Preserve the
account-route tests and demo isolation; no database/native suite for static pages.

Review desktop and narrow mobile layouts, keyboard navigation, enlarged text,
form focus/error feedback, article navigation and unconfigured/no-JavaScript
behavior. Compare FAQ/Story/footer styling. Real email delivery, spam controls,
challenge accessibility and response/confirmation email privacy need separately
reported provider acceptance; mocks do not prove inbox receipt. Report unavailable checks as unrun.
Felipe reviews the actual copy and appearance before publication. Do not claim
store readiness or legal compliance solely because the pages render and tests pass.

## Open decisions

- Private receiving email and Formspree account/form ownership; enter the address
  only in the provider's private settings. No public email or mailto fallback.
- Public operator name: Felipe Herrera, using the proposed name under approval.
  Do not invent a company or publish a home address.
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
- [Formspree plans](https://formspree.io/plans/), [limits](https://help.formspree.io/articles/account-management/account-limits) and [over-limit behavior](https://help.formspree.io/articles/form-and-project-settings/over-limit-submissions).
- [Formspree spam controls and private-ID URLs](https://help.formspree.io/articles/troubleshooting/how-to-prevent-spam/), [honeypot](https://help.formspree.io/articles/building-your-form/honeypot-spam-filtering/) and [submission handling](https://help.formspree.io/articles/building-your-form/submit-forms-with-javascript-ajax).
- [Formspree privacy](https://formspree.io/legal/privacy-policy/) and [Web3Forms comparison](https://web3forms.com/pricing).
