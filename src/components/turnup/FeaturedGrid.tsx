import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { EventListResource } from "@/lib/api/types";
import { toFeaturedSlides } from "@/lib/featured-slides";
import { EventCard } from "./EventCard";
import { t } from "@/lib/i18n";

const TILE_RADIUS = "rounded-[10px]";

// Rendered tile widths for `<img sizes>`: one group spans the row on mobile
// and half of it (max 1600px page) from md; the big tile is 2/3 of a group,
// the small ones 1/3.
const BIG_SIZES = "(min-width: 1600px) 520px, (min-width: 768px) 33vw, 66vw";
const SMALL_SIZES = "(min-width: 1600px) 260px, (min-width: 768px) 17vw, 33vw";

function FeaturedGroup({
  big,
  small1,
  small2,
  priority = false,
}: {
  big?: EventListResource | undefined;
  small1?: EventListResource | undefined;
  small2?: EventListResource | undefined;
  priority?: boolean;
}) {
  if (!big) return null;

  return (
    <div className="flex gap-3 md:gap-4">
      <EventCard
        event={big}
        priority={priority}
        rounded={TILE_RADIUS}
        sizes={BIG_SIZES}
        className="aspect-[3/4] w-2/3"
      />
      <div className="flex w-1/3 flex-col gap-3 md:gap-4">
        {small1 && (
          <EventCard
            event={small1}
            rounded={TILE_RADIUS}
            sizes={SMALL_SIZES}
            className="min-h-0 flex-1"
          />
        )}
        {small2 && (
          <EventCard
            event={small2}
            rounded={TILE_RADIUS}
            sizes={SMALL_SIZES}
            className="min-h-0 flex-1"
          />
        )}
      </div>
    </div>
  );
}

const ARROW_CLASS = "z-10 bg-background/80 backdrop-blur disabled:hidden";

export function FeaturedGrid({ events }: { events: EventListResource[] }) {
  // No featured events → no section at all (heading included); an orphan
  // "Wyróżnione" heading otherwise sits alone under the top bar.
  if (events.length === 0) return null;
  const slides = toFeaturedSlides(events);

  return (
    <section id="featured" className="px-4 md:px-6">
      <h2 className="mb-3 text-center font-display text-xs font-bold uppercase tracking-[0.18em] md:text-sm">
        {t("Wyróżnione")}
      </h2>

      {slides.length === 1 ? (
        <div className="md:mx-auto md:w-1/2">
          <FeaturedGroup big={events[0]} small1={events[1]} small2={events[2]} priority />
        </div>
      ) : (
        <Carousel opts={{ loop: true, align: "start" }} aria-label={t("Wyróżnione")}>
          {/* Spacing is slide padding, not flex `gap`: Embla would lose a gap
              at the loop seam. */}
          <CarouselContent className="-ml-3 touch-pan-y touch-pinch-zoom md:-ml-4">
            {slides.map(([big, small1, small2], index) => (
              // Index keys: the same events repeat across slides.
              <CarouselItem key={index} className="pl-3 md:basis-1/2 md:pl-4">
                <FeaturedGroup big={big} small1={small1} small2={small2} priority={index === 0} />
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className={`left-2 ${ARROW_CLASS}`} aria-label={t("Poprzednia")} />
          <CarouselNext className={`right-2 ${ARROW_CLASS}`} aria-label={t("Następna")} />
        </Carousel>
      )}
    </section>
  );
}
