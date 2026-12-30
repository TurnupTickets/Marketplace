# Missing asset files must return 404, not cached HTML: implementation plan

Change-id: `CXzYNzaO-wywalilo-cala-strone-po-wdrozeniu-ze-str`

## Context

After the deploy of the "back to top" arrow (#16, `a956a20`), the whole page went down with `Failed to load module script … MIME type of "text/html"`. The card also links a failed i18n check.

**Goal:** a missing build file must never be answered with `index.html`, and that wrong answer must never be cached.

## Developer actions first (cannot be done from the container)

The code fix only takes effect once deployed. If the site is still down:

1. In Cloudflare Workers Builds, check that the build and deploy of `a956a20` finished correctly.
2. In DevTools → Network, find the `.js` URL that returns `text/html` and note its `Cache-Control`. This is what confirms or rules out the cause below.
3. Hard-reload (Ctrl+F5). If that fixes it, the browser had cached the bad response. Purge the Cloudflare cache if the zone has its own cache rules.
4. A rollback is possible, but it does not clear browser caches. A browser holding HTML under an old file name would stay broken for that file.

## Current State Analysis

- **Deploy:** static SPA on Cloudflare Workers Static Assets. `wrangler.jsonc` sets `not_found_handling: "single-page-application"`, so a missing `/assets/x.js` gets `index.html` with status 200 and `text/html`. That produces exactly this error.
- **Caching makes it stick:** `public/_headers` gives `/assets/*` `max-age=31536000, immutable`. The rule matches the request path, so the HTML fallback is expected to be cached for a year under the JS file name. To be confirmed by the local check.
- **Where to fix it:** `worker/index.ts` passes everything except `/sitemap.xml` to `env.ASSETS.fetch`. With `compatibility_date: 2026-10-01`, a non-navigation request that matches no file should reach the Worker. Existing files are served without it. Also to be confirmed locally.
- **#16 itself:** a button, a pure helper, an anchor id and no dependencies. Nothing in it could produce a MIME error. The deploy (new hashed file names) is the more likely trigger.
- **Stale tabs:** lazy route chunks are already covered. TanStack Router's `lazyRouteComponent` reloads once when a module import fails.
- **i18n check (run 52736761970):** a separate problem. The step "Check fixture is up to date" failed, and #16 adds a new key, `t("Wróć na górę")`, so the CMS fixture is very likely stale (inferred: the log host is blocked). This workflow does not deploy, and `t()` falls back to the Polish text.

**The root cause is not verified.** Neither the live site nor the Cloudflare build log was seen. The fix closes a real gap that produces this exact error, but it does not explain why a file was missing.

## Assumptions

- The affected environment is beta (branch `dev`), although the triage says "production". The fix is the same for both.
- "Wdrożenie ze strzałką" means the deploy of #16.
- Rollback and cache purge are the developer's actions.
- The i18n fixture is fixed in `TurnupTickets/NewCms`, outside this repo.

## Desired End State

A request for a non-existent `/assets/*` file returns `404` with `Cache-Control: no-store`. Existing assets keep the immutable cache, and client-side routes such as `/wydarzenia/...` still get `index.html`.

## What We're NOT Doing

- No move to SSR, and no `run_worker_first` for `/assets/*`, which would count every asset against the 100k requests/day limit.
- No renaming of the assets directory to force new URLs.
- No own `vite:preloadError` handler.
- No changes to the i18n workflow, and no removal of the new translation key to make the check pass.

## Phase 1: 404 for missing assets

### Changes Required

#### 1. Worker

**File**: `worker/index.ts`

**Intent**: Stop the SPA fallback from answering for build files.

**Contract**:
- Applies to GET/HEAD requests whose path starts with `/assets/`.
- Call `env.ASSETS.fetch` without the conditional headers, so a cached bad copy cannot be revalidated with a 304.
- If the response is `text/html`, return a `404` (`text/plain`, `Cache-Control: no-store`). Otherwise pass it through.
- All other paths behave as before. Update the file's header comment.

#### 2. Tests

**Files**: `worker/index.test.ts` (new), `vitest.config.ts`, `tsconfig.json`

**Intent**: Test the Worker with a fake `ASSETS`. Add `worker/**` to the test and type-check includes.

**Contract**, the cases to cover: missing asset (HTML fallback) → 404 with `no-store`; existing JS → passed through; HEAD behaves like GET; conditional headers are not forwarded; a non-asset route still gets the HTML.

#### 3. Changelog

**File**: `CHANGELOG.md`

**Intent**: Add a `Fixed` entry under `[Unreleased]`.

### Success Criteria

#### Automated Verification:

- Quality gates pass after `npm ci`: `npx tsc --noEmit && npm run lint && npm test && npm run build`
- New Worker tests fail without the fix and pass with it
- Local `wrangler dev` check: missing asset → 404 with `no-store`; existing asset → 200, JavaScript, immutable; `/wydarzenia/x` navigation → 200 HTML

#### Manual Verification:

- After the beta deploy, a made-up `/assets/x.js` URL returns 404 and the home page loads
- The i18n check passes after the fixture is updated in NewCms

## Testing Strategy

- **Unit:** the cases listed above.
- **Local end-to-end:** build with `VITE_API_URL=""` (mock mode), serve with `npx wrangler dev` on localhost, probe with `curl`. Never request `/sitemap.xml`, which proxies to the real backend. Before the fix, record the current response for a missing asset.
- If that check shows the Worker is not invoked for missing assets, or `wrangler` cannot run, report it rather than switch to `run_worker_first`.

## Risks

- **Production, personal data, payments, schema and API contracts:** none touched. No requests to live hosts.
- **Worker breaks asset serving:** existing files do not pass through it; unit tests plus the local check cover it.
- **Free-plan limits:** only missing files invoke the new branch.
- **Browsers that already cached the bad response:** this fix cannot repair them. They need a hard reload, or a new build in which that file name changes.
- **`dev` → `main`:** the i18n check runs on pushes to `main`, so it will fail there until the fixture is updated (`npm run i18n:keys`, then commit in NewCms).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands.

### Phase 1: 404 for missing assets

#### Automated

- [x] 1.1 Quality gates pass after `npm ci` — d437a9f
- [x] 1.2 New Worker tests fail without the fix and pass with it — d437a9f
- [x] 1.3 Local `wrangler dev` check of missing asset, existing asset and SPA route — d437a9f

#### Manual

- [ ] 1.4 Beta: made-up asset URL returns 404 and the home page loads
- [ ] 1.5 i18n check passes after the NewCms fixture update
