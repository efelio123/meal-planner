# Website form delivery and free hosting

November 15, 2026. Felipe accepted the Privacy/Support pages and asked to connect
the support form, test delivery and choose the website's free hosting address.
Base: clean `9b5a7d0`; preparation branch: `codex/website-form-hosting`.
Provider access is pending. The hosting proposal below needs review before
creating a project or publishing. Nothing is live as a result of this document.

## Goal and affected areas

Enable the existing Support form with a private recipient, then publish only
`apps/web/dist` on a free static host. Preserve the accepted design and keep all
website source in this repository. Update `apps/web/README.md`, website QA and
the consumer plan with the actual setup and verified results. No mobile, API,
family database, public account-deletion activation or paid service changes.

## Proposed setup

1. Use an owner-controlled Formspree Free account and form named Meal Planner
   Support. Felipe enters/verifies the receiving address privately in Formspree.
   Confirm Free/no billing, no public recipient field, notification destination,
   CAPTCHA enabled and domain restrictions. Do not create another form if one
   already exists. No attachments, automatic replies or newsletter integration.
2. Recommend Cloudflare Pages Free with a `pages.dev` address. First choice:
   `meal-planner-demo.pages.dev`, subject to provider availability; confirm the
   actual address before registering CAPTCHA/domain restrictions. No custom
   domain, paid plan, Functions, database, analytics or billing details.
3. For the initial publication, recommend Direct Upload of a locally built,
   reviewed `dist` only. It avoids granting Cloudflare access to the private
   application repository and uses no GitHub CI minutes. Subsequent releases
   use the same local build/upload process. Cloudflare cannot convert a Direct
   Upload project to Git integration later; automatic Git deployments would
   require a new project. Source remains in this repository either way.
4. Register a Google reCAPTCHA v2 checkbox key for the exact chosen hostname.
   Keep its matching secret only in Formspree's private CAPTCHA settings.
   Website build receives only the public form ID and public site key. No
   receiving email, CAPTCHA secret, account token or `.env` enters Git or dist.
   Account creation/terms and any CAPTCHA challenge require Felipe's action or
   action-time confirmation; do not bypass them.
5. Build using the public Support identifiers; keep both account-deletion
   variables unset. Review the output and host-specific privacy disclosure
   before publishing the product/demo/support pages. A configured public site
   does not make the family API public or establish public native-app readiness.
6. With permission for one fictional message, test the actual form and confirm
   recipient inbox receipt. Check the provider notification and any confirmation
   page for unintended recipient exposure. Acceptance alone is not proof of
   delivery. Quota failures wait for reset/capacity; never upgrade or incur cost.

## Validation

Once any intended source/configuration changes are complete, run one coordinated
website test/build pass. Check published routes, genuine 404 responses, generated
security headers, self-hosted assets, demo isolation and unconfigured deletion.
Review desktop/narrow Support layout, real CAPTCHA and inline submission states.
Verify no recipient/secret in output and no household/API access from the demo.
Record public URL, exact source commit, public identifiers and deployment result;
keep private mailbox/provider settings out of tracked evidence.

If no source changes occur while arranging account access, retain the historical
44-test/build result at `9b5a7d0`; do not call it a new provider acceptance result.

## Open items and boundaries

- Formspree account ownership, verified recipient and actual public identifiers.
- Approval of Cloudflare Pages Direct Upload and final available hostname.
- Google reCAPTCHA and Cloudflare account access/any required terms acceptance.
- Actual fictional test message approval and inbox receipt.
- Public deployment after the exact configured build is reviewable.

## Official references checked November 15, 2026

- [Formspree plans](https://formspree.io/plans/): Free includes private email,
  50 monthly submissions, custom CAPTCHA and domain restrictions.
- [Formspree custom v2 setup](https://help.formspree.io/articles/form-and-project-settings/adding-a-custom-recaptcha-v2-key).
- [Cloudflare static HTML](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/).
- [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/): upload built assets; Git integration cannot be enabled on that project later.
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/): Free limits include 20,000 files and 25 MiB per asset.
- [Cloudflare headers](https://developers.cloudflare.com/pages/configuration/headers/): existing generated `_headers` carries the site policies.
