---
change_id: CXzYNzaO-wywalilo-cala-strone-po-wdrozeniu-ze-str
title: Brakujące pliki assetów zwracają 404, nie zapisany w cache HTML
status: implementing
created: 2026-12-30
updated: 2026-12-30
archived_at: null
---

## Notes

Karta: „Wywaliło całą stronę po wdrożeniu ze strzałką: Failed to load module script … MIME type of "text/html"”. Karta wspomina też błąd i18n check.

## Deviation from the approved plan (not yet approved by the developer)

The plan's assumption was wrong: with `run_worker_first` as a list, Cloudflare applies the SPA fallback itself and never calls the Worker for a missing `/assets/*` file (`cloudflare/workers-sdk`, `asset-worker/src/handler.ts`, `canFetch`). The developer was asked to choose a routing option; the run was resumed without a choice, so the agent's recommendation was applied: **remove `run_worker_first`**. Alternative: add `/assets/*` to the list (every asset request then counts toward the 100k/day limit).

## Local `wrangler dev` results (4.177.0)

| Request | Old routing | New routing |
|---|---|---|
| missing `/assets/*.js` (`Sec-Fetch-Mode: cors`) | 200 `text/html`, immutable | 404, `no-store` |
| existing asset | not checked | 200 JavaScript, immutable |
| `/wydarzenia/x`, with and without `navigate` | not checked | 200 HTML |

Not run (read from source only): navigation to a missing asset URL, and `/sitemap.xml` with and without `navigate`.
