/**
 * App logger — the only logging API client code should use.
 *
 * Console: every level in dev; only `error` in production builds (support
 * still sees real failures in devtools, nothing else clutters it).
 * Sentry (no-op until initSentry ran with a DSN):
 * - debug        → nothing
 * - info / warn  → breadcrumb (context attached to the next issue)
 * - error        → issue via captureException when `shouldReport(error)`,
 *                  otherwise a breadcrumb (e.g. a 422 ApiError)
 *
 * Never put PII in `context` on purpose — it is scrubbed, but best-effort.
 */

import { addSentryBreadcrumb, captureError, scrubValue, shouldReport } from "./sentry";

export type LogContext = Record<string, unknown>;

type ConsoleLevel = "debug" | "info" | "warn" | "error";

export type Logger = {
  debug(scope: string, message: string, context?: LogContext): void;
  info(scope: string, message: string, context?: LogContext): void;
  warn(scope: string, message: string, context?: LogContext): void;
  /** `error` is the thrown value (Error, ApiError, ...) if there is one. */
  error(scope: string, message: string, error?: unknown, context?: LogContext): void;
  /**
   * A caught failure of unknown kind: expected ones (4xx ApiError, abort) are
   * a `warn` carrying `status`/`code`; anything else is an `error`.
   */
  failure(scope: string, message: string, error: unknown, context?: LogContext): void;
};

/** `status` and backend `error.code` of an ApiError-shaped value (duck-typed). */
export function apiErrorInfo(error: unknown): { status?: number; code?: string } {
  if (typeof error !== "object" || error === null) return {};
  const { status, payload } = error as { status?: unknown; payload?: unknown };
  const code = (payload as { error?: { code?: unknown } } | null | undefined)?.error?.code;
  return {
    ...(typeof status === "number" ? { status } : {}),
    ...(typeof code === "string" ? { code } : {}),
  };
}

export function createLogger({ dev }: { dev: boolean }): Logger {
  function print(level: ConsoleLevel, scope: string, message: string, ...rest: unknown[]) {
    if (!dev && level !== "error") return;
    const args = rest.filter((item) => item !== undefined);
    console[level](`[${scope}] ${message}`, ...args);
  }

  function breadcrumb(
    level: "info" | "warning" | "error",
    scope: string,
    message: string,
    context?: LogContext,
  ) {
    addSentryBreadcrumb({
      category: scope,
      level,
      message,
      ...(context ? { data: scrubValue(context) as LogContext } : {}),
    });
  }

  const logger: Logger = {
    debug(scope, message, context) {
      print("debug", scope, message, context);
    },
    info(scope, message, context) {
      print("info", scope, message, context);
      breadcrumb("info", scope, message, context);
    },
    warn(scope, message, context) {
      print("warn", scope, message, context);
      breadcrumb("warning", scope, message, context);
    },
    error(scope, message, error, context) {
      print("error", scope, message, error, context);
      if (!shouldReport(error)) {
        breadcrumb("error", scope, message, context);
        return;
      }
      // An error the API client already reported is skipped by the SDK
      // (it marks captured exceptions), so call sites may log it again.
      captureError(error ?? new Error(`[${scope}] ${message}`), {
        scope,
        message,
        ...context,
      });
    },
    failure(scope, message, error, context) {
      const details = { ...apiErrorInfo(error), ...context };
      if (shouldReport(error)) logger.error(scope, message, error, details);
      else logger.warn(scope, message, details);
    },
  };
  return logger;
}

export const logger = createLogger({ dev: import.meta.env.DEV });
