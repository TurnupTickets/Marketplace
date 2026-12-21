/**
 * Sentry (browser only) — the single owner of SDK config.
 *
 * App code logs through `@/lib/logger`, not this module. Only real errors
 * become issues: expected API failures (4xx — validation, sold out, 401...)
 * and browser noise are filtered in `filterEvent`; PII is scrubbed in
 * `scrubEvent`. Disabled when VITE_SENTRY_DSN is empty (local dev default).
 *
 * The filter/scrub helpers are pure and SDK-independent so they can be unit
 * tested in node (src/lib/sentry.test.ts).
 */

import * as Sentry from "@sentry/react";
import type { Breadcrumb, Event, EventHint } from "@sentry/react";

const DSN: string = import.meta.env["VITE_SENTRY_DSN"] ?? "";
const ENVIRONMENT: string = import.meta.env["VITE_SENTRY_ENVIRONMENT"] ?? "";
const TRACES_SAMPLE_RATE = Number(import.meta.env["VITE_SENTRY_TRACES_SAMPLE_RATE"]) || 0;

let initialized = false;

// --- Classification -------------------------------------------------------

type ApiErrorLike = Error & { status: number; detail?: string | undefined };

/** Duck-typed: importing ApiError would pull api/client's server-only deps in. */
function isApiErrorLike(error: unknown): error is ApiErrorLike {
  return (
    error instanceof Error &&
    error.name === "ApiError" &&
    typeof (error as { status?: unknown }).status === "number"
  );
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** 419 = Laravel CSRF token mismatch: a 4xx, but always an integration bug. */
const ALWAYS_REPORTED_STATUSES = new Set([419]);

/**
 * Whether an error is worth a Sentry issue. False for expected API failures
 * (status < 500 — validation, domain errors, auth) and aborted requests.
 * Unknown/absent errors default to true.
 */
export function shouldReport(error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (isApiErrorLike(error)) {
    return error.status >= 500 || ALWAYS_REPORTED_STATUSES.has(error.status);
  }
  return true;
}

const CHUNK_LOAD_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

function eventMessages(event: Event): string[] {
  const values = event.exception?.values?.map((value) => value.value ?? "") ?? [];
  return event.message ? [event.message, ...values] : values;
}

/** beforeSend, part 1: drop noise, group chunk-load bursts, tag API errors. */
export function filterEvent<T extends Event>(event: T, hint?: EventHint): T | null {
  const original = hint?.originalException;
  if (!shouldReport(original)) return null;

  // A deploy invalidates old chunk hashes: one issue per burst, not hundreds.
  if (eventMessages(event).some((message) => CHUNK_LOAD_PATTERN.test(message))) {
    event.fingerprint = ["chunk-load-error"];
  }

  if (isApiErrorLike(original)) {
    event.tags = { ...event.tags, "api.status": String(original.status) };
    if (original.detail) event.extra = { ...event.extra, api_detail: original.detail };
  }
  return event;
}

// --- PII scrubbing --------------------------------------------------------

const FILTERED = "[Filtered]";
// Bounded local part keeps the scan linear-ish on long strings without an @.
const EMAIL_PATTERN = /[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+/g;
// 9–12 digits (PL 9 + country code), optionally +/space/dash separated, not
// glued to word chars, dots, slashes or colons — so hex ids (cf-ray), path ids
// (/orders/123456789), ms timestamps (13 digits) and times stay readable.
const PHONE_PATTERN = /(?<![\w.:/-])\+?\d(?:[\s-]?\d){8,11}(?![\w.:/-])/g;
// Substring match on the key, like the SDK: reset_token, access_token, buyer_email...
const SENSITIVE_QUERY_PARAMS =
  /([?&][\w-]*(?:token|e-?mail|phone|hash|signature)[\w-]*=)[^&#\s]*/gi;
// Scrubbing is synchronous on the main thread; nothing we log needs more.
const SCRUB_MAX_LENGTH = 4000;
// Matched per snake_case segment (camelCase normalized first), so `capacity`
// doesn't trip `city` but `phoneNumber` / `buyer_email` do.
const SENSITIVE_KEY_SEGMENTS =
  /(^|_)(e_?mail|phone|first_?name|last_?name|address|street|city|postal|zip|password|token|comments?)(_|$)/;
const SCRUB_DEPTH_LIMIT = 6;

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_SEGMENTS.test(key.replace(/([a-z\d])([A-Z])/g, "$1_$2").toLowerCase());
}

export function scrubString(input: string): string {
  const value = input.length > SCRUB_MAX_LENGTH ? `${input.slice(0, SCRUB_MAX_LENGTH)}…` : input;
  return value
    .replace(SENSITIVE_QUERY_PARAMS, `$1${FILTERED}`)
    .replace(EMAIL_PATTERN, FILTERED)
    .replace(PHONE_PATTERN, FILTERED);
}

/** Recursively scrubs strings and drops values under PII-looking keys. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubString(value);
  if (value === null || typeof value !== "object" || depth >= SCRUB_DEPTH_LIMIT) return value;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (value instanceof Error) return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = isSensitiveKey(key) ? FILTERED : scrubValue(item, depth + 1);
  }
  return result;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.message) breadcrumb.message = scrubString(breadcrumb.message);
  if (breadcrumb.data) breadcrumb.data = scrubValue(breadcrumb.data) as Record<string, unknown>;
  return breadcrumb;
}

/** beforeSend, part 2: strip PII from the URL, extra and breadcrumbs. */
export function scrubEvent<T extends Event>(event: T | null): T | null {
  if (!event) return event;
  if (event.request?.url) event.request.url = scrubString(event.request.url);
  if (event.request?.query_string && typeof event.request.query_string === "string") {
    event.request.query_string = scrubString(`?${event.request.query_string}`).slice(1);
  }
  // Referer may be a payment-gateway URL with buyer data in its query.
  if (event.request?.headers) {
    event.request.headers = scrubValue(event.request.headers) as Record<string, string>;
  }
  if (event.message) event.message = scrubString(event.message);
  for (const value of event.exception?.values ?? []) {
    if (value.value) value.value = scrubString(value.value);
  }
  if (event.extra) event.extra = scrubValue(event.extra) as Record<string, unknown>;
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  // Transactions: pageload/navigation/fetch spans carry full URLs (url.full,
  // http.query, description) — the SDK only filters auth-style query keys.
  const trace = event.contexts?.trace;
  if (trace?.data) trace.data = scrubValue(trace.data) as typeof trace.data;
  for (const span of event.spans ?? []) {
    if (span.description) span.description = scrubString(span.description);
    if (span.data) span.data = scrubValue(span.data) as typeof span.data;
  }
  return event;
}

// --- SDK wiring -----------------------------------------------------------

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Starts Sentry once, in the browser, when a DSN is configured. Called from
 * getRouter() — which also runs during SSR/prerender, hence the guards.
 */
export function initSentry(router: unknown): void {
  if (initialized || typeof window === "undefined" || !DSN) return;
  initialized = true;

  Sentry.init({
    dsn: DSN,
    ...(ENVIRONMENT ? { environment: ENVIRONMENT } : {}),
    sendDefaultPii: false,
    integrations: [Sentry.tanstackRouterBrowserTracingIntegration(router)],
    tracesSampleRate: TRACES_SAMPLE_RATE,
    // No sentry-trace/baggage headers to the backend: they'd force CORS
    // preflights TurnupCms isn't configured for.
    tracePropagationTargets: [],
    // Only errors thrown from our own bundles count.
    allowUrls: [new RegExp(`^${escapeRegExp(window.location.origin)}`)],
    denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-(web-)?extension:\/\//],
    ignoreErrors: [
      "ResizeObserver loop",
      "AbortError",
      "The user aborted a request",
      "Non-Error promise rejection captured",
    ],
    beforeSend: (event, hint) => scrubEvent(filterEvent(event, hint)),
    // Transactions skip beforeSend; scrub their URLs too (e.g. ?email= on reset-password).
    beforeSendTransaction: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) =>
      // The logger records its own breadcrumbs; console ones would duplicate them.
      breadcrumb.category === "console" ? null : scrubBreadcrumb(breadcrumb),
  });

  // Deterministic reporting check for non-production envs: run
  // `__turnupSentryTest()` in devtools. (A plain `throw` typed into the
  // console has no stack frame from our origin, so allowUrls drops it.)
  if (ENVIRONMENT !== "production") {
    (window as unknown as Record<string, unknown>)["__turnupSentryTest"] = () => {
      captureError(new Error("sentry smoke test"), { trigger: "__turnupSentryTest" });
      return "sent — check Sentry issues";
    };
  }
}

/** Correlate issues by account id only (no email — see plan's PII decision). */
export function setSentryUser(id: number | string | null): void {
  Sentry.setUser(id === null ? null : { id: String(id) });
}

/** Used by the logger; still goes through beforeSend (filter + scrub). */
export function captureError(error: unknown, context?: Record<string, unknown>): void {
  Sentry.captureException(
    error,
    context ? { extra: scrubValue(context) as Record<string, unknown> } : undefined,
  );
}

export function addSentryBreadcrumb(breadcrumb: Breadcrumb): void {
  Sentry.addBreadcrumb(scrubBreadcrumb(breadcrumb));
}
