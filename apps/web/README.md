# Meal Planner website

The approved apricot/chocolate/navy product site and independent fictional demo.
Requires Node 22+. The marketing pages and demo need no dependency installation, API, database, or `.env`.

```bash
cd apps/web
npm run dev
```

Open **http://127.0.0.1:4173/**. Restart the command after source edits (the tiny
server builds once at startup). This loopback address is not a phone/LAN preview.

```bash
npm test
npm run build
```

`dist/` is generated, ignored, and suitable for a root-hosted static service.
Hosting/publication is not configured or authorized by this implementation.

## Editing

- **Copy:** `src/site/pages/home.html`, `features.html`, `story.html`, `faq.html`,
  `privacy.html`, `support.html`, and `demo.html`. These are real HTML, not generated preview fragments.
- **Header/footer/metadata:** `src/site/layout.html`, route metadata in
  `scripts/build.js`. App logo links Home; Features, Our story, and Demo are real
  directory routes. FAQ is in the footer. Unknown URLs return a real 404 locally.
- **Design:** `src/site/styles.css`. The approved palette uses Pantone digital
  equivalents `#E2C4A6`, `#56352D`, and `#2A3244`; lighter neutrals are derived.
  Inactive green variables are saved there for future comparison, not selected
  or applied to the mobile app. There is no public theme picker.
- **Demo:** `src/demo/model.js` owns fictional state, arithmetic, validation, and
  persistence; `src/demo/app.js` owns the browser-adapted app UI and forms.
- **Fonts/icons:** self-hosted in `public/`, with accompanying licenses. No CDN,
  analytics, tracking, authentication provider, or API request is required.

## Demo boundary

The demo provides Catalog-backed recipes and Shopping items, one meal per
day/slot, ingredient review, partial quantities/fractions, store filtering,
checkoffs, edits, and reset. Data is local to this browser under the versioned
`meal-planner-public-demo:v1` key. Never put private data in the demo or its
fixtures. Do not add real API/Clerk imports. CSP intentionally blocks connections.

It does **not** provide real login, household invitations, server transactions,
cross-device sync, native drag gestures, or native sheet physics. Its accessible
browser dialogs are adaptations of the app's short entry/selection flows. Units
are a bounded set, not a full unit-management system. Compatible weight/volume
units consolidate; incompatible dimensions remain separate. Shopping remains
canonical, so incompatible duplicates require an explicit edit rather than
silently adding another row. The isolated engine is tested against synthetic
examples; it is not the actual backend or a claim of exhaustive server parity.

Storage failures fall back to an in-memory usable demo with a visible notice.
Malformed/incompatible saved state starts fresh. Reset clears only this demo's
state, never other local storage. No database tests are needed for this slice.

Copy is a draft for Felipe's later editing. There are no invented ratings,
testimonials, public-download badges, pricing, or engineering-case-study pages.

## Real account deletion (separate from the demo)

`/delete-account/` is an account-only flow with existing-account Clerk sign-in,
reviewed ownership/content choices, fresh identity verification and recoverable
pending/completed status. It never reads or writes the fictional demo storage.
With neither public configuration variable set, it shows a private-testing setup
message. To enable it, configure both `WEB_PUBLIC_CLERK_PUBLISHABLE_KEY` and
`WEB_PUBLIC_API_BASE_URL` when building/running the server; partial or unsafe
configuration fails the build. Only public values reach `assets/account/config.js`.
Clerk browser/UI bundles are pinned; tokens stay in memory, with a separate
limited read-only receipt in sessionStorage. No raw tokens/household data are
saved by our code. The account route has an exact-origin CSP; marketing/demo
retain their offline policy. Verify the static host applies generated `_headers`.

API, Clerk origins, scheduling, backup and deployment gates are documented in
`../../docs/qa/account-deletion-operations.md`. Public hosting is still separate.
For a browser UI rehearsal with fictional accounts and a mocked provider only:
`node tests/fixtures/browser-server.js` (loopback port 4182). The fixture never
ships in `dist`, has no real credentials/database, and is not a live-auth test.

## Privacy and private-recipient support

`/privacy/` describes the current private-testing practices, including local demo
storage, household visibility, Calendar/widget data, backups and deletion limits.
Review the copy against the actual public deployment before publication. It does
not assert an enforced 30-day retention deadline or public app availability.

`/support/` includes help topics and a contact form. The receiving email is never
included in source, public configuration or requests; configure it privately at
Formspree. The form is disabled by default and loads no third-party spam service
until both reviewed public values are provided at build/start time:

- `WEB_PUBLIC_SUPPORT_FORM_ID`: the opaque ID from a verified **Free** Formspree
  form, not an email, account API key or whole URL.
- `WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY`: the public site key for a matching
  **reCAPTCHA v2 checkbox** integration. Its secret belongs only in Formspree's
  private CAPTCHA settings. Never supply the secret as a website variable.

Partial/unsafe public configuration fails before output is replaced. These are
independent of the account-deletion variables. Only Support receives the exact
Formspree/Google submission and challenge permissions; Privacy/demo/marketing stay
offline. Submission requires JavaScript; the no-JavaScript message is explicit.
No new package, support API server, mailbox or paid domain is required.

Before enabling a real form, confirm account ownership, Free/no-billing status,
verified recipient, reCAPTCHA enabled with its matching private key and final
domain restrictions. Inspect provider confirmation/error pages and notification
content for recipient exposure. Approve one fictional message and verify actual
inbox receipt. None of those checks is established by a mocked submission.
Provider setup/publication are not performed by `npm run build`.

Formspree Free currently processes 50 submissions/month. Over-limit messages can
be accepted and held without email notifications; wait for capacity and reprocess
through the dashboard rather than upgrading. Our success message says submitted,
not delivered. No automatic retry or recipient-controlled routing; offline,
unconfirmed, validation and rate-limit failures preserve the message in the page.
Drafts are not stored in browser storage, and no app/session data is attached.
Formspree's free 30-day dashboard view is not automatic deletion; support messages
may remain at the provider and in the recipient mailbox. See the privacy copy.

For an isolated browser rehearsal, `node tests/fixtures/support-browser-server.js`
serves **http://127.0.0.1:4195/support/** with a fictional spam check and switchable
success/offline/rate-limit/validation responses. It makes no external request and
sends no email. Ctrl+C removes its owned temporary copy. It is excluded from the
publishable build. Never present it as live Formspree/CAPTCHA acceptance.

Official references: [Formspree's custom v2 setup](https://help.formspree.io/articles/form-and-project-settings/adding-a-custom-recaptcha-v2-key),
[Google's rendering API](https://developers.google.com/recaptcha/docs/display),
[quota behavior](https://help.formspree.io/articles/form-and-project-settings/over-limit-submissions).
