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
};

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

  return {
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
      captureError(error ?? new Error(`[${scope}] ${message}`), {
        scope,
        message,
        ...context,
      });
    },
  };
}

export const logger = createLogger({ dev: import.meta.env.DEV });
