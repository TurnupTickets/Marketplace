import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import worker from "./index";

const ORIGIN = "https://shop.test";
const JS_PATH = "/assets/index-abc123.js";

/** Stands in for Workers Static Assets with the SPA not-found fallback. */
function fakeEnv() {
  const seen: Request[] = [];
  return {
    seen,
    API_ORIGIN: "https://api.test",
    ASSETS: {
      fetch: async (request: Request) => {
        seen.push(request);
        const exists = new URL(request.url).pathname === JS_PATH;
        return new Response(request.method === "HEAD" ? null : exists ? "js" : "<html>", {
          headers: {
            "content-type": exists ? "text/javascript" : "text/html; charset=utf-8",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  };
}

describe("wrangler.jsonc", () => {
  // The tests below call the Worker directly; this keeps Cloudflare calling it.
  it("lets missing files reach the Worker", () => {
    const path = new URL("../wrangler.jsonc", import.meta.url).pathname;
    const { config } = ts.parseConfigFileTextToJson(path, readFileSync(path, "utf8"));

    expect(config.main).toBe("worker/index.ts");
    expect(config.assets.not_found_handling).toBe("single-page-application");
    expect(config.assets.run_worker_first).toBeUndefined();
    expect(config.env.beta.assets).toBeUndefined();
  });
});

describe("worker /assets/", () => {
  it.each(["GET", "HEAD"])("answers %s for a missing file with an uncached 404", async (method) => {
    const request = new Request(`${ORIGIN}/assets/index-gone.js`, { method });
    const response = await worker.fetch(request, fakeEnv());

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  });

  it("passes an existing file through", async () => {
    const response = await worker.fetch(new Request(`${ORIGIN}${JS_PATH}`), fakeEnv());

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(await response.text()).toBe("js");
  });

  it("does not forward cache validators", async () => {
    const env = fakeEnv();
    const headers = { "if-none-match": '"html"', "if-modified-since": "Wed, 30 Dec 2026" };
    await worker.fetch(new Request(`${ORIGIN}/assets/index-gone.js`, { headers }), env);

    expect(env.seen).toHaveLength(1);
    expect(env.seen[0]?.headers.get("if-none-match")).toBeNull();
    expect(env.seen[0]?.headers.get("if-modified-since")).toBeNull();
  });

  it("keeps the SPA fallback for app routes", async () => {
    const response = await worker.fetch(new Request(`${ORIGIN}/wydarzenia/koncert`), fakeEnv());

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<html>");
  });
});
