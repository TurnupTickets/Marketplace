/** Whether the "back to top" button should show: once the anchor section is
 * entirely hidden behind the sticky header, or — on a page without that
 * section (`anchorBottom` null) — past one viewport height. Positions are
 * viewport-relative pixels, as from `getBoundingClientRect()`. */
export function shouldShowScrollTop({
  anchorBottom,
  headerBottom,
  scrollY,
  viewportHeight,
}: {
  anchorBottom: number | null;
  headerBottom: number;
  scrollY: number;
  viewportHeight: number;
}) {
  return anchorBottom === null ? scrollY > viewportHeight : anchorBottom <= headerBottom;
}
