/** One slide of the featured slider holds 1 big + 2 small tiles. */
const TILES_PER_SLIDE = 3;

/** Desktop shows two slides at once, and Embla needs more than that (with a
 * margin for pixel rounding) to loop. */
const MIN_LOOP_SLIDES = 4;

/** Splits featured events into slides, in API order. A single slide stays as
 * is (the slider is static then). Otherwise the last slide is filled up from
 * the start of the list, and short sequences are repeated so they can loop. */
export function toFeaturedSlides<T>(events: T[]): T[][] {
  if (events.length === 0) return [];
  if (events.length <= TILES_PER_SLIDE) return [events];

  const count = Math.ceil(events.length / TILES_PER_SLIDE);
  const slides = Array.from({ length: count }, (_, slide) =>
    Array.from(
      { length: TILES_PER_SLIDE },
      (_, tile) => events[(slide * TILES_PER_SLIDE + tile) % events.length]!,
    ),
  );

  return count < MIN_LOOP_SLIDES ? [...slides, ...slides] : slides;
}
