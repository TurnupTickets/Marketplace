import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({
  addBreadcrumb: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock("@sentry/react", () => sentry);

import { createLogger } from "./logger";

function apiError(status: number): Error {
  const error = new Error(`Request failed: ${status}`) as Error & { status: number };
  error.name = "ApiError";
  error.status = status;
  return error;
}

describe("logger (production)", () => {
  const logger = createLogger({ dev: false });

  beforeEach(() => {
    vi.restoreAllMocks();
    sentry.addBreadcrumb.mockReset();
    sentry.captureException.mockReset();
  });

  it("info/warn become breadcrumbs and stay off the console", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    logger.info("checkout", "order submit", { eventId: 7 });
    logger.warn("api", "request failed", { status: 422 });

    expect(info).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: "checkout", level: "info", data: { eventId: 7 } }),
    );
    expect(sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: "api", level: "warning" }),
    );
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("debug does nothing", () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    logger.debug("x", "y");
    expect(debug).not.toHaveBeenCalled();
    expect(sentry.addBreadcrumb).not.toHaveBeenCalled();
  });

  it("error with an expected 4xx ApiError is only a breadcrumb", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("checkout", "order failed", apiError(422));
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: "checkout", level: "error" }),
    );
  });

  it("error with a 5xx is captured, with scrubbed context", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = apiError(500);
    logger.error("api", "server error", error, { path: "/orders", email: "a@b.pl" });
    expect(consoleError).toHaveBeenCalled();
    expect(sentry.captureException).toHaveBeenCalledWith(error, {
      extra: { scope: "api", message: "server error", path: "/orders", email: "[Filtered]" },
    });
  });

  it("error without an Error object captures a synthetic one", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("price", "parts do not sum to total");
    const [captured] = sentry.captureException.mock.calls[0] ?? [];
    expect(captured).toBeInstanceOf(Error);
    expect((captured as Error).message).toBe("[price] parts do not sum to total");
  });
});

describe("logger (dev)", () => {
  it("prints every level with a scope prefix", () => {
    const logger = createLogger({ dev: true });
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    logger.debug("i18n", "loaded", { locale: "pl" });
    logger.info("i18n", "refreshed");
    expect(debug).toHaveBeenCalledWith("[i18n] loaded", { locale: "pl" });
    expect(info).toHaveBeenCalledWith("[i18n] refreshed");
  });
});
