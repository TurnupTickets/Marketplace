# Turnup Marketplace

Ticket marketplace storefront (TanStack Start + React), deployed as a static SPA on Cloudflare Workers.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Backend API

Set `VITE_API_URL` to the TurnupCms backend's **bare origin** — e.g.
`http://localhost:8080` for local Sail, with no `/api` suffix and no
version segment. `api/v1`, `api/marketplace/v1`, and `sanctum/csrf-cookie`
are three siblings off that origin, not nested under one shared prefix
(`src/lib/api/client.ts` derives all three from it). Leave it unset to run
against the built-in mock data instead of a real backend.

## Error monitoring (Sentry)

Browser-only Sentry (`src/lib/sentry.ts`); app code logs through
`src/lib/logger.ts`. Only real errors become issues (5xx, network, crashes) —
expected 4xx API responses are breadcrumbs. See `.env.example` for every var.

- Runtime: `VITE_SENTRY_ENVIRONMENT` and `VITE_SENTRY_TRACES_SAMPLE_RATE`
  live in `.env.beta` / `.env.production`. `VITE_SENTRY_DSN` is **not** in
  git: set it in Cloudflare → Worker → Settings → **Build** → Variables and
  secrets (not the runtime "Variables and Secrets" — `vite build` can't see
  those). Empty DSN = Sentry off.
- Source maps: `SENTRY_AUTH_TOKEN` (secret), `SENTRY_ORG`, `SENTRY_PROJECT`
  as Workers Builds build variables. The build uploads hidden maps, tags
  the release with the commit SHA and deletes the maps from `dist`. No
  token → no upload, no maps, build still passes.
- Local testing: put the DSN in `.env.local` (gitignored); it is off by
  default.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
