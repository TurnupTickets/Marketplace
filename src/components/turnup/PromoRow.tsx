import { ChevronRight, Handshake } from "lucide-react";
import { EventImage } from "./EventImage";
import { StackedText } from "./StackedText";
import { Link } from "@tanstack/react-router";
import type { AccountTicketResource } from "@/lib/api/types";
import { t } from "@/lib/i18n";

/** Only what the thumbnail strip needs — the caller derives this from the
 * logged-in customer's `AccountTicketResource[]`, deduped by event and
 * sorted by `date_from` (soonest first). */
export type UpcomingEvent = AccountTicketResource["event"];

export function PromoRow({
  upcoming,
  isLoggedIn,
}: {
  upcoming: UpcomingEvent[];
  isLoggedIn: boolean;
}) {
  // The ADS tile was removed — the backend has no ads resource yet. It comes
  // back (as a third tile) together with the ads module.
  return (
    <section className="grid grid-cols-3 gap-2.5 px-4 md:grid-cols-2 md:gap-3 md:px-6">
      {/* ZALOGUJ — 2/3 on mobile, 1/2 on desktop. Split 50/50 inside. Whole card is one
          click target: logged in -> my orders in profil, logged out -> login. */}
      <Link
        {...(isLoggedIn ? { to: "/profil", hash: "zamowienia" } : { to: "/logowanie" })}
        aria-label={t("Moje nadchodzące wydarzenia")}
        className="gradient-brand-soft group col-span-2 flex min-w-0 items-stretch gap-2 rounded-2xl p-2 md:col-span-1 md:rounded-full md:p-1.5"
      >
        <div className="flex basis-1/2 items-center px-2 md:px-3">
          <p className="font-display text-xs font-bold uppercase leading-tight text-primary-foreground md:text-sm">
            <StackedText text={t("Moje nadchodzące wydarzenia")} mode="each-word" />
          </p>
        </div>

        {isLoggedIn ? (
          <div className="flex basis-1/2 items-center justify-end gap-1 overflow-hidden pr-1 md:gap-2">
            {upcoming.slice(0, 3).map((event) => (
              <EventImage
                key={event.id}
                src={event.cover_url}
                srcset={event.cover_srcset}
                sizes="(min-width: 768px) 56px, 32px"
                alt={event.name}
                width={1024}
                height={1024}
                className="size-8 shrink-0 rounded-lg md:size-14"
              />
            ))}
            <span className="shrink-0 rounded-full p-0.5 text-primary-foreground transition-transform group-hover:translate-x-0.5">
              <ChevronRight className="size-5 md:size-6" />
            </span>
          </div>
        ) : (
          <div className="flex basis-1/2 items-center justify-center rounded-xl bg-background px-2 py-2 text-center transition-colors hover:bg-secondary md:rounded-full md:px-4">
            <span className="font-display text-xs font-semibold uppercase leading-tight tracking-wide text-foreground">
              {t("Zaloguj się aby mieć dostęp")}
            </span>
          </div>
        )}
      </Link>

      {/* SPRZEDAWAJ — 1/3 on mobile, 1/2 on desktop */}
      <button className="gradient-brand col-span-1 flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-3 text-center md:flex-row md:justify-between md:gap-4 md:rounded-full md:px-6 md:text-left">
        <Handshake
          className="order-first size-6 shrink-0 text-primary-foreground md:order-last md:size-8"
          strokeWidth={1.5}
        />
        <span className="font-display text-xs font-bold uppercase leading-tight text-primary-foreground md:text-sm">
          <StackedText text={t("Sprzedawaj bilety u nas!")} />
        </span>
      </button>
    </section>
  );
}
