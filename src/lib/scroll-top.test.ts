import { describe, expect, it } from "vitest";
import { shouldShowScrollTop } from "./scroll-top";

const page = { headerBottom: 120, scrollY: 500, viewportHeight: 800 };

describe("shouldShowScrollTop", () => {
  it("stays hidden while part of the anchor section shows below the header", () => {
    expect(shouldShowScrollTop({ ...page, anchorBottom: 121 })).toBe(false);
  });

  it("shows once the section is entirely behind the header", () => {
    expect(shouldShowScrollTop({ ...page, anchorBottom: 120 })).toBe(true);
    expect(shouldShowScrollTop({ ...page, anchorBottom: -300 })).toBe(true);
  });

  it("falls back to one viewport height when there is no section", () => {
    expect(shouldShowScrollTop({ ...page, anchorBottom: null, scrollY: 800 })).toBe(false);
    expect(shouldShowScrollTop({ ...page, anchorBottom: null, scrollY: 801 })).toBe(true);
  });
});
