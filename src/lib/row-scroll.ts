/** Browsers report fractional scroll positions on zoomed and high-DPI
 * screens, so "at the edge" means within this many pixels. */
const EDGE_TOLERANCE = 1;

/** Which way a horizontal scroller can still move. */
export function scrollEdges({
  scrollLeft,
  clientWidth,
  scrollWidth,
}: {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}) {
  return {
    canPrev: scrollLeft > EDGE_TOLERANCE,
    canNext: scrollWidth - clientWidth - scrollLeft > EDGE_TOLERANCE,
  };
}
