import { describe, expect, it } from "vitest";
import { scrollEdges } from "./row-scroll";

const edges = (scrollLeft: number, clientWidth = 1000, scrollWidth = 3000) =>
  scrollEdges({ scrollLeft, clientWidth, scrollWidth });

describe("scrollEdges", () => {
  it("cannot move when the cards fit", () => {
    expect(edges(0, 1000, 1000)).toEqual({ canPrev: false, canNext: false });
  });

  it("can only move forward at the start", () => {
    expect(edges(0)).toEqual({ canPrev: false, canNext: true });
  });

  it("can move both ways in the middle", () => {
    expect(edges(1000)).toEqual({ canPrev: true, canNext: true });
  });

  it("can only move back at the end", () => {
    expect(edges(2000)).toEqual({ canPrev: true, canNext: false });
  });

  it("ignores fractional pixels at both edges", () => {
    expect(edges(0.5)).toEqual({ canPrev: false, canNext: true });
    expect(edges(1999.5)).toEqual({ canPrev: true, canNext: false });
  });
});
