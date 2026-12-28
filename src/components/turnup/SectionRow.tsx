import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HomepageTagSlider } from "@/lib/api/types";
import { t } from "@/lib/i18n";
import { scrollEdges } from "@/lib/row-scroll";
import { EventCard } from "./EventCard";

/** Share of the visible row one arrow click moves by; below 1 so that a card
 * from the previous view stays on screen. */
const SCROLL_STEP = 0.8;

const ARROW_CLASS =
  "absolute top-1/2 z-10 h-8 w-8 -translate-y-1/2 rounded-full bg-background/80 backdrop-blur disabled:hidden";

export function SectionRow({ slider }: { slider: HomepageTagSlider }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [{ canPrev, canNext }, setEdges] = useState({ canPrev: false, canNext: false });

  const updateEdges = useCallback(() => {
    if (!scrollerRef.current) return;
    const next = scrollEdges(scrollerRef.current);
    // Scroll fires continuously; keep the old object so React can skip the
    // re-render while neither arrow changes.
    setEdges((prev) =>
      prev.canPrev === next.canPrev && prev.canNext === next.canNext ? prev : next,
    );
  }, []);

  // The row (viewport resize) and its track (cards added or removed) can
  // change size without a scroll event.
  useEffect(() => {
    const observer = new ResizeObserver(updateEdges);
    if (scrollerRef.current) observer.observe(scrollerRef.current);
    if (trackRef.current) observer.observe(trackRef.current);
    return () => observer.disconnect();
  }, [updateEdges]);

  const scrollByStep = (direction: -1 | 1) => {
    const scroller = scrollerRef.current;
    scroller?.scrollBy({
      left: direction * scroller.clientWidth * SCROLL_STEP,
      behavior: "smooth",
    });
  };

  return (
    <section className="space-y-3">
      <div className="px-4 md:px-6">
        <h2>
          <Link to="/wydarzenia" search={{ page: 1, q: slider.tag.name }} className="section-chip">
            {slider.tag.name}
          </Link>
        </h2>
      </div>

      {/* Positions the arrows over the scroller without scrolling them away. */}
      <div className="relative">
        {/* Horizontal-only scroller. `overflow-x-auto` alone computes
            overflow-y to `auto` too, turning every row into a vertical scroll
            container that latches wheel/trackpad/touch gestures meant for the
            page — `overflow-y-hidden` hands vertical scrolling straight back
            to the page. Snap lives on the scroll container itself (it was on
            the inner track, where it did nothing); scroll-padding matches the
            track's side padding so `snap-start` cards align with the gutter. */}
        <div
          ref={scrollerRef}
          onScroll={updateEdges}
          className="no-scrollbar snap-x snap-proximity scroll-px-4 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-1 md:scroll-px-6"
        >
          <div ref={trackRef} className="flex w-max gap-3 px-4 md:gap-4 md:px-6">
            {slider.events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                sizes="(min-width: 768px) 18rem, 46vw"
                className="aspect-[3/4] w-[46vw] shrink-0 snap-start md:w-[18rem]"
              />
            ))}
          </div>
        </div>
        <Button
          variant="outline"
          size="icon"
          className={`left-2 ${ARROW_CLASS}`}
          aria-label={t("Poprzednia")}
          disabled={!canPrev}
          onClick={() => scrollByStep(-1)}
        >
          <ArrowLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className={`right-2 ${ARROW_CLASS}`}
          aria-label={t("Następna")}
          disabled={!canNext}
          onClick={() => scrollByStep(1)}
        >
          <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
