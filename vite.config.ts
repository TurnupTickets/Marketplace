import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { sentryVitePlugin } from "@sentry/vite-plugin";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv, type PluginOption, type UserConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Default build = static SPA (Cloudflare Workers Static Assets): SPA mode +
// prerendered shell, no nitro/SSR server. Output: dist/client.
// SSR_BUILD=true switches to the SSR build (nitro cloudflare-module, output
// .output/) — needs Workers Paid; React SSR exceeds the Free plan's CPU limit.
// `vite dev` is unaffected (always the SSR dev server, as before).
const isSsrBuild = process.env["SSR_BUILD"] === "true";

/** Sentry release: Workers Builds' commit, else the local checkout's HEAD. */
function sentryRelease(): string | undefined {
  const ci = process.env["WORKERS_CI_COMMIT_SHA"];
  if (ci) return ci;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}

export default defineConfig(({ command, mode }) => {
  const isDevBuild = command === "build" && mode === "development";
  const isStaticBuild = command === "build" && !isSsrBuild;

  // Inline VITE_* (from .env files and process.env) as static defines, so
  // bracket access like import.meta.env["VITE_API_URL"] is replaced too.
  const envDefine = Object.fromEntries(
    Object.entries(loadEnv(mode, process.cwd(), "VITE_")).map(([key, value]) => [
      `import.meta.env.${key}`,
      JSON.stringify(value),
    ]),
  );

  // Sentry source map upload (static build only). SENTRY_* are build-time
  // secrets/config from Workers Builds' build variables (or a local
  // process env) — loaded separately and NEVER added to envDefine, so the
  // auth token can't reach the bundle. No token → plain build, no maps.
  const sentryEnv = loadEnv(mode, process.cwd(), "SENTRY_");
  const sentryAuthToken = sentryEnv["SENTRY_AUTH_TOKEN"];
  const uploadSourcemaps = isStaticBuild && Boolean(sentryAuthToken);
  const releaseName = uploadSourcemaps ? sentryRelease() : undefined;
  if (isStaticBuild && !uploadSourcemaps) {
    console.warn("Sentry sourcemap upload skipped: SENTRY_AUTH_TOKEN not set");
  }

  const plugins: PluginOption[] = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      // nitro/vite builds from this
      server: { entry: "server" },
      ...(isStaticBuild
        ? {
            spa: {
              enabled: true,
              // Prerendering "/" fetches it from the real backend at BUILD
              // time (root route's loader calls GET /seo-settings, Phase 10)
              // — spa mode renders that shell regardless of this nested
              // `enabled` flag, so it can't be used to skip the backend
              // dependency. The actual fix is the root loader tolerating a
              // failed seo-settings fetch (see __root.tsx) instead of this.
              prerender: { enabled: true, outputPath: "index.html" },
            },
          }
        : {}),
    }),
    // SSR server build (Cloudflare module Worker); skipped for the static build.
    ...(command === "build" && isSsrBuild ? [nitro({ defaultPreset: "cloudflare-module" })] : []),
    viteReact(),
    // Last: needs the final chunks. Maps are "hidden" (no sourceMappingURL
    // comment) and deleted after upload, so none are served publicly.
    ...(uploadSourcemaps
      ? sentryVitePlugin({
          // exactOptionalPropertyTypes: only pass keys that are set.
          ...(sentryAuthToken ? { authToken: sentryAuthToken } : {}),
          ...(sentryEnv["SENTRY_ORG"] ? { org: sentryEnv["SENTRY_ORG"] } : {}),
          ...(sentryEnv["SENTRY_PROJECT"] ? { project: sentryEnv["SENTRY_PROJECT"] } : {}),
          ...(sentryEnv["SENTRY_URL"] ? { url: sentryEnv["SENTRY_URL"] } : {}),
          release: releaseName ? { name: releaseName } : {},
          sourcemaps: {
            assets: "./dist/client/**",
            // Remove every map after upload (also when the upload fails).
            delete: true,
          },
          telemetry: false,
        })
      : []),
  ];

  const config: UserConfig = {
    define: envDefine,
    css: { transformer: "lightningcss" },
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
      ignoreOutdatedRequests: true,
    },
    server: { host: "::", port: 8080 },
    plugins,
    ...(uploadSourcemaps ? { build: { sourcemap: "hidden" as const } } : {}),
  };
  if (isDevBuild) {
    // `vite build --mode development` (npm run build:dev): unminified-ish
    // debugging build with React dev warnings and readable function names.
    config.environments = {
      client: { define: { "process.env.NODE_ENV": JSON.stringify("development") } },
    };
    // Vite 8's ESBuildOptions type dropped keepNames; kept as-is to match the
    // previous (@lovable.dev/vite-tanstack-config) build:dev output.
    config.esbuild = { keepNames: true } as NonNullable<UserConfig["esbuild"]>;
  }
  return config;
});
