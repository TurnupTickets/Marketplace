import { describe, expect, it } from "vitest";
import { toFeaturedSlides } from "./featured-slides";

const events = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

describe("toFeaturedSlides", () => {
  it("returns no slides for no events", () => {
    expect(toFeaturedSlides([])).toEqual([]);
  });

  it.each([1, 2, 3])("keeps %i event(s) on a single slide without repeats", (count) => {
    expect(toFeaturedSlides(events(count))).toEqual([events(count)]);
  });

  it("fills the last slide from the start and repeats two slides to four", () => {
    expect(toFeaturedSlides(events(4))).toEqual([
      [1, 2, 3],
      [4, 1, 2],
      [1, 2, 3],
      [4, 1, 2],
    ]);
  });

  it("repeats three slides to six", () => {
    expect(toFeaturedSlides(events(7))).toEqual([
      [1, 2, 3],
      [4, 5, 6],
      [7, 1, 2],
      [1, 2, 3],
      [4, 5, 6],
      [7, 1, 2],
    ]);
  });

  it.each([
    [4, 4],
    [6, 4],
    [7, 6],
    [9, 6],
    [10, 4],
    [13, 5],
  ])("turns %i events into %i full slides, losing none", (count, slideCount) => {
    const slides = toFeaturedSlides(events(count));

    expect(slides).toHaveLength(slideCount);
    expect(slides.every((slide) => slide.length === 3)).toBe(true);
    expect(slides.flat().slice(0, count)).toEqual(events(count));
  });
});
