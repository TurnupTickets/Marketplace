# Plan: tytuł „WYRÓŻNIONE” i przełącznik języka zgodnie z designem (r2)

## Context
PR #14 jest już w `dev` (commit `a0ad49b`). Po obejrzeniu efektu developer wskazał design z karty HdL7466j, którego w pierwszej iteracji nie miałem. Ta iteracja dopasowuje oba elementy do niego.

## Diagnoza: co jest źle
- Tytuł (`FeaturedGrid.tsx`) jest duży (24/36 px, Unbounded). Ma być mały, w rozmiarze tekstu przycisków w nagłówku, wielkimi literami, rozstrzelony i wyśrodkowany.
- Przełącznik języka (`LanguageSwitcher.tsx`) pokazuje okrągłą flagę. Ma być biały, obrysowy globus i kod języka („PL”), bez flag.

## Założenia
1. Karty HdL7466j nie widzę; opieram się wyłącznie na opisie developera.
2. „Rozmiar tekstu przycisków” to `text-xs md:text-sm`, jak w przyciskach wyszukiwania w `TopBar.tsx`.
3. Czcionka, waga i spacing tytułu wracają do stanu sprzed #14. Unbounded znika w całości. Kolor bez zmian.
4. Kod języka to `lang_code` wielkimi literami: PL, EN, UA.
5. „Bez flag” obejmuje też rozwijaną listę: zostają same nazwy języków.
6. Zanim język zostanie ustalony, widać sam globus (zgodność hydracji).
7. `frontend-design` odradza rozstrzelone wersaliki jako domyślny wybór, ale design developera ma pierwszeństwo.

## Phase 1: zgodność z designem

1. `FeaturedGrid.tsx`, `h2`: `mb-3 text-center font-display text-xs font-bold uppercase tracking-[0.18em] md:text-sm`.
2. `styles.css` i `__root.tsx`: usunąć `--font-featured` i `family=Unbounded`.
3. `src/lib/locale.ts`: `languageCode(lang)` obok `bcp47For`; `lang_code` wielkimi literami, bez języka pusty string.
4. `LanguageSwitcher.tsx`: przycisk to biały `Globe` (`size-5 md:size-6`, `strokeWidth={1.5}`) i kod `text-xs md:text-sm font-semibold`; na liście sama nazwa języka.
5. Usunąć `FlagIcon.tsx` i `FlagIcon.test.ts`.

### Testy i bramki
- `src/lib/locale.test.ts`: `languageCode` dla `pl`, `en`, `ua` i braku języka.
- Usunięcie `FlagIcon.test.ts` zabiera 8 testów.
- Przed i po: `npx tsc --noEmit && npm run lint && npm test && npm run build`.

## Ryzyka
- Wygląd niezweryfikowany (brak przeglądarki w kontenerze).
- Mały tytuł jest mniej widoczny, na co skarżyła się pierwotna karta; przyjmuję, że design rozstrzyga.
- Tylko UI: bez API, płatności i danych osobowych.

## Progress

### Phase 1: zgodność z designem

#### Automated

- [x] 1.1 Testy `languageCode` przechodzą — e253470
- [x] 1.2 `npx tsc --noEmit`, lint, testy i build przechodzą — e253470
- [x] 1.3 W `src` nie ma `FlagIcon`, `font-featured` ani `Unbounded` — e253470

#### Manual

- [ ] 1.4 Tytuł zgodny z designem na mobile i desktopie
- [ ] 1.5 Globus i kod języka zgodne z designem; lista bez flag
