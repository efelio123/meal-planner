# Website Privacy and Support implementation

November 13, 2026. Plan: `../plans/website-privacy-support.md`, approved by Felipe.
Branch: `codex/website-privacy-support`. Website source only; no publication.

## Delivered scope

- Static Privacy and Support routes in the accepted palette, shared footer links,
  article anchors, responsive help/forms and accessible validation/status.
- Public operator name Felipe Herrera. No receiving email or mailto link in the
  pages, JavaScript or public form configuration.
- Formspree form ID + custom reCAPTCHA v2 public key are validated together.
  The recipient and CAPTCHA secret stay in the service's private settings.
  Unconfigured preview is honest, disabled and makes no third-party requests.
- Inline feedback requires JavaScript; no-JavaScript state explains this.
  Only explicit successful provider acceptance clears fields; no automatic resend,
  credential/cookie attachment, raw provider-error rendering or arbitrary recipient.
- Support alone receives bounded provider/challenge CSP origins. Privacy and
  demo retain the offline policy. No changes to account-deletion behavior.

## Copy evidence and boundaries

| Subject | Source reviewed / disclosure |
| --- | --- |
| Identity/sharing | `onboarding.py`, `current_user.py`, `household_management.py`: provider/email/name/avatar and owner-visible member emails; household-scoped content. |
| Calendar | `features/calendar-sync/native-adapter.ts`, `journal-store.ts`, API `calendar_sync.py`: full OS permission, local selected-calendar event reads, local mappings/secret and limited server coordination. No claim of uploading personal event contents. |
| Widgets/local state | `features/account-deletion/device-cleanup.ts`, widget source and accepted QA: local snapshots/pending actions and revoked credentials; placed widgets remain on sign-out/deletion. |
| Demo/account site | `apps/web/README.md`, demo model, account configuration and tests: local browser edits/reset separate from optional real account flow. |
| Backups/deletion | Existing rollout, retention and account-deletion QA: encrypted off-device backups; no enforced maximum age across all old copies; family account deletion remains undeployed. |
| Contact | Formspree/Google official setup/privacy documents: optional name, reply email/topic/message, spam processing and provider/mailbox storage. Free dashboard history is not an expiry guarantee. |

Privacy is the current private-testing version, not a declaration of public-launch
readiness or complete legal compliance. Public host/log practices, retention,
store disclosures and accessible in-app URLs remain future release work. No
Firebase setup or family database migration is a prerequisite for these pages.

## Validation

`npm run check` passes: **44 website tests, zero failures/skips**, followed by a
successful production build. This includes the existing account/deletion and
fictional-demo suites plus nine new support cases. Whitespace checks pass.
Coverage includes strict public configuration, per-route policy, private-recipient
canaries, invalid input, missing CAPTCHA, duplicate in-flight submit, rate/network
errors, preserved caller drafts, uncertain acknowledgement and bounded timeout.

Browser review on the Windows in-app Chromium browser:

- Actual unconfigured Support/Privacy at desktop and 390px/320px viewport
  overrides. No horizontal overflow in measured narrow layouts; article anchors,
  final content/footer, help expansion and keyboard Tab navigation work.
- Separate fictional form: invalid-field errors/focus, offline and rate-limit
  failure, rejected email, retry, confirmed submission and field reset. Status
  receives focus and failures retain typed content. Fake CAPTCHA/transport only.
- Actual HTTP GETs for `/support/`, `/support/index.html`, `/privacy/`,
  `/privacy/index.html` and `/demo/` return 200 with offline CSP and DENY framing
  in the unconfigured preview. Configured output policy is checked in build tests.
- Desktop previews are saved outside Git. The viewport-overridden temporary tabs
  are closed; the default-width Support preview remains for Felipe's review.
  The owned fictional server and exact temporary copy are removed.

The attempted browser zoom shortcut did not establish enlarged-text behavior;
200%/OS large-text and physical phone keyboard/screen-reader checks remain unrun.
No-JavaScript explanatory content is verified in output, not in a browser session
with JavaScript disabled. No API/mobile/native tests required or claimed for this
website-only slice. No new dependency, real provider request, email, hosting,
family API/schema change or phone installation.

## Outstanding live delivery

No real Formspree account/form/recipient or Google key is configured. No email is
sent by this work. Provider spam/domain settings, CAPTCHA accessibility, actual
inbox delivery and provider confirmation/notification privacy require a verified
recipient and the explicitly approved fictional test. Local fixture tests do not
establish those results. No hosting, paid resource or production deployment.
