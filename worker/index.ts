/**
 * Cloudflare Worker for the static SPA deploy (wrangler.jsonc).
 *
 * Files that exist, and browser navigations, are served by Workers Static
 * Assets without running this script. It runs for other requests that match no
 * file (so wrangler.jsonc must not set a `run_worker_first` list):
 * - /sitemap.xml: the SSR entry (src/server.ts) proxies it from the backend —
 *   the SPA build has no server, so this re-adds that one route.
 * - /assets/*: a missing build file must be a 404 (see `missingAssetAs404`).
 * - anything else goes back to the assets binding (SPA fallback).
 */

interface Env {
  API_ORIGIN: string;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

async function proxySitemap(apiOrigin: string): Promise<Response> {
  try {
    const upstream = await fetch(`${apiOrigin}/api/marketplace/v1/sitemap.xml`);
    if (!upstream.ok || !upstream.body) {
      return new Response("Sitemap unavailable", { status: upstream.status || 502 });
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("sitemap proxy failed", error);
    return new Response("Sitemap unavailable", { status: 502 });
  }
}

/**
 * The SPA fallback answers a missing /assets/ file with index.html (200), and
 * public/_headers marks everything under that path immutable: the browser
 * rejects the HTML as a module script and may keep it for a year. Answer 404.
 * Covers script and style loads; opening such a URL in the address bar is a
 * navigation, which never reaches the Worker and still gets index.html.
 */
async function missingAssetAs404(request: Request, env: Env): Promise<Response> {
  // Without the request's validators: a 304 would keep a cached HTML copy alive.
  const response = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
  if (!response.headers.get("content-type")?.startsWith("text/html")) return response;
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isRead = request.method === "GET" || request.method === "HEAD";
    if (isRead && url.pathname === "/sitemap.xml" && env.API_ORIGIN) {
      return proxySitemap(env.API_ORIGIN);
    }
    if (isRead && url.pathname.startsWith("/assets/")) {
      return missingAssetAs404(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
