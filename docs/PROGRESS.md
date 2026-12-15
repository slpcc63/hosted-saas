# PROGRESS.md — history log up to 2026-12-15. Closed: new reports go in PR descriptions (owner decision 2026-12-15, see AGENTS.md §7). Nobody edits history.

## Baseline (written by Claude, 2026-11-14)
- Branch: `integration/v1` = QA (`6f037cb`) fast-forwarded to split-runtime (`b7a3dee`),
  + auth preview-origin (`928d226`, `697d25a`), + three recovered feature branches
  (billing, marketing-demo, calendar-seed), + untracked `data/auth.db`, + 3 small test/script fixes.
- Verified in sandbox: `npm run typecheck` clean; `npm test` 99/99 passing across 9 scripts;
  `tests/assisted-demo-readiness.test.mts` 4/4 (not in the `npm test` chain).
- NOT verified: full `next build` (needs a database), product builds in `products/`,
  anything needing live Square/Stripe/Twilio credentials, deployed QA behavior.
- Known gaps: `TCM_QA_APP_ORIGIN` allow-listed in shared deployment code; `tsconfig.tsbuildinfo`
  tracked in git; homepage writes to the database at render time.
- Not included on purpose: `release/main-site-oct25` (controlled demo candidate).
- Owner baseline click-through (PLAN 0.2): _pending — owner fills in_


## Report for PLAN item 1.1 — Add handoff files, install dependency-cruiser, untrack tsbuildinfo (Claude, 2026-11-16)

### 1. What changed, in everyday words
Added the rulebook, plan, guardrail checks and owner docs to the repo. Installed
dependency-cruiser, the tool that checks which code may use which. Stopped tracking an
automatic TypeScript build file. Adjusted the CI import check so it only looks in folders
that exist (`apps/` is created in step 1.2).

### 2. Could a customer notice anything?
No. No application code, emails, texts, billing or deploy settings changed.

### 3. Files
- Moved: `docs/architecture.md` → `docs/architecture-notes.md` (content unchanged; frees the name `docs/ARCHITECTURE.md`)
- Edited: `package.json`, `package-lock.json` (dependency-cruiser); `.gitignore` (`*.tsbuildinfo`);
  `.github/workflows/guardrails.yml`, `AGENTS.md`, `docs/REPORT_TEMPLATE.md` (import check skips missing folders)
- Created: AGENTS.md, PLAN.md, extensions.json, guardrails.config.json, .dependency-cruiser.cjs,
  scripts/check-*.{mjs,sh}, .github/workflows/guardrails.yml, .github/CODEOWNERS,
  docs/{ARCHITECTURE,HANDOFF,OWNER_GUIDE,PROGRESS,REPORT_TEMPLATE,REVIEW_CHECKLIST}.md
- Deleted from git (file kept locally): `tsconfig.tsbuildinfo`

### 4. Protected files or tests touched?
Yes. `.github/workflows/guardrails.yml`, `AGENTS.md`, `docs/REPORT_TEMPLATE.md`: the import
check now runs only on whichever of `apps`/`packages` exist, and prints SKIPPED if neither does.
OWNER APPROVAL: given in chat 2026-11-16. No tests touched.

### 5. Command output
```
$ node scripts/check-boundaries.mjs
Boundary check: 0 files scanned, 7 rules.   (17 "skipped … does not exist yet" lines)
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages   (apps/ does not exist yet: SKIPPED)
✔ no dependency violations found (6 modules, 4 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
FAIL: this change adds patterns that make checks easier to pass:
   +5. Is the test count equal to or greater than before? Any removed tests/assertions? Any new `.skip`, `@ts-ignore`, `eslint-disable`, `|| true`?
$ npm run typecheck
✓ Route types generated successfully   [exit 0]
$ npm test
tests 99 / pass 99 / fail 0   (11 test runs)
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 99 → 99.

### 6. NOT VERIFIED
- check-test-weakening FAIL is a false positive: the flagged line is the text of
  `docs/REVIEW_CHECKLIST.md` describing those patterns. Owner approved as a one-time exception
  for this PR (2026-11-16). Later PRs diff against a base that already contains the file.
- Isolation checks: no extension apps exist yet.
- CI run on GitHub: not yet observed at time of writing.
- `next build` (needs a database, PLAN 1.3).

### 7. Risks and surprises
- `npm i` also raised two shared helper packages by minor versions (acorn 8.16→8.19, semver 7.7→7.8).
- `npm audit --omit=dev`: 8 vulnerabilities (6 high, 2 critical), identical count before and after this change; pre-existing.
- The handoff README and ARCHITECTURE.md had overwritten the project README and docs/architecture.md
  (macOS ignores filename case). Restored; package README kept as docs/HANDOFF.md.
- `AGENTS.md` was hidden by a local `.git/info/exclude` entry; removed so it is committed.
- CI "Import rules" step pipes depcruise into `tee` without `pipefail`, so a real import-rule
  violation would not fail CI (only the missing-transpiler grep does). Raised to owner; not changed.

### 8. Stop-and-ask items raised
- depcruise on missing `apps/` → owner approved skipping missing folders.
- check-test-weakening false positive → owner approved one-time exception.
- pipefail gap in CI import step → pending owner decision.

### 9. Next PLAN item
1.2 — npm workspaces + move the app to `apps/web` (after Phase 0 owner items).

## Report for owner-approved fix (not a PLAN item) — CI import check must fail on violations (Claude, 2026-11-16)

### 1. What changed, in everyday words
The automatic "Import rules" check could show green even when dependency-cruiser found a
rule violation, because its result was lost when the output was copied to a log file. One
line (`set -o pipefail`) makes the step fail whenever dependency-cruiser fails.

### 2. Could a customer notice anything?
No. Only the CI check file changed.

### 3. Files
- Moved: none
- Edited: `.github/workflows/guardrails.yml` (one line added to the "Import rules" step)
- Created: none
- Deleted: none

### 4. Protected files or tests touched?
Yes. `.github/workflows/guardrails.yml`. The step now fails if dependency-cruiser fails.
This makes the check stricter, not looser. OWNER APPROVAL: given in chat 2026-11-16
(raised in the PLAN 1.1 report, §7). Not a PLAN.md step; done as its own PR at the owner's request.

### 5. Command output
Proof of the gap and the fix (depcruise pointed at a missing folder so it fails):
```
before (current CI line, bash -e):  step exit code: 0   <- CI would show green
after  (with set -o pipefail):      step exit code: 1   <- CI shows red
fixed step on the normal repo:      ✔ no dependency violations found (6 modules, 4 dependencies cruised)  [exit 0]
```
Required checks:
```
$ node scripts/check-boundaries.mjs
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages   (apps/ does not exist yet: SKIPPED)
✔ no dependency violations found (6 modules, 4 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck
[exit 0]
$ npm test
tests 99 / pass 99 / fail 0
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 99 → 99.

### 6. NOT VERIFIED
- Isolation checks: no extension apps exist yet.
- `next build` (needs a database, PLAN 1.3).

### 7. Risks and surprises
none

### 8. Stop-and-ask items raised
none new

### 9. Next PLAN item
0.2 — owner baseline QA click-through.

## Owner baseline click-through — PLAN 0.2 (owner, recorded by Claude, 2026-11-16)

### QA setup used
- QA address: `https://qa.tcm.slpcc63.com`, a Vercel **Preview** deployment of branch `integration/v1`.
- Deployment `dpl_BF5UWXaswru6jK6KqNaZjPRwKqWV`, built from commit `16eaa04` ("Merge pull request #3").
- Owner moved QA from branch `codex/tcm-independent-square` to `integration/v1` in Vercel (domain plus
  15 branch-only variables: `TCM_QA_*`, `TIME_CARD_MANAGER_SQUARE_*`, `CALENDAR_SYNC_SQUARE_*`,
  `GOOGLE_CLIENT_*`). Claude verified: all 15 on `integration/v1`, none left on the old branch, the four
  re-created `TIME_CARD_MANAGER_SQUARE_*` values identical to the originals. `codex/tcm-independent-square`
  is fully contained in `integration/v1`, so no code was lost from QA.
- Undo: point the domain and the 15 variables back at `codex/tcm-independent-square`.

### Results (owner's words, lightly edited)
- Overall: no regressions found. "There's a lot left to get working, but it was stuff that wasn't set up yet."
- **Broken, predates the restructuring:** Cadence → Connect Square shows a blank page.
  - Cause (verified by Claude): QA's `CALENDAR_SYNC_SQUARE_APPLICATION_ID` is `sandbox-sq0idb-hjBW…`, a Square
    sandbox app the owner does not have in the Square Developer Console. Square returns HTTP 400
    ("…first launch the seller test account from the Developer Console").
  - The app builds the link correctly (`lib/square.ts` `getSquareAuthorizationUrl`), and the return address
    `https://qa.tcm.slpcc63.com/api/integrations/square/callback` is set. Not a code problem.
  - Likely fix (owner, not done yet): use the sandbox credentials of the Cadence app whose production ID starts
    `sq0idp-eufH…` (the one the live site uses), set its sandbox redirect URL to the QA callback, update
    `CALENDAR_SYNC_SQUARE_APPLICATION_ID` / `_SECRET` (Preview, `integration/v1`) and redeploy.

### Notes for later
- Preview deployments share the real Resend and Twilio keys with production. Email can really send from QA;
  texting is off unless `TIME_CARD_TEXTING_LIVE` is set (it is not set for Preview). Use owner-controlled
  addresses when testing.
- The list of features "not set up yet" was not itemized. If something on that list is later found broken,
  check here first before blaming the refactor.

## PLAN 1.3 — Homepage no longer touches the database (Claude, 2026-11-22)

### 1. In plain language
The public homepage used to write the product catalog into the database every time it was built or
visited, so the site could not even be built without a database. It now lists products from a file in
the code (`lib/catalog-data.ts`). The app pages (dashboard, subscriptions, admin) still write the same
catalog to the database as before.

### 2. Could a customer notice?
No change expected: the homepage shows the same products, prices and order as the database query did,
because the database rows came from this same seed data (it was rewritten on every visit).
One difference by design (owner decision 2026-11-22): a product added only through the admin products
screen will not appear on the homepage until it is added to `lib/catalog-data.ts`.

### 3. What changed
- `lib/catalog-data.ts` (new): the seed catalog data, moved unchanged from `lib/seed.ts`, plus
  `getPublishedSeedMarketingProducts()`, which repeats the database query's filtering and ordering.
- `lib/seed.ts`: imports that data instead of defining it. Database writes unchanged.
- `app/page.tsx`: uses the code catalog; no `ensureSeedCatalog()` / database query.
- `tests/homepage-static-catalog.test.mts` (new, 3 tests) and its `package.json` script.
No dependencies added. No protected files edited except PLAN.md notes/tick.

### 4. Owner decisions recorded
- 1.2 deferred (see PLAN.md note): Vercel Root Directory is project-wide.
- 1.3: code-defined public catalog (option a), not per-visit or cached database reads.

### 5. Required checks
```
$ node scripts/check-boundaries.mjs
PASS   (all rules skipped: apps/ and packages/* do not exist yet)
$ npx depcruise --config .dependency-cruiser.cjs packages   (apps/ does not exist yet: SKIPPED)
✔ no dependency violations found (6 modules, 4 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck
✓ Route types generated successfully   [exit 0]
$ npm test
tests 102 / pass 102 / fail 0
$ DATABASE_URL unset; npx next build
exit 0   (before this change: "Error occurred prerendering page "/" … ECONNREFUSED 127.0.0.1:5432")
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 99 → 102.

### 6. NOT VERIFIED
- The homepage on QA after deploy: compare it with the current QA homepage (same products, prices, order).
- Whether the production database holds products added through the admin screen that the old homepage
  showed. Claude has no database access. Check the admin products page on QA/production.
- The homepage still renders per request (`ƒ /`) because the header reads the sign-in session. It no
  longer writes to the database; making it fully static is not part of this step.

### 7. Risks and surprises
- The homepage on `integration/v1` uses the old names and shows Time Card Manager from $79/month. The live
  slpcc63.com is a separate static build from `release/main-site-oct25` (Sentinel/Cadence/Handoff naming,
  no prices). The two drift until the catalog step in Stage 3. Not changed here.
- `build:public` (the static apex build) exists only on `release/main-site-oct25`.
- Owner note 2026-11-22, target domains: www.slpcc63.com = marketing pages; app.slpcc63.com = sign-in,
  then dashboard. Current state: the apex holds the static release, www is on an older deployment.

### 8. Stop-and-ask items raised
- None new.

### 9. Next PLAN item
2.1 — `packages/identity` (then 2.2 review).

## PLAN 2.1 — Sign-in and customer-account code moved into `packages/identity` (Claude, 2026-11-26)

### 1. In plain language
The 12 files that handle sign-in, password reset, Google sign-in, admin checks and customer profiles
moved from `lib/` into one shared folder, `packages/identity/`. Nothing inside them changed except the
lines that say where other files are. Every page and file that used them now points at the new place.

### 2. Could a customer notice?
No. This is a move. 8 files are byte-identical after the move; the other 4 differ only in import lines.

### 3. What changed
- Moved (git history kept): `auth`, `auth-client`, `auth-password-config`, `auth-provider-config`,
  `auth-recovery`, `auth-recovery-content`, `auth-redirect`, `auth/server`, `authorization`, `customers`,
  `customer-profile-initialization`, `google-sign-in`.
- 27 app/lib/component files: import paths only (`@/lib/x` → `@/packages/identity/x`).
- 6 test files: import/file paths only. In `current-customer-wrapper.test.mts` the stubbed module name
  changed from `@/lib/auth` to `@/packages/identity/auth` so the same stub still applies.
- New `packages/identity/package.json` (name only).
- Not moved: `lib/admin.ts` (hub dashboard counts, not identity); `packages/shared-identity` (has its own test).
No dependencies added.

### 4. Known leftovers (not hidden)
`packages/identity` still imports three app files: `@/lib/db`, `@/lib/email`, `@/lib/deployment`.
`deployment.ts` holds the Sentinel-only `TCM_QA_APP_ORIGIN` (PLAN 2.7). These make the package depend
on the app until db/email/deployment get their own packages.

### 5. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 24 files scanned, 7 rules.   (shared-packages-know-no-products / -no-vendors now
PASS                                          run on packages/identity)
$ npx depcruise --config .dependency-cruiser.cjs packages   (apps/ does not exist: SKIPPED)
✔ no dependency violations found (33 modules, 28 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck
exit 0
$ npm test
tests 102 / pass 102 / fail 0
$ DATABASE_URL unset; npx next build
exit 0
$ npm run build:product-contracts
exit 0 (same as before the move)
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 102 → 102.

### 6. NOT VERIFIED
- Live sign-in, sign-out, password reset and Google sign-in on the PR's Preview (owner click-through).
- PLAN 2.2 review (auth code moved). The diff is import paths only; see section 2.

### 7. Risks and surprises
None found. AGENTS.md §5.3 lists auth code as stop-and-ask: flagged to the owner in the PR.

### 8. Next PLAN item
2.2 review, then 2.3 `packages/billing`.

## PLAN 2.3 (part 1 of 2) — Billing code moved into `packages/billing` (Claude, 2026-11-26)

### 1. In plain language
The three files for plans and products, subscriptions, and Stripe (checkout and billing portal) moved
from `lib/` into `packages/billing/`. Nothing inside them changed except one import line. Every file that
used them now points at the new place. The "one access check" part of 2.3 is a real code change, so it
gets its own PR next.

### 2. Could a customer notice?
No. `products.ts` and `stripe.ts` are byte-identical after the move; `subscriptions.ts` differs only in
one import line (it now imports products from its own package).

### 3. What changed
- Moved (history kept): `lib/subscriptions.ts`, `lib/products.ts`, `lib/stripe.ts` → `packages/billing/`.
- 13 other files: import paths only. One code comment in `lib/catalog-data.ts` updated to the new path.
- New `packages/billing/package.json` (name only). No dependencies added.

### 4. Known leftovers (not hidden)
`packages/billing` still imports `@/lib/db` and `@/lib/deployment` (for the app address used in Stripe
return links), same situation as identity. None of the three files names a product or Square.

### 5. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 30 files scanned, 7 rules.   (shared rules now also cover packages/billing)
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (38 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck
exit 0
$ npm test
tests 102 / pass 102 / fail 0
$ DATABASE_URL unset; npx next build
exit 0
$ npm run build:product-contracts
exit 0
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```

### 6. NOT VERIFIED
- Subscriptions page and admin products page on the PR Preview (owner click-through; use the Preview's
  unique deployment address, not the branch address, until the origin fix lands).
- Stripe checkout: off by design (`BILLING_CHECKOUT_ENABLED` not true), so not exercised.
- PLAN 2.4 review (Stripe code moved). Diff is import paths only.

### 7. Risks and surprises (found this session, not caused by this PR)
- Preview branch addresses (`hosted-saas-git-<branch>…`) fail sign-in with "Invalid origin": only
  `VERCEL_URL` (the unique deployment address) is trusted. Confirmed on `integration/v1` too. Fix proposed
  as a separate auth PR (trust `VERCEL_BRANCH_URL`), pending owner OK.
- Password reset on the PR #7 Preview: request returned 200 with no error logged (so Resend accepted it,
  or the error was swallowed), but the email did not arrive at an iCloud address, junk included. Not yet
  diagnosed: needs the Resend dashboard (delivery status) and a check of the slpcc63.com sending-domain
  DNS records. Affects every email the platform sends, including Sentinel's.

### 8. Next PLAN item
2.3 part 2 — `hasAccess(account, extensionId)`; then 2.4 review.

## Fix — Preview "Preview" links can sign in (Claude, 2026-11-26; owner-approved)

### 1. In plain language
Every Preview has two addresses: a unique one and a branch one (the "Preview" link on pull requests).
Sign-in only trusted the unique one, so the PR link always failed with "Invalid origin". Previews now
also trust their own branch address.

### 2. Could a customer notice?
No. Production and app.slpcc63.com are untouched: the new address is only trusted when Vercel says the
deployment is a Preview, and only if it is a plain `*.vercel.app` host name.

### 3. What changed
- `lib/deployment.ts`: new `getVercelBranchOrigin()` reads Vercel's built-in `VERCEL_BRANCH_URL`; added to
  the trusted-origin list. The main sign-in address (`getBetterAuthOrigin`) is unchanged, so reset-email
  links still use the unique address.
- `tests/auth-preview-origin.test.mts`: 3 new tests (trusted on Preview; never outside Preview; malformed
  values ignored). Existing tests unchanged.

### 4. Required checks
```
$ node scripts/check-boundaries.mjs                         PASS
$ npx depcruise --config .dependency-cruiser.cjs packages   ✔ no dependency violations found
$ bash scripts/check-test-weakening.sh origin/integration/v1  PASS
$ npm run typecheck                                         exit 0
$ npm test                                                  tests 105 / pass 105 / fail 0
$ DATABASE_URL unset; npx next build                        exit 0
```
Test count before → after: 102 → 105.

### 5. NOT VERIFIED
- Sign-in on this PR's branch address (owner check after the Preview builds).
- Google sign-in on Preview branch addresses: Google only accepts redirect addresses registered with it,
  and Previews do not have Google keys anyway. Unchanged by this fix.

### 6. Next
2.3 part 2 — `hasAccess(account, extensionId)`.

## PLAN 2.7 (part 1) — Extension registry (Claude, 2026-11-26; order change owner-approved)

### 1. In plain language
Each product (Cadence, Sentinel) now has one entry listing its facts: ID, catalog ID, settings prefix,
home page and Square permissions. Code that used to say "if Calendar Sync … else Time Card Manager"
now looks the answer up in that entry. Adding a product (Trace, Lens) means adding an entry, not editing
shared code in four places. The shared registry code never names a product or Square; a product lists
the services it connects to by name (`connections: { square: … }`), and products with none (Trace, Lens)
simply leave it out.

### 2. Could a customer notice?
No. I ran the old and new code on the same inputs and got identical answers for: plugin ID per product,
settings prefix, Square setting lookups (including the legacy unprefixed fallback and the cross-product
block), the legacy redirect address, and each product's home page.
```
old: ["square-calendar-sink","square-time-card-manager","CALENDAR_SYNC","TIME_CARD_MANAGER","cal-app","tcm-app","sandbox","","","https://hosted-saas.vercel.app/api/integrations/square/callback","","","/calendar-sink","/time-card-manager","/dashboard"]
new: ["square-calendar-sink","square-time-card-manager","CALENDAR_SYNC","TIME_CARD_MANAGER","cal-app","tcm-app","sandbox","","","https://hosted-saas.vercel.app/api/integrations/square/callback","","","/calendar-sink","/time-card-manager","/dashboard"]
```
Default Square permissions are pinned by a test against the exact old lists.

### 3. What changed
- New `packages/runtime-kit/registry.ts`: entry shape + checks (unique ID/slug/prefix, valid home path,
  any declared connection must list scopes).
- New `lib/extension-registry.ts`: the two entries. Both live in this one app file because a per-product
  file under `products/<id>/` pulled Sentinel's file into Cadence's import graph (the isolation test caught
  it on the first attempt). Each app gets its own registry when Sentinel/Cadence become separate apps.
- `lib/product-runtime.ts`, `lib/square-product-config.ts`, `lib/square.ts`, `lib/public-routing.ts`:
  read the registry instead of hardcoded product branches.
- New `tests/extension-registry.test.mts` (7 tests) + its `package.json` script.
- **Test assertion changed (AGENTS.md §5.2, needs owner approval):** `tests/calendar-sync.test.mts`
  "Square OAuth supports independent product application settings" checked the source text for the old
  hardcoded `pluginId === "square-calendar-sink" … "CALENDAR_SYNC" … "TIME_CARD_MANAGER"`. It now checks
  that the settings prefix comes from the registry; the actual prefix values are checked by the new tests.
  The other five assertions in that test are unchanged.
- First attempt put "Square" in the shared registry; the boundary check failed it. Fixed by making the
  registry provider-neutral (`connections`), not by touching the check.
No dependencies added.

### 4. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 32 files scanned, 7 rules.
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (39 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck
exit 0
$ npm test
tests 112 / pass 112 / fail 0
$ DATABASE_URL unset; npx next build
exit 0
$ npm run build:product-contracts
exit 0
$ (products/time-card-manager) TIME_CARD_MANAGER_DATABASE_URL=<placeholder> npx next build   exit 0
$ (products/calendar-sync) CALENDAR_SYNC_DATABASE_URL=<placeholder> npx next build           exit 0
$ bash scripts/check-isolation.sh sentinel
SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 105 → 112 (npm test also gained the registry suite).

### 5. NOT VERIFIED
- Connecting Square on the PR Preview (Square sandbox apps are owner config; Cadence's QA sandbox app is
  known-missing from the Nov 16 baseline).
- PLAN 2.7 part 2 (`TCM_QA_APP_ORIGIN`, `TCM_QA_HOST`): not done; needs a Vercel setting rename.

### 6. Next
Owner: approve the one assertion change. Then 2.7 part 2 decision, then 2.8 (dashboard reads registry).

## PLAN 2.8 — Dashboard draws product cards it is given (Claude, 2026-11-26; owner chose option A)

### 1. In plain language
The customer dashboard used to call Time Card Manager's code directly and lay out its card itself.
Now each product hands the dashboard a "card" made of plain data (title, status, figures, buttons, an
optional alert), and the dashboard draws whatever cards it receives. Cadence, Trace and Lens can add
cards later without editing the dashboard.

### 2. Could a customer notice?
No. I rendered the old and new dashboard HTML for the same data and compared them:
```
IDENTICAL  appHost=true  no plan  (1749 chars)
IDENTICAL  appHost=true  plan, texting live, next run  (2049 chars)
IDENTICAL  appHost=true  plan, cron missing, alert  (2230 chars)
IDENTICAL  appHost=true  plan, automation off  (2041 chars)
IDENTICAL  appHost=false  no plan  (1753 chars)
IDENTICAL  appHost=false  plan, texting live, next run  (2057 chars)
IDENTICAL  appHost=false  plan, cron missing, alert  (2242 chars)
IDENTICAL  appHost=false  plan, automation off  (2049 chars)
ALL IDENTICAL
```
(One-off script: old JSX copied from `origin/integration/v1`, new JSX from this branch, both rendered
with react-dom/server. Not kept in the repo; the wording is pinned by the new unit tests instead.)

### 3. What changed
- New `packages/runtime-kit/dashboard.ts`: the card contract (no product names).
- New `lib/square-time-card-manager-dashboard-summary.ts` (Sentinel's card, plain function) and
  `lib/square-time-card-manager-dashboard.ts` (loads Sentinel's data and builds the card).
- New `app/app/dashboard/providers.ts`: the list of card providers, the dashboard's only link to products.
- `app/app/dashboard/page.tsx`: draws cards, figures and alerts generically; no Sentinel import.
- New `tests/dashboard-registry.test.mts` (3 tests) + script.
No dependencies added. No tests edited.

### 4. Still as before (on purpose, Stage 3)
The dashboard intro sentence and "Current focus" panel still mention Time Card Manager; there is still
no Cadence card. Found: the catalog lists Calendar Sync as `square-calendar-sync` while subscriptions
and Square installations use `square-calendar-sink`. Not changed (stored data); Stage 3 catalog work.

### 5. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 34 files scanned, 7 rules.
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (40 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck                                   exit 0
$ npm test                                            tests 115 / pass 115 / fail 0
$ DATABASE_URL unset; npx next build                  exit 0
## PLAN 2.7 (part 2) — Sentinel's QA settings move into its registry entry (Claude, 2026-11-26; owner chose A)

### 1. In plain language
qa.tcm.slpcc63.com opens straight into Time Card Manager, controlled by three Sentinel-only settings
(`TCM_QA_HOST`, `TCM_QA_APP_ORIGIN`, `TCM_QA_DATABASE_URL`). Five shared files read them by name. Now
Sentinel's registry entry names them, and shared code asks "is this hostname some product's QA address?"
The setting names did not change, so nothing in Vercel needs to change.

### 2. Could a customer notice?
No (QA only). Old vs new code over 150 combinations of 6 setting sets × 6 hostnames × paths (application
host check, root rewrite, dashboard/sign-in paths, app origin, auth origin, database choice):
```
old: 150 15235 5ff77e4f7fc7f6281e5957e89238bd3fe1a418a5eb0d5dbf85a11aaa87e1589b
new: 150 15235 5ff77e4f7fc7f6281e5957e89238bd3fe1a418a5eb0d5dbf85a11aaa87e1589b
```
(count, size, SHA-256 of all results; identical.)

### 3. What changed
- `packages/runtime-kit/registry.ts`: optional `qa` block naming a product's QA settings.
- `lib/extension-registry.ts`: Sentinel's `qa` entry; lookups `findQaFocusExtension`, `findQaAppOrigin`,
  `findQaDatabaseUrl`.
- `lib/deployment.ts`, `lib/product-host.ts`, `lib/request-routing.ts`, `lib/public-routing.ts`,
  `lib/database-url.ts`: read through the registry. `isTimeCardManagerQaHostname` → `isQaFocusHostname`;
  routing input `timeCardManagerQaHost` → `qaFocusHomePath`.
- **Tests edited (AGENTS.md §5.2, needs owner approval):**
  - `tcm-qa-routing.test.mts`: import renamed to `isQaFocusHostname`; same assertions.
  - `extension-registry.test.mts`, `product-runtime-isolation.test.mts`: routing input field renamed.
  - `auth-product-independence.test.mts`: **tightened**: the TODO that blanked out `TCM_QA_APP_ORIGIN`
    before checking is removed, as the TODO asked once the setting moved.
  - 2 new tests: Sentinel's QA setting names are pinned; five shared files name no QA setting.

### 4. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 32 files scanned, 7 rules.
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (39 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck                                   exit 0
$ npm test                                            tests 114 / pass 114 / fail 0
$ DATABASE_URL unset; npx next build                  exit 0 (middleware included)
$ npm run build:product-contracts                     exit 0
$ product app builds (placeholder DB URL)             time-card-manager exit 0, calendar-sync exit 0
$ bash scripts/check-isolation.sh sentinel            SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 112 → 115.

### 6. NOT VERIFIED
- Live dashboard on the PR Preview with real data (owner click-through: sign in, open Dashboard,
  compare with QA).

### 7. Next
2.7 part 2 (owner chose A: keep `TCM_QA_*` names, move them into Sentinel's registry entry).
Test count before → after: 115 → 117 (after PR #11).

### 5. NOT VERIFIED
- After merge, on QA: https://qa.tcm.slpcc63.com/ should still open Time Card Manager (sign-in first),
  and sign-in should still work there. The middleware reads these settings at run time on Vercel's edge,
  the same way it did before; this is the check that proves it.

## PLAN 2.5 (part 1) — Product names out of the Square connection logic (Claude, 2026-11-27)

### 1. In plain language
The code that stores and deletes Square connections had the two product IDs written into it in three
places: the list of Square-connected products, "the old pre-split connection belongs to Calendar Sync",
and the delete query. Those now come from the registry (Calendar Sync's entry says it owns the old
shared connection). This is groundwork for moving the Square code into its own package, which may not
name products.

### 2. Could a customer notice?
No. Evidence on a real PostgreSQL 16 database (throwaway, local), old vs new delete code, every
combination of 2 products × 4 rows (own row, other product's row, old shared row, another customer's
row) × 2 callers (owner customer, other customer):
```
IDENTICAL (16 cases)
square-calendar-sink      target=cal          as=owner deleted=1 left=33,44,55
square-calendar-sink      target=legacy       as=owner deleted=1 left=22,33,55
square-calendar-sink      target=otherCustCal as=other deleted=1 left=22,33,44
square-time-card-manager  target=tcm          as=owner deleted=1 left=22,44,55
```
(The only deletions: each product its own row, Calendar Sync the old shared row. Sentinel can never
delete the shared row, and the "otherCustCal" line is that customer deleting their own row.)
The existing database test `test:product-mutation-isolation` also ran for real (not skipped): pass 1.

### 3. What changed
- `packages/runtime-kit/registry.ts`: `ownsLegacySharedConnection` on a connection; at most one product
  per provider may claim it (checked).
- `lib/extension-registry.ts`: Calendar Sync claims it; new `squareConnectedProductSlugs`,
  `legacySquareConnectionOwner`.
- `lib/square-plugin-installations.ts`: product list from the registry.
- `lib/square-connections.ts`: legacy fallback checks the registry's owner.
- `lib/square-connection-mutations.ts`: delete query takes the legacy owner as `$4` instead of a
  hardcoded `'square-calendar-sink'`.
- **Test edited (AGENTS.md §5.2, needs owner approval):** `tests/calendar-sync.test.mts` "Calendar
  disconnect deletes only the Calendar Sync connection" pinned the SQL text with the product name; it now
  expects `$2 = $4`. Behavior is covered by the real-database test and 2 new registry tests.
- Not changed: the table-creation SQL still lists both product IDs in CHECK constraints (part 2,
  migrations). Token encryption untouched.

### 4. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 34 files scanned, 7 rules.
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (40 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck                                   exit 0
$ npm test                                            tests 119 / pass 119 / fail 0
$ npm run test:product-mutation-isolation (local PostgreSQL 16)   pass 1 / fail 0 / skipped 0
$ DATABASE_URL unset; npx next build                  exit 0
$ npm run build:product-contracts                     exit 0
$ product app builds (placeholder DB URL)             time-card-manager exit 0, calendar-sync exit 0
$ bash scripts/check-isolation.sh sentinel            SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 117 → 119.

### 5. NOT VERIFIED
- Connecting/disconnecting Square on a Preview (needs Square sandbox apps; Cadence's QA sandbox app is
  still missing).

## PLAN 2.5 (part 2a) — Migration runner and "Run database migrations" button (Claude, 2026-11-27)

### 1. In plain language
Investigation (read-only): no migration system was in use. Nothing applies `supabase/migrations`; the app
creates and alters its own tables while running (13 `ensure…Table` functions + ~40 statements in
`lib/time-card-email-workflow.ts`). 14 tables exist only in that code; 6 exist only in migration files
and no code uses them. The owner chose: plain SQL files, a small runner, and a manual GitHub button.

This PR adds the runner and the button. **There are no migrations in it yet**, so pressing the button
changes nothing. The first migration ("baseline", describing the tables that already exist) comes after
the owner's read-only schema snapshots from Neon.

### 2. Could a customer notice?
No. No app code changed; no database is touched until someone runs the workflow.

### 3. What changed (owner approved adding files under `scripts/` and `.github/`)
- `scripts/migrate-lib.mjs`, `scripts/migrate.mjs` (`npm run db:migrate`): modes `plan` (report only),
  `apply`, `baseline` (record files marked `-- migrate:baseline` as already applied without running them).
  Safety: one run at a time (database lock); each file + its record in one transaction (failure rolls
  back everything); edited-after-applied, missing and out-of-order files stop the run before any change;
  `apply`/`baseline` refuse unless `--confirm-database` matches the connected database's name; the
  connection string is never printed.
- `.github/workflows/migrate.yml`: manual "Run database migrations" (environment qa/production, mode,
  confirm name). Uses GitHub Environments with a `MIGRATION_DATABASE_URL` secret each.
- `db/migrations/README.md`: rules for writing migrations; marks `supabase/migrations/` as historical.
- Tests: `tests/migration-runner.test.mts` (6, in `npm test`); `tests/migration-runner.integration.mts`
  (real database, local only, database must be named `migrate_test`).
No dependencies added (`pg` already present). No tests edited.

### 4. Required checks
```
$ node scripts/check-boundaries.mjs
Boundary check: 34 files scanned, 7 rules.
PASS
$ npx depcruise --config .dependency-cruiser.cjs packages
✔ no dependency violations found (40 modules, 36 dependencies cruised)
$ bash scripts/check-test-weakening.sh origin/integration/v1
PASS: no check-weakening patterns added.
$ npm run typecheck                                   exit 0
$ npm test                                            tests 125 / pass 125 / fail 0
$ npm run test:migration-runner-db (local PostgreSQL 16, migrate_test)   pass 1 / fail 0 / skipped 0
$ DATABASE_URL unset; npx next build                  exit 0
$ node scripts/migrate.mjs (local migrate_test):
  plan                                  → "Up to date." exit 0
  apply --confirm-database production   → "ERROR: Refusing to apply: … does not match … Nothing was changed." exit 1
  apply --confirm-database migrate_test → "Up to date: nothing to do." exit 0
  no MIGRATION_DATABASE_URL             → "ERROR: MIGRATION_DATABASE_URL is not set." exit 1
```

### 5. NOT VERIFIED
- The GitHub workflow itself has not run. Owner setup needed first (see 6).

### 6. Owner setup (once)
1. GitHub → Settings → General → Default branch → `integration/v1` (the "Run workflow" button only
   appears for workflows on the default branch; `main` is stale since Aug 21).
2. GitHub → Settings → Environments → create `qa` and `production`; in each add secret
   `MIGRATION_DATABASE_URL` = that database's Neon **direct** connection string. On `production`, add
   yourself as Required reviewer.
3. First use: Actions → Run database migrations → qa → plan. Expected: "Applied: 0. Pending: 0."

### Addendum (2026-11-29): read-only `snapshot` mode
Added at the owner's request so live database structure can be captured without opening each provider's
console: `node scripts/migrate.mjs snapshot` / workflow mode **snapshot** prints tables, columns,
constraints, indexes and triggers as JSON between `BEGIN SNAPSHOT` / `END SNAPSHOT` markers. Runs in a
`READ ONLY` transaction; reads no rows. Integration test extended: snapshot lists structure only, contains
no row values, and writes inside a read-only transaction fail. `npm run test:migration-runner-db` pass 1;
typecheck exit 0; `npm test` pass.

---

## 2026-12-03: PRs #15–#18 (catch-up entry; the work was reported in each PR, this records it here)

### 1. What changed, in plain language
- **#15 Starting-point migration** (`db/migrations/0001_baseline.sql`, marked baseline): the full structure
  the app builds for itself (29 tables incl. sign-in tables, every key, rule and index), generated from the
  Nov 30 read-only pre-production snapshot.
- **#16 QA and live only** (`vercel.json`): Vercel builds only `integration/v1` (QA) and `main` (live); other
  branches no longer get per-branch previews (owner decision).
- **#17 Production catch-up** (`db/migrations/0002_production_catchup.sql`): upgrades production's
  September-era structure to match 0001. Every statement is guarded (no-op where already matching); one
  transaction; stops with a plain message if a Square row has no customer or data breaks a new rule.
  Leaves the 3 old production tables alone (owner decision).
- **#18 Runner change** (`scripts/migrate-lib.mjs`, protected; owner approved option A): `baseline` mode
  records only the baseline files at the front of the pending list and leaves later files pending for
  `apply`; still refuses if the next pending file is not a baseline file. One integration-test assertion
  replaced with stricter ones (owner informed in the PR).

### 2. Could a customer notice?
No. No app code changed. Databases change only through the "Run database migrations" button.

### 3. Evidence (local PostgreSQL 16; full output in each PR)
- 0001 applied to an empty database → structure identical to pre-production (29 tables).
- 0002 on a copy of production's structure with sample rows → identical to 0001 except column order and the
  3 old tables; row counts unchanged (connections 1→1, installations 2→2, contacts 1→1).
- 0002 on a database already at 0001 → no change. 0002 with a Square row lacking a customer → rolled back,
  nothing recorded.
- Runner: `baseline` then `apply` on a production-structure copy → "left pending for apply: 0002…",
  "recorded without running (baseline): 0001…", then "applied: 0002…".
- `check-boundaries` PASS, `check-test-weakening` PASS, typecheck exit 0, `npm test` no failures, runner
  integration test pass 1.

### 4. Runs on real databases (Dec 3)
- QA (`neondb`): snapshot matched 0001 exactly → `baseline` recorded 0001. 0002 still pending there (no-op).
- Production: read-only snapshot only; structure unchanged since Nov 30. Nothing recorded. Procedure at
  release (each run owner-approved): snapshot → baseline → apply, together with the new code going live.

### 5. NOT VERIFIED / found
- Real production data against 0002's checks (it will stop safely if something is off).
- The production GitHub environment had **no required reviewer**: a read-only snapshot ran without approval
  on Dec 3. Owner asked to add himself (Settings → Environments → production → Required reviewers).

---

## 2026-12-09: QA-only test access (branch `claude/sentinel/qa-test-access`)

Not a PLAN.md step: the owner chose this on Dec 9 ("Admin grant, QA only") so Sentinel can be tested without payment. It touches billing (AGENTS.md §5.3); the owner approved the approach, and this PR is for his review.

### 1. What changed, in everyday words
A new admin page, `/admin/test-access`, lets an admin switch a paid product (today: Sentinel's Operations or Scale plan) on for any signed-in account, with no payment, and remove it again. It works only in QA and on a developer's computer. In production the page answers "not found" and the switch refuses to run. A grant is a normal subscription record marked "complimentary", so Sentinel's existing access check sees it with no other change.

### 2. Could a customer notice anything?
No. Production refuses it, and the page is for admins only.

### 3. Files
- Moved: none
- Edited: `package.json` (`test:test-access` added to `npm test`; new `test:test-access-db`)
- Created: `packages/billing/complimentary-access.ts` (the switch; names no product), `app/app/admin/test-access/page.tsx` + `actions.ts` (admin page), `tests/test-access.test.mts`, `tests/test-access.integration.mts`, `tests/support/*` (same test-only loader as PR #37; identical files)
- Deleted: none

### 4. Protected files or tests touched?
No. `app/app/actions.ts` is untouched, so `tests/assisted-demo-readiness.test.mts` (customer checkout never creates subscriptions without Stripe) still holds: 4/4 pass. The new admin action lives in its own file on purpose.

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS (first run FAILED: a code comment in the billing package named a product; comment fixed, check untouched)
npx depcruise --config .dependency-cruiser.cjs packages -> ✔ no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> exit 0
npm test                                   -> pass 131 fail 0   (was 129; +2 test-access)
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
npm run test:test-access-db (local Postgres 16, migrations 0001-0003) -> # tests 3 # pass 3 # fail 0
```
Local app run (`next dev`, local database, a throwaway admin account):
- Not signed in → 307 to sign-in. Signed in, not admin → 307 to dashboard. Admin → 200.
- Sentinel page before grant: "No active subscription". After "Switch on" (Scale): "Current package | Scale". After "Remove": "No active subscription" again.
- Same app with `VERCEL_ENV=production`, admin signed in → **404**.
Screenshots: project files `claude/sentinel/previews/qa-test-access-granted.png`, `sentinel-after-test-access.png`.

### 6. NOT VERIFIED
- Not run on QA itself yet (needs this merged to `integration/v1`).
- Whether the owner's QA account is in `app_admins` on the QA database. If not, the page sends him to the dashboard.
- Assumes QA runs with `VERCEL_ENV=preview` (it is the Vercel preview build of `integration/v1`, and the Preview-only Resend key works there). If QA were "production", the page would show 404, which fails safe.

### 7. Risks and surprises
- A test grant never expires on its own; remove it from the page when done.
- If someone with a test grant later pays through Stripe, they'd have two active records; the newest wins. QA only.

### 8. Stop-and-ask items raised
Billing: owner approved the approach on Dec 9; merge is his call.

### 9. Next
PLAN 3.1 part 2 (missing-punch workflow tests).

---

## 2026-12-09: PLAN 3.1 part 1, Sentinel characterization tests (branch `claude/sentinel/3.1-characterization-tests`)

### 1. What changed, in everyday words
Added 16 tests that record what Sentinel does today: confirmation requests by email and text, employee replies on the web and by text (including STOP/START/HELP), manager review, the weekly automation and manager reminder, and the missed clock-out alert. Email, texts and Square are replaced by a fake network, so nothing is really sent. The tests run against a throwaway local database built from `db/migrations`. No product code changed.

### 2. Could a customer notice anything?
No. Only test files and one new `npm run` command.

### 3. Files
- Moved: none
- Edited: `package.json` (new script `test:sentinel-characterization-db`; `npm test` unchanged); `PLAN.md` (note on 3.1); `docs/PROGRESS.md` (this report)
- Created: `tests/sentinel-workflow.characterization.integration.mts`; `tests/support/alias-loader.mjs` + `tests/support/register-alias.mjs` (test-only: lets Node load app files that use `@/` paths, `server-only` and type-only imports; compiles them with the project's existing TypeScript, no new dependency)
- Deleted: none

### 4. Protected files or tests touched?
`PLAN.md`: note only (allowed). No existing test changed.

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS (closeout/connector-square rules skipped: folders don't exist yet)
npx depcruise ... packages                 -> ✔ no dependency violations found (38 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> exit 0
npm test                                   -> pass 129 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
TZ=UTC SENTINEL_CHAR_DATABASE_URL=postgres://postgres@127.0.0.1:54329/sentinel_char SENTINEL_CHAR_CONFIRM_DATABASE=sentinel_char npm run test:sentinel-characterization-db
  -> # tests 16  # pass 16  # fail 0   (3 repeat runs: 16/16 each; also 16/16 with TZ=America/New_York)
Negative control: changed the alert subject and disabled the weekly automation's subscription check
  -> not ok 12 (weekly automation: skipped without a Sentinel subscription), not ok 14 (open-punch alert); pass 14 fail 2. Code restored.
Without a database configured -> # tests 16 # skipped 16
```
Test count before → after: `npm test` 129 → 129 (the new tests need a database, like `test:migration-runner-db`).

### 6. NOT VERIFIED
- CI does not run the new tests: the guardrails workflow has no database, and adding one means editing `.github/` (protected, needs owner OK).
- Missing-punch workflow (`lib/time-card-missing-punch-workflow.ts`) is not covered yet: part 2 of 3.1.
- Text message wording is only partly pinned here (starts with the company name, carries the link, mentions STOP). Exact wording is covered by `tests/time-card-response-parser.test.mts`.

### 7. Risks and surprises (recorded as-is by the tests, not fixed)
- The missed clock-out alert email to managers still contains developer text: "This is the first event-shaped Time Card Manager email path…". Customer-facing.
- The plain-text version of that alert loses its blank lines (they are filtered out by accident).
- Replies by text only count for missing-punch requests. A text reply to a weekly request gets "no open request", with no reply to the employee.
- The weekly manager reminder still runs for a customer whose subscription has lapsed (it finds nothing to send, so no email goes out).

### 8. Stop-and-ask items raised
None for this PR. The surprises in 7 change what customers see, so fixing them needs the owner's OK.

### 9. Next PLAN item
3.1 part 2 (missing-punch workflow). Separately, owner-approved Dec 9: a QA-only admin switch to turn Sentinel on without payment.

### Addendum (same day): part 2, missing-punch workflow
Added `tests/sentinel-missing-punch.characterization.integration.mts` (10 tests) to the same PR and the same `npm run test:sentinel-characterization-db` (now 26 tests: 26 pass, 0 fail; with no database: 26 skipped). Covers same-day detection from the Square schedule, employee email and text, text replies, automatic approval, Square write-back, the weekly digest and manager summary. Repeat runs: 10/10 under TZ=UTC twice and TZ=America/New_York. Negative control: removed the subscription check in detection → `not ok 4`, pass 9 fail 1; code restored.

**Bugs found (recorded as-is, not fixed; the missing-punch workflow is off in production, `TIME_CARD_MISSING_PUNCH_LIVE`):**
1. An employee answering a missing-punch request on the web form gets an error and nothing is saved. A shift date read from the database is turned into text like "Wed Dec 02", which the database rejects.
2. With "worked time is applied automatically" and Square writes on, a text reply "B + times" crashes after the request is already marked approved. Square is never updated, and the request drops out of the manager's review list. A Twilio retry is ignored as a duplicate, so the correction is lost.
3. The weekly digest page gets its period as "Mon Nov 30" / "Sun Dec 06" instead of dates (same cause).
4. Minor wording: the plain-text digest email says "1 unresolved time punches", and the manager summary says "1 employee still have".
Fix for 1–3 is one small change (read the date as text). It changes behavior, so it goes in its own PR after the owner's OK.

---

## 2026-12-09: Fix Sentinel date reading (branch `claude/sentinel/missing-punch-date-fix`)

**Waiting on the owner's OK** (decision card in the Sentinel thread, Dec 9). This changes behavior, and it edits test expectations from PR #37 that recorded the bugs. Built on top of PR #37 (base branch `claude/sentinel/3.1-characterization-tests`). Merge #37 first; this PR then retargets to `integration/v1`.

### 1. What changed, in everyday words
Postgres hands back calendar dates as JavaScript dates, and the code turned them into text like "Wed Dec 02" instead of "2026-12-02". A new helper `dateColumnToText` returns the real date, and the 11 places that used the broken conversion now use it. Results:
- Employees can answer a missed-punch request on the web form. Before, they got an error and nothing was saved.
- With automatic approval and Square updates on, a text reply with times now updates Square. Before, it crashed, never reached Square, and dropped off the manager's list.
- The weekly review page, the manager's inbox, the CSV export data and the reminder email subject show real dates. Before, they showed "Mon Nov 30" (found while fixing; same cause, so included).

### 2. Could a customer notice anything?
Yes, for the better: the fixes above. No wording changed.

### 3. Files
- Created: `lib/time-card-date-column.ts`, `tests/time-card-date-column.test.mts`
- Edited: `lib/time-card-email-workflow.ts` (8 spots), `lib/time-card-missing-punch-workflow.ts` (3 spots); `package.json` (date test added to `npm test`)
- Tests edited (from PR #37): the 3 "BUG recorded as-is" expectations now expect the correct result, and the two Square write-back tests are restored to the full success path. One new test: manager inbox, reminder email and reported date show real dates.

### 4. Protected files or tests touched?
Tests: yes, as listed in 3. All are PR #37's own new tests (not yet merged), changed from "records the bug" to "expects the fix". OWNER APPROVAL: pending (decision card).

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> ✔ no dependency violations found (38 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> exit 0
npm test                                   -> pass 132 fail 0  (129 + 3 date-helper tests)
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
npm run test:sentinel-characterization-db  -> # tests 28 # pass 28 # fail 0   (TZ=UTC, America/New_York, Pacific/Auckland: 28/28 each)
Before the fix, the new inbox test failed: expected '2026-11-30', actual 'Mon Nov 30'.
Date helper tests under TZ=UTC, America/Los_Angeles, Asia/Tokyo: 3/3 each.
```

### 6. NOT VERIFIED
- Not run on QA (needs merge). Real Square sandbox write-back not tried; faked here.
- The manager review page and CSV download were not opened in a browser; their data functions are tested.

### 7. Risks and surprises
- Text replies were already storing the right date (they pass the value straight back to the database); only places that turned it into text were broken.

### 8. Stop-and-ask items raised
Behavior change and test edits: owner decision pending.

### 9. Next
Missed clock-out alert email still contains developer wording (asked the owner separately).

## Report: App UX step 1 — Doxle shell (owner request Dec 12, not a PLAN.md item)

### 1. What changed, in everyday words
The signed-in app now looks like Doxle: Doxle logo and colours (same as www.doxleapps.com), light or dark to match your device, a short header (Dashboard, Cadence, Sentinel, Subscriptions, Account, plus an Admin group only you see) and a footer. The sign-in page lost its developer notes and now opens on "Sign in". Browser tabs read "Dashboard · Doxle" and so on.

### 2. Could a customer notice anything?
Yes: new look, header, footer and sign-in wording. No page address, button action, email, text message or billing changed. The pages tied to the approved Twilio campaign (/privacy, /terms, /time-card-manager/sms-consent on the app, and the employee /time-card-response and /time-card-digest pages) keep their current header and look; the employee pages only get the Doxle tab title and icon.

### 3. Files
- Created: app/app/layout.tsx (tab titles, icon, noindex), components/doxle/app-footer.tsx, components/doxle/app-nav-link.tsx, lib/doxle-brand.ts, Doxle logo/favicon/product icons copied from the marketing branch (product icons are for step 2).
- Edited: components/site-header.tsx (new Doxle header; old headers kept unchanged for campaign pages), app/globals.css (Doxle theme added at the end, applied only where the Doxle header is), app/app/sign-in/page.tsx (customer copy), components/auth/auth-form.tsx (opens on Sign in, new placeholder and helper text; no sign-in logic changed), dashboard/account/subscriptions/admin/reset-password pages (footer + tab title only), time-card-response and time-card-digest pages (one word: keep the old header).
- Moved / Deleted: none.

### 4. Protected files or tests touched?
No. Note for AGENTS.md §5: components/auth/auth-form.tsx is in the auth area; only its default tab, button order and wording changed. OWNER APPROVAL: pending (merging this PR is the approval).

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> ✔ no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ Route types generated successfully, tsc exit 0
npm test                                   -> 18 suites, pass 134 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 134 → 134.

### 6. NOT VERIFIED
- Not seen on QA yet (needs merge). Checked on a local copy with an empty database: sign-in, dashboard, Sentinel, Cadence, account pages, desktop and phone, light and dark (screenshots in project files claude/app-ux/screens/after-step1-*).
- `next build` not run locally.
- Google sign-in button not shown locally (no Google keys); its markup is unchanged.
- Older browsers without CSS `:has()` (Safari < 15.4, Firefox < 121) keep the old colours; layout still works.

### 7. Risks and surprises
- Cadence has no card on the dashboard at all (only Sentinel has a dashboard provider). Step 2.
- Product pages (Cadence, Sentinel) still show old names and internal notes in their content; header/colours already change. Step 3.

### 8. Stop-and-ask items raised
Auth-form wording (above).

### 9. Next
Step 2: dashboard cards for Cadence and Sentinel.

## Report: App UX step 2 — dashboard cards (owner approved the 4-step plan, Dec 15)

### 1. What changed, in everyday words
The dashboard now opens with "Welcome, <first name>" and shows one card per Square extension, each with its Doxle icon, a status, a few figures and the next step. Cadence gets a dashboard card for the first time (before, only Sentinel was on the dashboard). The internal notes ("Current focus", Customer ID, "source of truth") are gone from the dashboard.

### 2. Could a customer notice anything?
Yes: the dashboard layout and the new Cadence card; the Square connect success/failure messages are reworded. No addresses, emails, texts, billing or product behaviour changed. The Sentinel card's own wording is unchanged here (step 3).

### 3. Files
- Created: lib/cadence-dashboard-summary.ts (builds the Cadence card from plain facts), lib/cadence-dashboard.ts (reads those facts: two read-only database queries, no tokens, no Square calls), tests/cadence-dashboard-card.test.mts (4 tests).
- Edited: app/app/dashboard/page.tsx (layout), app/app/dashboard/providers.ts (adds the Cadence provider; comment no longer names other products), app/globals.css (dashboard styles), package.json (adds the new test to `npm test`).
- Moved / Deleted: none.

### 4. Protected files or tests touched?
No existing test edited. One new test file added.

## Report: App UX step 3 — Cadence and Sentinel names and wording (owner approved the 4-step plan, Dec 15)

### 1. What changed, in everyday words
The Cadence and Sentinel pages now use those names instead of "Calendar Sync" and "Time Card Manager", and the internal notes ("M4 status", "event-shaped email", "Resend setup", "phase 1") are replaced with plain customer wording. Plans show as "Sentinel: Operations" and "Sentinel: Scale". Error messages about connecting Square now say what happened and what to do. Cadence and Sentinel pages get the Doxle footer and tab titles.

### 2. Could a customer notice anything?
Yes, wording only. Page addresses, buttons' actions, prices, Stripe price keys and product ids (slugs) are unchanged.
- The product's display name in the database changes from "Square Time Card Manager" to "Sentinel" (and the Cadence draft from "Square Calendar Sync" to "Cadence") the next time anyone opens the dashboard, because the catalog seed updates rows by slug. Plan names (Operations, Scale) are unchanged, so no duplicate plans.
- Cadence's employee "add your work schedule" page now says Doxle instead of SLPCC63 (it is not one of the Twilio campaign pages).
- NOT changed: emails and texts (Sentinel's emails and test email still say "Time Card Manager", Cadence's emails still mention SLPCC63); the Twilio campaign pages; the employee time-card response pages.

### 3. Files
- Edited (text only): app/app/time-card-manager/page.tsx, app/app/time-card-manager/responses/page.tsx, app/app/calendar-sink/manager-page.tsx, app/app/calendar-sink/page.tsx (tab title), app/app/calendar-sink/subscribe/[token]/page.tsx, app/app/admin/products/page.tsx (a placeholder), lib/catalog-data.ts (product title and plan descriptions), lib/square-time-card-manager-dashboard-summary.ts (Sentinel's dashboard card wording).
- Tests edited: tests/dashboard-registry.test.mts and tests/calendar-sync.test.mts (see 4).
- Created / Moved / Deleted: none.

### 4. Protected files or tests touched?
Tests: yes. Two existing tests pinned the old wording, so their expected text is updated to the new wording (same checks, new words):
- tests/dashboard-registry.test.mts: Sentinel card title, description, status label and button labels.
- tests/calendar-sync.test.mts: the employee page's "no account needed" sentence now expects Doxle, and a new check that SLPCC63 is gone from that page.
OWNER APPROVAL: pending (merging this PR is the approval).

## Report: App UX step 4 — Account and Subscriptions pages (owner approved the 4-step plan, Dec 15)

### 1. What changed, in everyday words
The Account and Subscriptions pages now speak to customers instead of describing the build ("first editable customer settings screen", "backlog offerings", "Stripe lookup key"). While online checkout is off, each plan shows an "Ask for this plan" button that opens an email to support@doxleapps.com, instead of two greyed-out "Checkout unavailable" buttons. Prices read "$79 a month". The Account page explains how to change the sign-in email and keeps the account ID, labelled "for support".

### 2. Could a customer notice anything?
Yes, wording and the "Ask for this plan" email button (only shown while online checkout is off). Checkout, the Stripe billing portal, prices and plan rules are unchanged; when Stripe is switched on, the normal Subscribe buttons show exactly as before.

### 3. Files
- Edited: app/app/subscriptions/page.tsx (text, the email button when checkout is off, sentence-case status labels), app/app/account/page.tsx (text, side panel), app/globals.css (link and price-label styles).
- Created / Moved / Deleted: none.

### 4. Protected files or tests touched?
No.

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> ✔ no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ Route types generated successfully, tsc exit 0
npm test                                   -> pass 138 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 134 → 138.

### 6. NOT VERIFIED
- Not seen on QA yet (needs merge). Checked on a local copy: not connected, and connected with 2 live + 1 paused calendars (screenshots in project files claude/app-ux/screens/after-step2-*).
- Cadence's "connected" figure only checks that a Square connection is saved; it doesn't check the connection still works (the Cadence page does that).

### 7. Risks and surprises
- The Cadence card reads Cadence's tables directly from a new small file; the Cadence thread should know (flagged there).

npm test                                   -> pass 134 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 134 → 134.

### 6. NOT VERIFIED
- Not seen on QA yet. Checked on a local copy with no plan and checkout off (screenshot in project files claude/app-ux/screens/after-step4-subscriptions-account.png). The "has a plan" and "checkout on" versions were checked by reading the code only.
- Plan titles in the screenshot still say "Square Time Card Manager" because step 3 (PR #42) isn't merged on this branch.

### 7. Risks and surprises
- Subscriptions touches the billing page; no billing code (packages/billing, actions) changed.

### 8. Stop-and-ask items raised
None.

### 9. Next
Step 3: Cadence and Sentinel names and wording on their own pages (includes updating the Sentinel card's pinned test wording).

npm test                                   -> pass 134 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```
Test count before → after: 134 → 134 (one assertion added inside an existing test).

### 6. NOT VERIFIED
- Not seen on QA yet. Checked on a local copy with an empty database (screenshots in project files claude/app-ux/screens/after-step3-*). Pages that only show with a Sentinel plan or a connected Square were checked by reading the code, not on screen.
- The QA database rename of the product title happens on the first dashboard visit after deploy; not observed on QA.

### 7. Risks and surprises
- Open PR #36 (Cadence characterization tests) pins Cadence email and feed text that says SLPCC63; this PR deliberately does not touch those.
- Emails and texts still use the old names: separate work (brand findings P7, and the texts wait for the new Twilio campaign).

### 8. Stop-and-ask items raised
Test wording updates (above).

### 9. Next
Step 4: Account and Subscriptions pages clean-up.

Plan complete after this. Possible follow-ups for the owner to choose: Cadence/Sentinel addresses (/app/cadence, /app/sentinel with redirects), emails in Doxle branding (brand findings P7).

## 2026-12-15: App redesign PR 1 of 5: navigation, account menu, page header, form layout (App UX lane)

### 1. What changed (plain language)
- The top bar now holds only Dashboard, Cadence and Sentinel. Account, Subscriptions, the admin pages and Sign out moved into a menu under the business name on the right. On phones they sit at the bottom of the one Menu.
- New shared page header (product icon, title, status, main button) used on Account, Subscriptions, Cadence and both Sentinel pages.
- Account page: business details as a one-column form with labels above fields, and sign-in/support facts beside it.
- Subscriptions page: "Your plans" in one panel, then "Plans you can add" as cards side by side. No billing code changed.
- Sentinel: the duplicate "Open confirmation inbox" box is replaced by an "Open inbox" button in the header. The rest of the Sentinel and Cadence pages is rebuilt in PRs 2 to 4.

Owner approved this plan Dec 15 (decision card, "Approve, build in order"). Plan: project file claude/app-ux/app-redesign-plan.md.

### 2. Could a customer notice? Yes: layout and navigation of the signed-in app. No URLs, emails, texts, billing or data changed. Campaign pages (time-card-response, time-card-digest, /privacy, /terms, SMS consent) untouched.

### 3. Files
components/site-header.tsx, components/doxle/account-menu.tsx (new), components/doxle/page-header.tsx (new), app/app/account/page.tsx, app/app/subscriptions/page.tsx, app/app/calendar-sink/manager-page.tsx, app/app/time-card-manager/page.tsx, app/app/time-card-manager/responses/page.tsx, app/globals.css. No dependencies added. No tests edited.

### 4. Checks
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh       -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ (tsc --noEmit, no errors)
npm test                                   -> pass 138 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```

### 5. NOT VERIFIED
- Not seen on QA yet. Screenshots from a local copy (Chrome, desktop and phone, light and dark): project files claude/app-ux/screens/pr1-*.
- Safari not checked (no Safari in the sandbox).
- The business name in the menu comes from Account > Business name; if empty it falls back to the person's name, then email.

### 6. Risks and surprises
- Subscriptions shows the Sentinel sender as notifications@slpcc63.com (old domain). Email sender is Platform's area; not changed here.
- PR 44 (checkbox/date fixes) also appends to app/globals.css and this file; whichever merges second needs the base merged in.

### 7. Next
PR 2: Sentinel tabs (Inbox, Team, Schedule & rules, Reports, Settings).
## 2026-12-09: PLAN 4.1, Cadence characterization tests (Cadence lane, Claude)

### 1. What changed, in plain language
Added tests that record exactly what Cadence's calendar feed produces today (a byte-for-byte recorded
calendar file), plus its feed window, access rules, caching, reply-to order and invitation wording. They
exist so the later Phase 4 moves can prove nothing changed. No product code changed.

### 2. Could a customer notice?
No. Only new test files and one new line in the `npm test` list.

### 3. Files
- Created: `tests/cadence-characterization.test.mts`, `tests/fixtures/cadence/characterization-input.ts`,
  `tests/fixtures/cadence/characterization.ics` (generated from current code, reviewed by eye).
- Edited: `package.json` (`test:cadence-characterization`, added to `npm test`).

### 4. Protected files or tests touched?
No. No existing test edited.

### 5. Evidence
- New file: 13 pass, 0 fail. Negative controls (each reverted): changing the coworker joiner → 2 fail;
  fold width 73→74 → 1 fail; feed window 62→60 days → 1 fail.
- `check-boundaries` PASS; depcruise packages: no violations; `check-test-weakening` PASS; typecheck exit 0;
  `npm test` 142 pass, 0 fail; `check-isolation.sh cadence` SKIPPED (apps/cadence does not exist yet).

### 6. Found, not changed
- An overlapping coworker missing from Square's team-member list shows as a raw id (e.g. "TM_…") in the
  employee's calendar title, and a blank job title shows as the job id. Recorded as today's behavior.
- Fallback reply-to is still support@slpcc63.com (gap G3 in claude/cadence/cadence-audit-2026-12-09.md).

## Report: App UX fix — checkboxes and date/time fields (owner reported Dec 15)

### 1. What changed, in everyday words
Tick boxes on the Sentinel pages showed as a lone box on one line with their words on the next, so they looked like unlabelled controls; now the box and its words sit side by side. Date and time fields get the same look and height as the other fields, including on iPhone and iPad Safari, which otherwise draws its own white, empty-looking box. The sample missed clock-out form now starts with today's date filled in.

### 2. Could a customer notice anything?
Yes, those controls look right. Nothing else changes.

### 3. Files
- Edited: app/globals.css (form control styles, only on pages with the Doxle header), app/app/time-card-manager/page.tsx (sample shift date defaults to today).

### 4. Protected files or tests touched?
No.

### 5. Command output
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> ✔ no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh origin/integration/v1 -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ Route types generated successfully
npm test                                   -> pass 138 fail 0
```
Also checked every app page for form fields with no label (script listing inputs with no label): none found.

### 6. NOT VERIFIED
- Safari (iPhone, iPad, Mac) not tested: this sandbox can only run Chrome. The date-field fix is the standard one for Safari's white date box; please check on your device after merge.

### 7. Risks and surprises
The real problem Shannon raised is page layout and flow; that redesign is planned separately (claude/app-ux/app-redesign-plan.md) and waits for his approval.

### 8. Stop-and-ask items raised
None.

## 2026-12-15: App redesign PR 2 of 5: Sentinel in tabs (App UX lane)

### 1. What changed (plain language)
Sentinel's two crowded pages are now one page with tabs: **Inbox** (answers waiting for you, with Approve/Reject; who you're waiting on, with Send reminder), **Team** (one row per person: email, status, send a request), **Schedule & rules** (when Sentinel checks Square, and what it does when a punch is missing, as on/off switches), **Reports** (filters, results table, CSV, activity log) and **Settings** (Square connection, email sender, plan, and folded "Testing tools").
Developer wording is gone ("staged for testing", "each employee period is claimed once"). Banners explain what's missing (no plan, Square not connected). Every field has a visible label.

### 2. Could a customer notice? Yes, the Sentinel layout. Same addresses: /time-card-manager and /time-card-manager/responses both show the tabbed page (?tab= picks the tab). Every form posts to the same action with the same field names and returns to the same address as before, so no email, text, Square or billing behavior changed. Visiting /time-card-manager now also loads (and, as /responses already did, creates if missing) the missing-punch settings row.

### 3. Files
New: app/app/time-card-manager/sentinel-view.tsx, sentinel-tabs.ts, sentinel-messages.tsx, tests/sentinel-tabs.test.mts (new test, 4 cases; package.json gets test:sentinel-tabs). Rewritten: app/app/time-card-manager/page.tsx and responses/page.tsx (thin wrappers). app/globals.css. No existing tests edited. No dependencies added.
Includes PR 44 and PR 45 (merged into this branch); merge those first.

### 4. Checks
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh       -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ (no errors)
npm test                                   -> pass 142 fail 0   (138 + 4 new)
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```
Local click-through (Playwright, sample data): saving an employee email lands on Team with "Employee email saved."; Reject lands on Inbox with "Rejected and added to the record."; Reports filter for "Sam" shows 2 matching.

### 5. NOT VERIFIED
- Not on QA yet. Local copy only, with made-up team and requests; Square not connected locally, so the "connected" states were checked by reading code.
- Safari not checked. "Save rules" (with its confirm dialog) not clicked through.

### 6. Next
PR 3: Sentinel setup checklist for new customers.

## 2026-12-15: App redesign PR 3 of 5: Sentinel setup checklist (App UX lane)

### 1. What changed (plain language)
Until Sentinel is set up, the Inbox tab opens with "Get Sentinel running": 1 Choose a plan, 2 Connect Square, 3 Add your team's emails, 4 Choose when Sentinel checks, 5 Send yourself a test (optional). Done steps get a green tick, the next step is highlighted with the main button, and the header shows "Setup 2 of 4". Once steps 1 to 4 are done the checklist disappears. Each button goes to the place that does the step (plans, Square connect, Team tab, Schedule & rules tab, Settings tab). Phone: the three inbox counts sit in one row.

### 2. Could a customer notice? Yes, on the Sentinel page only. Nothing new is stored; progress is worked out from what the account already has. The test-email step can't be ticked because the app doesn't record test emails, so it's marked optional.

### 3. Files
New: app/app/time-card-manager/sentinel-setup.ts, tests/sentinel-setup.test.mts (4 cases; package.json gets test:sentinel-setup). Changed: sentinel-view.tsx, app/globals.css. No existing tests edited. Stacked on PR 46.

### 4. Checks
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh       -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ (no errors)
npm test                                   -> pass 146 fail 0   (142 + 4 new)
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```

### 5. NOT VERIFIED
Not on QA. Local copy only (plan active, Square not connected, 4 of 5 people with email). The "all done" state was checked by the unit test, not on screen.

### 6. Next
PR 4: Cadence team table.

## 2026-12-15: App redesign PR 4 of 5: Cadence team table (App UX lane)

### 1. What changed (plain language)
The Cadence page is now one team list instead of a long stack of boxes. Each person gets a row with a status (Live, Email failed, Needs email, Link not sent, Paused, No calendar) and the one action that fits: Copy link, Resend email, Resume, or Create and email. Everything else (setup page, Apple Calendar, pause, replace link, delete, ICS address) sits under "More". Up top: one "Add calendars" button, a yellow note only when something needs you, and counts (live, no calendar yet, paused). "Add calendars for everyone at once" and "Square connection / Disconnect" are below the list. The "Email distribution is available" box and the empty "step 1 / step 2" cards are gone.

### 2. Could a customer notice? Yes, the Cadence manager page. Every button posts to the same action with the same fields as before. The per-person "Create" button sends distributionMode=email if Square has their email, otherwise manual (the old form let you choose; the bulk form still does). No email, feed, Square or data behavior changed. Employee subscribe pages untouched.

### 3. Files
New: app/app/calendar-sink/cadence-view.tsx. Changed: app/app/calendar-sink/manager-page.tsx (loads data, renders the view), app/globals.css. No tests edited. Stacked on PR 47.

### 4. Checks
```
node scripts/check-boundaries.mjs          -> PASS
npx depcruise ... packages                 -> no dependency violations found (39 modules, 34 dependencies cruised)
bash scripts/check-test-weakening.sh       -> PASS: no check-weakening patterns added.
npm run typecheck                          -> ✓ (no errors)
npm test                                   -> pass 146 fail 0
bash scripts/check-isolation.sh sentinel   -> SKIPPED: apps/sentinel does not exist yet.
```

### 5. NOT VERIFIED
- Square isn't connected locally, so the connected screenshots come from a throwaway local page that feeds made-up people into the same view (not committed). The real page was checked in its "not connected" state only.
- No button was clicked through against Square. Not on QA. Safari not checked.

### 6. Next
PR 5: Dashboard "Needs your attention".
