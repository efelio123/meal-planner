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
  and `demo.html`. These are real HTML, not generated preview fragments.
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
