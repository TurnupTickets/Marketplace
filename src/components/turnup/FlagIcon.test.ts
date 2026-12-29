import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FlagIcon } from "./FlagIcon";

const render = (flag: string) =>
  renderToStaticMarkup(createElement(FlagIcon, { flag, className: "size-6", fallback: "none" }));

describe("FlagIcon", () => {
  it.each([
    ["🇵🇱", "#dc143c"],
    ["🇺🇦", "#ffd700"],
    ["🇬🇧", "#012169"],
  ])("draws %s as a decorative round SVG", (flag, colour) => {
    const html = render(flag);
    expect(html).toContain("<svg");
    expect(html).toContain(colour);
    expect(html).toContain("rounded-full");
    expect(html).toContain('aria-hidden="true"');
  });

  it.each(["🇩🇪", "", "PL", "toString"])("renders the fallback for %j", (flag) => {
    expect(render(flag)).toBe("none");
  });

  it("gives every British flag on the page its own clip id", () => {
    const flag = createElement(FlagIcon, { flag: "🇬🇧", className: "size-6" });
    const html = renderToStaticMarkup(createElement("div", null, flag, flag));
    const ids = [...html.matchAll(/<clipPath id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });
});
