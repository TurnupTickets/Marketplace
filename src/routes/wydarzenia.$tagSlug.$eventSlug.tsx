import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ClientOnly, createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, MapPin, Minus, Plus, ShieldCheck } from "lucide-react";
import { EventImage } from "@/components/turnup/EventImage";
import { PageShell } from "@/components/turnup/PageShell";
import { PriceBreakdown } from "@/components/turnup/PriceBreakdown";
import { SeatPicker } from "@/components/turnup/SeatPicker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQuote } from "@/hooks/use-quote";
import { ApiError, getDomainErrorCode, getDomainErrorMessage } from "@/lib/api/client";
import { eventDetailQuery, seatMapQuery } from "@/lib/api/queries";
import { normalizeCmsHtml } from "@/lib/decode-cms-html";
import { formatEventDateTime } from "@/lib/format-event-date";
import { formatPrice } from "@/lib/format-price";
import { discountEffect } from "@/lib/price-breakdown";
import { TICKET_GROUP_STATUS } from "@/lib/api/types";
import type { EventTicketGroupSummary, SeatSelection, TicketSelection } from "@/lib/api/types";
import { t } from "@/lib/i18n";

// Deferred as a lazy import (not a static one) so leaflet's module-level side
// effects — CSS import, default-icon prototype patch — never execute during
// SSR, where `ClientOnly` alone only suppresses the render, not the import.
const LocationMap = lazy(() =>
  import("@/components/turnup/LocationMap").then((m) => ({ default: m.LocationMap })),
);

/**
 * An unknown/expired code is a quote-level 422 (not `discount: null` in a
 * 200), so it has to be read off the error — otherwise the whole quote just
 * looks "failed" and the buyer never learns the code was the problem.
 */
const DISCOUNT_ERROR_CODES = new Set(["DISCOUNT_CODE_NOT_FOUND", "DISCOUNT_CODE_EXPIRED"]);

/** `POST .../quote` 422 shape when seats are advisorily held by a different cart's token. */
function parseOccupiedSeatIds(error: unknown): Set<number> {
  if (!(error instanceof ApiError) || error.status !== 422) return new Set();
  const payload = error.payload as { error?: { code?: string; occupied_seats?: unknown } } | null;
  if (payload?.error?.code !== "SEATS_OCCUPIED" || !Array.isArray(payload.error.occupied_seats)) {
    return new Set();
  }
  return new Set(payload.error.occupied_seats.filter((id): id is number => typeof id === "number"));
}

export const Route = createFileRoute("/wydarzenia/$tagSlug/$eventSlug")({
  loader: async ({ context, params }) => {
    try {
      const [event] = await Promise.all([
        context.queryClient.ensureQueryData(eventDetailQuery(params.tagSlug, params.eventSlug)),
        context.queryClient.ensureQueryData(seatMapQuery(params.tagSlug, params.eventSlug)),
      ]);
      return { name: event.name, city: event.city, cover: event.cover_url };
    } catch {
      throw notFound();
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: t("Wydarzenie niedostępne — turnup") },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${loaderData.name} — ${loaderData.city} | turnup`;
    const description = t("Kup bilet na %s w %s. Wybierz pulę biletową i zapłać online.", {
      params: [loaderData.name, loaderData.city],
    });
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: EventDetail,
});

function EventDetail() {
  const { tagSlug, eventSlug } = Route.useParams();
  const { data: event } = useSuspenseQuery(eventDetailQuery(tagSlug, eventSlug));
  const { data: seatMap } = useSuspenseQuery(seatMapQuery(tagSlug, eventSlug));
  const [counts, setCounts] = useState<Record<number, number>>({});
  // `seatsByGroup` is the *confirmed* selection (feeds the cart/quote).
  // `draftSeats` is edited inside the seat-picker modal and only committed
  // to `seatsByGroup` on "Zatwierdź" — real seating plans can be large, so
  // this stays a full-screen-ish modal rather than an inline widget.
  const [seatsByGroup, setSeatsByGroup] = useState<SeatSelection>({});
  const [seatModalOpen, setSeatModalOpen] = useState(false);
  const [draftSeats, setDraftSeats] = useState<SeatSelection>({});
  const [sms, setSms] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [giftTicket, setGiftTicket] = useState(false);
  const [costParamIds, setCostParamIds] = useState<string[]>([]);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [appliedDiscountCode, setAppliedDiscountCode] = useState("");
  const [discountError, setDiscountError] = useState<string | null>(null);

  // Groups the seat map covers use seat selection instead of a qty stepper
  // — for those groups the ticket count IS the number of selected seats.
  const seatedGroupIds = useMemo(
    () => new Set(seatMap.type === "none" ? [] : seatMap.ticket_groups.map((g) => g.id)),
    [seatMap],
  );

  const openSeatModal = () => {
    setDraftSeats(seatsByGroup);
    setSeatModalOpen(true);
  };

  const toggleDraftSeat = (seatId: number, groupId: number) =>
    setDraftSeats((prev) => {
      const current = prev[groupId] ?? [];
      const next = current.includes(seatId)
        ? current.filter((id) => id !== seatId)
        : [...current, seatId];
      return { ...prev, [groupId]: next };
    });

  const confirmSeats = () => {
    setSeatsByGroup(draftSeats);
    setSeatModalOpen(false);
  };

  const totalSelectedSeats = Object.values(seatsByGroup).reduce((a, ids) => a + ids.length, 0);
  const draftSelectedSeats = Object.values(draftSeats).reduce((a, ids) => a + ids.length, 0);

  const tickets: TicketSelection = useMemo(() => {
    const map: TicketSelection = {};
    for (const [id, qty] of Object.entries(counts)) {
      if (qty > 0 && !seatedGroupIds.has(Number(id))) map[Number(id)] = qty;
    }
    for (const [id, seatIds] of Object.entries(seatsByGroup)) {
      if (seatIds.length > 0) map[Number(id)] = seatIds.length;
    }
    return map;
  }, [counts, seatsByGroup, seatedGroupIds]);

  const totalCount = Object.values(tickets).reduce((a, b) => a + b, 0);

  // No static addon/discount price list exists on the backend — the quote
  // endpoint is the only source of truth, so every selection change
  // (tickets, seats, flags, discount code) re-prices through it (debounced).
  const additionalCostParams = useMemo(
    () => Object.fromEntries(costParamIds.map((id) => [id, 1 as const])),
    [costParamIds],
  );

  const quoteRequest = useMemo(
    () => ({
      tickets,
      seats: seatsByGroup,
      discount: appliedDiscountCode || null,
      sms: (sms ? 1 : 0) as 0 | 1,
      delivery: (delivery ? 1 : 0) as 0 | 1,
      ticket_as_gift: (giftTicket ? 1 : 0) as 0 | 1,
      additional_cost_params: additionalCostParams,
    }),
    [tickets, seatsByGroup, appliedDiscountCode, sms, delivery, giftTicket, additionalCostParams],
  );

  const {
    data: quote,
    error: quoteRawError,
    isLoading: quoteLoading,
    isFetching: quoteFetching,
    isError: quoteErrored,
    isDebouncing: quoteDebouncing,
    hasTickets: quoteHasTickets,
  } = useQuote(event.id, quoteRequest);

  const occupiedSeatIds = useMemo(() => parseOccupiedSeatIds(quoteRawError), [quoteRawError]);

  // A seat named in a SEATS_OCCUPIED response is stale forever until
  // dropped — re-quoting the same selection would just 422 the same way
  // again. Strip it from the confirmed selection so the next quote (and
  // the picker's grayed-out state) reflect reality.
  useEffect(() => {
    if (occupiedSeatIds.size === 0) return;
    setSeatsByGroup((prev) => {
      let changed = false;
      const next: SeatSelection = {};
      for (const [groupId, ids] of Object.entries(prev)) {
        const filtered = ids.filter((id) => !occupiedSeatIds.has(id));
        if (filtered.length !== ids.length) changed = true;
        next[Number(groupId)] = filtered;
      }
      return changed ? next : prev;
    });
  }, [occupiedSeatIds]);

  // Quote is stale/untrustworthy while: no tickets selected yet, the
  // debounce window hasn't settled, or a request is in flight — in every
  // one of those states we must not show `quote`'s last-known value
  // (`keepPreviousData` would otherwise leave a zeroed cart showing the
  // previous non-zero total, and a just-applied discount code briefly
  // showing "invalid" against the pre-discount quote).
  const quotePending = quoteHasTickets && (quoteLoading || quoteFetching || quoteDebouncing);
  // A valid code can still match none of the selected tickets (group-scoped
  // code) — the API then returns `discount` with a 0 amount.
  const discountState =
    Boolean(appliedDiscountCode) && !quotePending && !quoteErrored && quote
      ? discountEffect(quote)
      : "none";
  // A rejected code is dropped from the request (so the next quote prices
  // the cart without it instead of showing the last pre-error total), and
  // the backend's own message is kept for display.
  useEffect(() => {
    if (!appliedDiscountCode || !quoteErrored) return;
    const code = getDomainErrorCode(quoteRawError);
    if (code == null || !DISCOUNT_ERROR_CODES.has(code)) return;
    setDiscountError(getDomainErrorMessage(quoteRawError) ?? t("Nieprawidłowy kod rabatowy"));
    setAppliedDiscountCode("");
  }, [appliedDiscountCode, quoteErrored, quoteRawError]);
  // Any other quote failure (sold out, seat conflict, ...) — never show a
  // stale total next to an enabled checkout button.
  const quoteBlocked = quoteHasTickets && quoteErrored && !quotePending;

  // Clearing the cart drops the applied discount too — re-adding tickets
  // should require re-entering the code, not silently reapply the old one.
  useEffect(() => {
    if (totalCount === 0 && appliedDiscountCode !== "") setAppliedDiscountCode("");
  }, [totalCount, appliedDiscountCode]);

  const change = (id: number, delta: number, max: number) =>
    setCounts((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(max, (prev[id] ?? 0) + delta)),
    }));

  const applyDiscount = () => {
    const code = discountCode.trim();
    if (!code) return;
    setDiscountError(null);
    setAppliedDiscountCode(code);
  };

  return (
    <PageShell>
      <div className="grid gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:py-10">
        {/* LEFT: banner + info */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="section-chip">{event.city}</span>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="size-4" /> {formatEventDateTime(event.date_from)}
            </p>
          </div>

          <h1 className="font-display text-2xl font-bold uppercase leading-tight md:text-4xl">
            {event.name} — {event.city}
          </h1>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start">
            <EventImage
              src={event.cover_url}
              srcset={event.cover_srcset}
              sizes="(min-width: 1024px) 18rem, (min-width: 416px) 24rem, 100vw"
              alt={`${event.name} — ${t("plakat wydarzenia")}`}
              width={1080}
              height={1440}
              loading="eager"
              className="mx-auto aspect-[3/4] w-full max-w-sm rounded-3xl border border-border lg:mx-0 lg:max-w-none"
            />

            <div className="space-y-4 rounded-3xl border border-border bg-card p-6 md:p-8">
              <h2 className="font-display text-xl font-bold uppercase">{t("O wydarzeniu")}</h2>
              {event.description && (
                // WYSIWYG HTML from the CMS (same as strona.$slug.tsx's page
                // body) — was rendered as a plain-text child before, so
                // every tag showed up literally instead of formatting.
                // Same-origin admin content, not user input.
                <div
                  className="min-w-0 space-y-4 break-words text-sm leading-relaxed text-muted-foreground md:text-base [&_a]:text-primary [&_a]:underline [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:uppercase [&_h2]:text-foreground [&_h2]:first:mt-0 [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mb-4 [&_strong]:text-foreground [&_ul]:list-disc"
                  dangerouslySetInnerHTML={{ __html: normalizeCmsHtml(event.description) }}
                />
              )}

              <dl className="grid gap-4 pt-2 sm:grid-cols-3">
                <Info
                  icon={<MapPin className="size-4" />}
                  label={t("Miejsce")}
                  value={event.place}
                />
                <Info
                  icon={<CalendarDays className="size-4" />}
                  label={t("Termin")}
                  value={formatEventDateTime(event.date_from)}
                />
                <Info
                  icon={<ShieldCheck className="size-4" />}
                  label={t("Bilety")}
                  value={t("Elektroniczne, wysyłane na e-mail")}
                />
              </dl>

              {event.lat != null && event.lng != null && (
                <div className="pt-2">
                  <ClientOnly>
                    <Suspense fallback={null}>
                      <LocationMap lat={event.lat} lng={event.lng} label={event.place} />
                    </Suspense>
                  </ClientOnly>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: ticket groups */}
        <aside className="h-fit space-y-4 rounded-3xl border border-border bg-card p-6 lg:sticky lg:top-28">
          <div>
            <h2 className="font-display text-xl font-bold uppercase">{t("Wybierz bilety")}</h2>
            <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
              {event.name} · {event.city}
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl">
            <button
              type="button"
              onClick={() => setDiscountOpen((v) => !v)}
              className="gradient-brand flex w-full items-center justify-between px-5 py-3 text-left text-sm font-bold uppercase text-primary-foreground"
            >
              {t("Masz kod rabatowy? Kliknij")}
              <ChevronDown
                className={`size-4 shrink-0 transition-transform ${discountOpen ? "rotate-180" : ""}`}
              />
            </button>
            {discountOpen && (
              <div className="space-y-2 bg-secondary p-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={discountCode}
                    onChange={(e) => {
                      setDiscountCode(e.target.value);
                      setAppliedDiscountCode("");
                      setDiscountError(null);
                    }}
                    placeholder={t("Wpisz kod rabatowy")}
                    className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={applyDiscount}
                    disabled={!discountCode.trim() || totalCount === 0}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-bold uppercase text-primary-foreground disabled:opacity-40"
                  >
                    {t("Zastosuj")}
                  </button>
                </div>
                {totalCount === 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t("Wybierz najpierw liczbę biletów.")}
                  </p>
                )}
                {discountState === "not-applicable" && (
                  <p className="text-xs text-muted-foreground">
                    {t("Ten kod nie dotyczy wybranych biletów.")}
                  </p>
                )}
                {discountState === "applied" && (
                  <p className="text-xs font-semibold text-primary">
                    {t("Zastosowano rabat — %s", { params: [quote?.discount?.info ?? ""] })}
                  </p>
                )}
                {discountError && <p className="text-xs text-destructive">{discountError}</p>}
              </div>
            )}
          </div>

          <ul className="divide-y divide-border">
            {event.ticket_groups.map((group) => (
              <GroupRow
                key={group.id}
                group={group}
                count={
                  seatedGroupIds.has(group.id)
                    ? (seatsByGroup[group.id]?.length ?? 0)
                    : (counts[group.id] ?? 0)
                }
                seated={seatedGroupIds.has(group.id)}
                onChange={(d) => change(group.id, d, group.available_count)}
              />
            ))}
          </ul>

          {seatMap.type !== "none" && (
            <button
              type="button"
              onClick={openSeatModal}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border px-4 py-3 text-sm font-bold uppercase text-foreground transition-colors hover:border-primary"
            >
              {totalSelectedSeats > 0
                ? t(
                    totalSelectedSeats === 1
                      ? "Wybrano %s miejsce — zmień"
                      : "Wybrano %s miejsc — zmień",
                    {
                      params: [totalSelectedSeats],
                    },
                  )
                : t("Wybierz miejsca na planie sali")}
            </button>
          )}

          <ul className="space-y-3 border-t border-border pt-4">
            <AddonRow
              label={t("Chcę otrzymać również bilet SMS")}
              checked={sms}
              onToggle={() => setSms((v) => !v)}
              price={quotePending ? undefined : quote?.additional_costs.sms}
              currency={quote?.currency ?? event.currency}
            />
            <AddonRow
              label={t("Zamawiam kolekcjonerski bilet z wysyłką")}
              checked={delivery}
              onToggle={() => setDelivery((v) => !v)}
              price={quotePending ? undefined : quote?.additional_costs.delivery}
              currency={quote?.currency ?? event.currency}
            />
            <AddonRow
              label={t("Zamawiam specjalny bilet prezentowy")}
              checked={giftTicket}
              onToggle={() => setGiftTicket((v) => !v)}
              price={quotePending ? undefined : quote?.additional_costs.gift}
              currency={quote?.currency ?? event.currency}
            />
            {/* Event-level extras are priced per ticket — the list price is
                known up front, so it's shown even before anything is ticked. */}
            {(event.additional_cost_params ?? []).map((param) => (
              <AddonRow
                key={param.id}
                label={param.label}
                hint={`${formatPrice(param.price, event.currency)} / ${t("bilet")}`}
                checked={costParamIds.includes(param.id)}
                onToggle={() =>
                  setCostParamIds((prev) =>
                    prev.includes(param.id)
                      ? prev.filter((id) => id !== param.id)
                      : [...prev, param.id],
                  )
                }
                price={quotePending || totalCount === 0 ? undefined : param.price * totalCount}
                currency={quote?.currency ?? event.currency}
              />
            ))}
          </ul>

          <div className="border-t border-border pt-4">
            {totalCount === 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  {t("0 biletów")}
                </span>
                <span className="font-display text-xl font-bold">
                  {formatPrice(0, event.currency)}
                </span>
              </div>
            ) : quotePending ? (
              <p className="text-right text-sm text-muted-foreground">{t("Liczenie…")}</p>
            ) : quoteBlocked || !quote ? (
              <p className="text-sm font-semibold text-destructive">
                {getDomainErrorMessage(quoteRawError) ??
                  t("Nie udało się przeliczyć ceny. Spróbuj ponownie.")}
              </p>
            ) : (
              <PriceBreakdown quote={quote} showTicketLines={false} />
            )}
          </div>

          {totalCount === 0 || quotePending || quoteBlocked || !quote ? (
            <span
              aria-disabled
              className="gradient-brand-soft block w-full rounded-full px-6 py-4 text-center text-sm font-bold uppercase text-primary-foreground opacity-40"
            >
              {t("Przejdź do płatności")}
            </span>
          ) : (
            <Link
              to="/wydarzenia/$tagSlug/$eventSlug/zamowienie"
              params={{ tagSlug, eventSlug }}
              search={{
                tickets,
                seats: seatsByGroup,
                discount: appliedDiscountCode,
                sms: sms ? 1 : 0,
                delivery: delivery ? 1 : 0,
                ticket_as_gift: giftTicket ? 1 : 0,
                additional_cost_params: additionalCostParams,
              }}
              className="gradient-brand-soft block w-full rounded-full px-6 py-4 text-center text-sm font-bold uppercase text-primary-foreground"
            >
              {t("Przejdź do płatności")}
            </Link>
          )}

          <Link
            to="/znajdz-bilet"
            className="block text-center text-xs uppercase tracking-wide text-muted-foreground hover:text-foreground"
          >
            {t("Masz już bilet? Znajdź go")}
          </Link>
        </aside>
      </div>

      {seatMap.type !== "none" && (
        <Dialog open={seatModalOpen} onOpenChange={setSeatModalOpen}>
          <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("Wybierz miejsca")}</DialogTitle>
              <DialogDescription>
                {event.name} · {event.city}
              </DialogDescription>
            </DialogHeader>

            <SeatPicker
              seatMap={seatMap}
              selectedByGroup={draftSeats}
              occupiedSeatIds={occupiedSeatIds}
              onToggleSeat={toggleDraftSeat}
            />

            <DialogFooter className="items-center gap-3 sm:justify-between">
              <span className="text-sm text-muted-foreground sm:mr-auto">
                {draftSelectedSeats}{" "}
                {draftSelectedSeats === 1 ? t("zaznaczone miejsce") : t("zaznaczonych miejsc")}
              </span>
              <button
                type="button"
                onClick={() => setSeatModalOpen(false)}
                className="rounded-full border border-border px-6 py-2.5 text-sm font-bold uppercase text-foreground transition-colors hover:border-primary"
              >
                {t("Anuluj")}
              </button>
              <button
                type="button"
                onClick={confirmSeats}
                className="gradient-brand rounded-full px-6 py-2.5 text-sm font-bold uppercase text-primary-foreground"
              >
                {t("Zatwierdź")}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

function GroupRow({
  group,
  count,
  seated,
  onChange,
}: {
  group: EventTicketGroupSummary;
  count: number;
  seated: boolean;
  onChange: (delta: number) => void;
}) {
  const soldOut = group.status !== TICKET_GROUP_STATUS.ACTIVE || group.available_count <= 0;

  return (
    <li className="flex gap-4 py-5">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-display text-sm font-bold uppercase">{group.name}</p>
        <p className="pt-1 text-base font-bold text-primary">
          {/* Older API deployments don't send the fee fields yet — fall back
              to the base price rather than "0.00". */}
          {formatPrice(group.price_with_service ?? group.price, group.currency)}
        </p>
        {(group.service_amount ?? 0) > 0 && (
          <p className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
            {t("w tym opłata serwisowa %s", {
              params: [formatPrice(group.service_amount ?? 0, group.currency)],
            })}
          </p>
        )}
        {soldOut && (
          <p className="text-[0.65rem] uppercase tracking-wide text-destructive">
            {t("Wyprzedane")}
          </p>
        )}
        {seated && (
          <p className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
            {t("Wybierz miejsca na planie sali poniżej")}
          </p>
        )}
      </div>

      {seated ? (
        <span className="flex h-fit items-center font-display text-sm font-bold">
          {t(count === 1 ? "%s miejsce" : "%s miejsc", { params: [count] })}
        </span>
      ) : (
        <div className="flex h-fit items-center gap-2">
          <button
            aria-label={t("Usuń %s", { params: [group.name] })}
            onClick={() => onChange(-1)}
            disabled={count === 0}
            className="flex size-8 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-muted disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
          <span className="w-6 text-center font-display text-sm font-bold">{count}</span>
          <button
            aria-label={t("Dodaj %s", { params: [group.name] })}
            onClick={() => onChange(1)}
            disabled={soldOut || count >= group.available_count}
            className="gradient-brand flex size-8 items-center justify-center rounded-full text-primary-foreground disabled:opacity-40"
          >
            <Plus className="size-4" />
          </button>
        </div>
      )}
    </li>
  );
}

function AddonRow({
  label,
  checked,
  onToggle,
  price,
  currency,
  hint,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
  currency: string;
  /** Only known once the live quote resolves with this flag set — no static price list exists. */
  price: number | undefined;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
        />
        <span className="flex-1">
          {label}
          {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
        </span>
        {checked && price != null && price > 0 && (
          <span className="shrink-0 font-semibold text-primary">
            +{formatPrice(price, currency)}
          </span>
        )}
      </label>
    </li>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-secondary p-4">
      <dt className="flex items-center gap-2 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
        {icon} {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
