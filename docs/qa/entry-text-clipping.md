# Entry-page text clipping — November 3, 2026

Felipe reports clipped welcome/login text and requests the related entry pages be
checked. This focused typography repair is authorized with the release notes;
combined Shopping search has a separate plan awaiting approval.

Confirmed cause: ThemedText defaults to fontSize16/lineHeight24. The shared
sign-in/sign-up form overrides fontSize to30 but leaves lineHeight24. The same
mismatch appears in the household API-error heading. This clips glyphs inside the
text line box, independently of page safe-area ownership.

| Entry surface | Frame / audit result | Treatment |
| --- | --- | --- |
| Sign in / Sign up, including email-code states | standalone Screen, headers hidden; 30pt title inherits 24pt line | Shared entryTitle role, 30/38 and no fixed height/single-line limit |
| Create / Join household | standalone Screen; native Text30 has natural metrics | Reuse the same entryTitle role for consistency |
| Household setup choice / Select household | standalone Screen; existing 30/34 headings | Reuse entryTitle role, preserving flow/actions |
| Household connection error | standalone Screen; ThemedText30 inherits24 | Shared entryTitle role |
| Display-name completion | standalone Screen; explicit 28/34, no height/overflow clipping | Inspected; no speculative change |
| Choose your look | native sheet; shared sheetTitle20/26, bounded scroll and native header/footer | Inspected; preserve accepted layout |

No generic body typography, theme, auth logic, routes, inputs, layout insets or
keyboard ownership changes. The existing standalone Screen owns top/bottom safe
areas and scrolling. Do not add guessed padding to compensate for glyph metrics.
Use the shared role for these entry headings instead of copying fontSize alone.

Validation: auth/code-flow tests plus actual startup/onboarding routing,
identity-completion and shared UI tests, TypeScript and source lint. Automated
checks verify rendered title metrics, not physical glyph rasterization. Physical
welcome/sign-in/sign-up/onboarding review with standard/larger text, keyboard
show/hide and settled scrolling remains a phone acceptance check.

Final targeted validation: **160 tests across 5 suites pass**. The initial pass
had one stale router assertion from the earlier calendar before-value API change;
it now checks the persisted household baseline, and all 118 router cases pass on
rerun. Auth typography/code flow, identity completion, visual roles and shared
Screen cases pass, plus TypeScript/source ESLint and final router-file lint.
No native build, physical review, API/schema/data change or phone installation
is performed for this checkpoint. Deliver with the planned Shopping follow-up.

Delivery update November 3: included in signed Shopping-search source b25c410,
installed in place and launched on Felipe's iPhone. Family data/session preserved.
Physical entry-page review is still pending; no sign-out/reset was performed.
See `docs/qa/shopping-search-and-add.md` for source/artifact verification.
