# Plan: strzałki w sliderach sekcji na stronie głównej

## Context
Po sprawdzeniu PR #11 (zmergowany do `main`, ta gałąź go zawiera) developer zgłosił: „slider sekcji przewija się, ale brakuje strzałek”.

## Diagnoza
- Sekcje tagów (`src/components/turnup/SectionRow.tsx`) to zwykły poziomy scroll z ukrytym paskiem (`no-scrollbar`) i **bez żadnych strzałek**. Na desktopie z myszą nie widać, że rząd się przewija.
- PR #11 zmienił tylko sekcję „Wyróżnione” (`FeaturedGrid.tsx`), która ma już strzałki w kodzie, gdy wydarzeń jest więcej niż 3.

## Założenia (do korekty przy akceptacji)
1. „Slider sekcji” to **rzędy tagów**. Jeśli chodziło o „Wyróżnione” i tam nie widać strzałek, ten plan jest zły: proszę o informację, na jakim urządzeniu i ile jest tam wydarzeń.
2. Strzałki na desktopie i mobile, tak jak w „Wyróżnionych”.
3. Rzędy **nie zapętlają się**: strzałka znika na początku i na końcu, a obie znikają, gdy karty mieszczą się na ekranie. Swipe i trackpad działają jak dziś.

## Zmiany
1. **Nowy `src/lib/row-scroll.ts`**: czysta funkcja `scrollEdges({ scrollLeft, clientWidth, scrollWidth })` → `{ canPrev, canNext }`, z tolerancją 1 px na zaokrąglenia.
2. **`src/components/turnup/SectionRow.tsx`**:
   - Zostaje natywny scroll i snap (bez przechodzenia na Embla).
   - Opakowanie `relative` i dwa przyciski (`Button` z `components/ui/button`, ikony `ArrowLeft`/`ArrowRight`), w tym samym stylu co w `FeaturedGrid`.
   - Kliknięcie: `scrollBy` o ok. 80% szerokości rzędu, płynnie.
   - Stan strzałek odświeżany przy `scroll` i przez `ResizeObserver` (rząd i jego zawartość).
   - `aria-label={t("Poprzednia")}` / `t("Następna")`: klucze już istnieją, więc tłumaczenia w CMS bez zmian.
3. Zapis planu w `context/changes/6ipZzeps-nie-dzialajacy-slider-wydarzen-na-stroni-r2/plan.md`.

## Testy
- Nowy `src/lib/row-scroll.test.ts`: brak przepełnienia, początek, środek, koniec, ułamkowe piksele.
- Vitest działa tu w środowisku `node`, więc samych przycisków nie pokrywa test automatyczny. Nie dodaję zależności.

## Bramki
1. Przed zmianą: `npx tsc --noEmit && npm run lint && npm test && npm run build` (baseline). Po zmianie to samo, z liczbami przed i po. Baza danych nie jest używana.
2. W kontenerze nie znalazłem przeglądarki, więc **wygląd i działanie strzałek zostaną niezweryfikowane**. Przed mergem trzeba sprawdzić desktop i mobile: pozycję strzałek, znikanie na końcach, przewijanie strony nad rzędem.
3. Review przez subagenta `reviewer`, commit, push tylko gałęzi `…-r2` i **nowy draft PR** z odniesieniem do #11. Bez merge.

## Ryzyko
Strona główna jest widoczna dla kupujących, a strzałka zasłania fragment skrajnej karty. Zmiana dotyczy tylko UI: bez API, płatności i danych osobowych.
