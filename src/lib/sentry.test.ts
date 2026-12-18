import type { ErrorEvent } from "@sentry/react";
import { describe, expect, it } from "vitest";

import { filterEvent, scrubEvent, scrubString, scrubValue, shouldReport } from "./sentry";

function apiError(status: number, detail?: string): Error {
  const error = new Error(`Request failed: ${status}`) as Error & {
    status: number;
    detail?: string;
  };
  error.name = "ApiError";
  error.status = status;
  if (detail) error.detail = detail;
  return error;
}

function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function errorEvent(message: string): ErrorEvent {
  return { type: undefined, exception: { values: [{ type: "Error", value: message }] } };
}

describe("shouldReport", () => {
  it.each([401, 403, 404, 409, 422])("drops ApiError %i", (status) => {
    expect(shouldReport(apiError(status))).toBe(false);
  });

  it.each([500, 502, 503])("reports ApiError %i", (status) => {
    expect(shouldReport(apiError(status))).toBe(true);
  });

  it("reports 419 CSRF mismatch despite being 4xx", () => {
    expect(shouldReport(apiError(419))).toBe(true);
  });

  it("drops AbortError", () => {
    expect(shouldReport(abortError())).toBe(false);
  });

  it("reports plain errors and unknown values", () => {
    expect(shouldReport(new Error("boom"))).toBe(true);
    expect(shouldReport(new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldReport(undefined)).toBe(true);
  });
});

describe("filterEvent", () => {
  it("drops events whose original exception is an expected 4xx", () => {
    expect(filterEvent(errorEvent("x"), { originalException: apiError(422) })).toBeNull();
  });

  it("tags API status and detail on 5xx", () => {
    const event = filterEvent(errorEvent("x"), {
      originalException: apiError(503, "server=nginx cf-ray=8f2a1b3c4d5e6f70-WAW"),
    });
    expect(event?.tags?.["api.status"]).toBe("503");
    expect(event?.extra?.["api_detail"]).toContain("cf-ray=8f2a1b3c4d5e6f70-WAW");
  });

  it("groups chunk-load errors under one fingerprint", () => {
    const event = filterEvent(
      errorEvent("Failed to fetch dynamically imported module: https://x/assets/a-1.js"),
      { originalException: new TypeError("Failed to fetch dynamically imported module") },
    );
    expect(event?.fingerprint).toEqual(["chunk-load-error"]);
  });

  it("leaves ordinary errors untouched", () => {
    const event = filterEvent(errorEvent("boom"), { originalException: new Error("boom") });
    expect(event?.fingerprint).toBeUndefined();
    expect(event?.tags).toBeUndefined();
  });
});

describe("scrubbing", () => {
  it("redacts emails, phones and sensitive query params", () => {
    expect(scrubString("contact jan.kowalski+x@example.com now")).toBe("contact [Filtered] now");
    expect(scrubString("call +48 600 700 800")).toBe("call [Filtered]");
    expect(scrubString("/reset-password?token=abc123&lang=pl")).toBe(
      "/reset-password?token=[Filtered]&lang=pl",
    );
    expect(scrubString("/potwierdzenie?order=12&hash=deadbeef")).toBe(
      "/potwierdzenie?order=12&hash=[Filtered]",
    );
  });

  it("keeps hex ids and short numbers", () => {
    expect(scrubString("cf-ray=8f2a1b3c4d5e6f70-WAW status 503 event 1234")).toBe(
      "cf-ray=8f2a1b3c4d5e6f70-WAW status 503 event 1234",
    );
  });

  it("filters values under PII keys, recursively, without false positives", () => {
    expect(
      scrubValue({
        buyer: { email: "a@b.pl", firstName: "Jan", phone_number: "600700800" },
        capacity: 10,
        eventId: 5,
      }),
    ).toEqual({
      buyer: { email: "[Filtered]", firstName: "[Filtered]", phone_number: "[Filtered]" },
      capacity: 10,
      eventId: 5,
    });
  });

  it("scrubs request url, extra and breadcrumbs of an event", () => {
    const event = scrubEvent({
      ...errorEvent("x"),
      request: { url: "https://m.pl/reset-password?token=secret" },
      extra: { note: "mail me at a@b.pl" },
      breadcrumbs: [{ message: "user a@b.pl", data: { url: "/x?email=a@b.pl" } }],
    });
    expect(event?.request?.url).toBe("https://m.pl/reset-password?token=[Filtered]");
    expect(event?.extra?.["note"]).toBe("mail me at [Filtered]");
    expect(event?.breadcrumbs?.[0]?.message).toBe("user [Filtered]");
    expect(event?.breadcrumbs?.[0]?.data?.["url"]).toBe("/x?email=[Filtered]");
  });
});
