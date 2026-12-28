# Plan: looping slider for homepage events (limit of 6)

## Context
The client reports that the homepage "events slider" shows only 6 events and should be an infinite slider.

**Where a 6 comes from:** `src/components/turnup/FeaturedGrid.tsx` (the "Wyróżnione" section) destructures `const [a, b, c, d, e, f = c] = events`. Everything after the 6th featured event is silently dropped. It is a static grid: on desktop two groups of 3 (6 events), on mobile only one group (3 events).

The other homepage rows (`SectionRow.tsx`, one per tag) already scroll horizontally and render every event they receive. The frontend has no `slice`, query param or pagination on `/homepage`.

**Outcome:** every featured event returned by the API is reachable in a looping slider that keeps the current 1 big + 2 small tile layout.

## Assumptions (please correct at G2)
1. **Please confirm first:** the "slider" in the card is the **Wyróżnione** section, because it is the only place in this repo with a limit of exactly 6. It is a static grid today, while the tag rows are what actually scrolls. An API cap of 6 events per tag would match the card too. If you meant the tag rows, this plan is wrong. The number of `featured` and of `tag_sliders[].events` that NewCms returns would settle it.
2. "Infinity slider" means wrap-around looping by swipe, drag, arrows and keyboard. **No autoplay.**
3. Tag rows (`SectionRow`) stay as they are.
4. **Not verified:** whether NewCms caps `featured` in `GET /homepage`. That code is not in this workspace. If it caps at 6, this change makes those 6 loop, but showing more needs a separate NewCms change. **Please check the NewCms homepage endpoint.**

## Changes
1. **New `src/lib/featured-slides.ts`**: pure `toFeaturedSlides(events)` returning groups of 3 in API order.
   - 0 events → `[]`.
   - 1–3 events → one group, no repeats.
   - More than 3 → an incomplete last group is filled from the start of the list (7 events → `[1,2,3] [4,5,6] [7,1,2]`).
   - With 2 or 3 groups, the whole sequence is repeated once (2 → 4 slides, 3 → 6). Embla cannot loop 2 half-width slides on desktop, and 3 sit right on its threshold.
2. **`src/components/turnup/FeaturedGrid.tsx`**
   - Replace the destructuring and two fixed columns with the existing `Carousel`, `CarouselContent`, `CarouselItem` from `src/components/ui/carousel.tsx` (Embla 8.6, already a dependency).
   - Options: `{ loop: true, align: "start" }`. Items: `basis-full md:basis-1/2`. Spacing is `-ml-3 md:-ml-4` on `CarouselContent` and `pl-3 md:pl-4` on `CarouselItem` (not a flex `gap`, which would break the loop seam).
   - Add `touch-pan-y` to the track so vertical swipes still scroll the page.
   - Use the slide index as the React key, because events repeat.
   - Reuse `FeaturedGroup`, `BIG_SIZES` and `SMALL_SIZES` unchanged (tile widths stay the same). `priority` only on the first slide.
   - Add `CarouselPrevious`/`CarouselNext`, placed inside the section edges and hidden when disabled (`disabled:hidden`). Label them with `aria-label={t("Poprzednia")}` / `t("Następna")`. Both keys already exist, so the CMS translation fixture does not change.
   - A single group (1–3 events) is centred on desktop.
   - Keep the "no featured events → no section" behaviour.
3. **`src/components/ui/carousel.tsx`**: no change expected.

### Small number of events
| Featured | Slides | Desktop and mobile |
|---|---|---|
| 1–3 | 1 | static, no arrows |
| 4–6 | 4 (2 groups, twice) | loops |
| 7–9 | 6 (3 groups, twice) | loops |
| 10+ | 4 or more | loops |

### Visible differences to accept
- Order becomes sequential (1,2,3 | 4,5,6). Today the desktop left group holds events 1, 2 and 5.
- With 4–9 events, groups repeat while scrolling. With a count not divisible by 3, some tiles also repeat to fill the last group.
- Repeated cards add duplicate links and tab stops.
- With 1–3 events, desktop shows one centred group. Today 3 events also repeat the 3rd as a big tile on the right, and 1–2 events sit on the left.

## Tests
- New `src/lib/featured-slides.test.ts`: 0, 1, 3, 4, 6, 7, 9, 10 and 13 events; slide counts as in the table; order kept; every event appears; no repeats for 3 or fewer.
- Vitest runs in the `node` environment on `*.test.ts` only, so there are no component tests and I add no test dependencies. The slider behaviour itself is not covered by automated tests.

## Run 2 steps and quality gates
1. Create/check out `aitp/6ipZzeps-nie-dzialajacy-slider-wydarzen-na-stroni` (it does not exist locally yet).
2. Run `npx tsc --noEmit && npm run lint && npm test && npm run build` on the untouched base to record the baseline. No DB is involved.
3. Run `/10x-init` (`context/` is missing) and save this plan as `context/changes/featured-infinite-slider/plan.md`.
4. Implement, then run the same four commands and report before/after numbers. Pre-existing failures are reported, not fixed here.
5. Check the slider with mock data (`VITE_API_URL` unset) at 3, 6 and 7+ featured events by editing the mock seeds temporarily, without committing that edit. If no browser is available, report the visual behaviour as unverified and ask the developer to check the preview.
6. Consult the `reviewer` subagent, commit, push only the feature branch and open a **draft** PR. No merge.

## Risks
- **Production:** the homepage is buyer-facing. Mitigation: draft PR, plus a manual desktop and mobile check before merge (swipe, vertical page scroll over the slider, no accidental card click after a drag).
- **Personal data, payments:** not touched.
- **Shared schema/contracts:** no API or type change. A NewCms cap (assumption 4) would be a separate task with `shared_schema_area` risk.
