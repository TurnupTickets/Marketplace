# Plan: strzałka „do góry” na stronie głównej

## Context
Karta „Brakuje strzałki go to top na stronie głównej” nie ma opisu. Strona główna jest długa (wyróżnione, promo, slidery tagów, stopka) i nie ma szybkiego powrotu na górę. Dodajemy pływający przycisk ze strzałką. Pojawia się po przewinięciu poniżej sekcji wyróżnionych (tak wynika z triage), a kliknięcie przewija na początek strony.

## Założenia (zamiast pytań z `/10x-plan`)
1. Złożoność: LOW. Jedna faza.
2. Tylko strona główna (`/`), bez podstron.
3. „Poniżej sekcji wyróżnionych” oznacza, że cała sekcja schowała się pod przyklejonym nagłówkiem. Po powrocie w górę przycisk znika.
4. Gdy nie ma wyróżnionych wydarzeń (sekcja się nie renderuje), próg to jedna wysokość okna.
5. Nie ma makiety, więc styl bierzemy ze strony: okrągły przycisk 44 px z gradientem marki (`gradient-brand`, `glow-brand`) i białą ikoną `ArrowUp` z lucide, w prawym dolnym rogu. Bez napisu.
6. Przewijanie jest płynne, a przy `prefers-reduced-motion` natychmiastowe (bez animacji pojawiania).
7. Etykieta dostępności to nowy klucz `t("Wróć na górę")`.
8. Bez nowych zależności.

## Current State Analysis
- `src/routes/index.tsx`: strona główna ma `TopBar`, `main` i `SiteFooter`.
- `src/components/turnup/FeaturedGrid.tsx:68-75`: zwraca `null` bez wydarzeń, w przeciwnym razie `<section>` bez `id`.
- `src/components/turnup/TopBar.tsx:50`: `header` jest `sticky top-0 z-50`.
- Nakładki mają `z-40`, `z-50` i `z-[100]` (przełącznik języka, wyszukiwarka), więc przycisk dostaje `z-30`.
- W repo nie ma jeszcze żadnej obsługi przewijania pionowego. Wzorzec czystej logiki z testem: `src/lib/row-scroll.ts`.
- `vitest.config.ts`: środowisko `node`, tylko `src/**/*.test.ts`. Nie ma testów komponentów ani Playwrighta.

## Desired End State
Na `/` przycisk jest niewidoczny na górze strony, pojawia się po minięciu wyróżnionych i przewija na górę. Ukryty nie łapie fokusu ani kliknięć. Działa na mobile i desktopie.

## What We're NOT Doing
Podstrony i `PageShell`, pasek postępu przewijania, zmiany w API i w CMS, nowe narzędzia testowe.

## Phase 1: przycisk „Wróć na górę”

### Changes Required:

#### 1. Próg widoczności
**File**: `src/lib/scroll-top.ts` i `src/lib/scroll-top.test.ts` (nowe)
**Intent**: Czysta funkcja decydująca, czy pokazać przycisk.
**Contract**: `shouldShowScrollTop({ anchorBottom, headerBottom, scrollY, viewportHeight }): boolean`. Gdy `anchorBottom` to liczba: `anchorBottom <= headerBottom`. Gdy `null`: `scrollY > viewportHeight`.

#### 2. Komponent
**File**: `src/components/turnup/ScrollTopButton.tsx` (nowy)
**Intent**: Pływający przycisk zgodny z założeniami 5-7.
**Contract**:
- Prop `anchorId`. Start w stanie ukrytym (zgodność hydracji z SSR).
- W `useEffect`: pomiar od razu (przywrócona pozycja przewinięcia), potem na `scroll` (passive) i `resize`, z usunięciem listenerów przy odmontowaniu. `headerBottom` to dół elementu `header`.
- Ukryty: `invisible opacity-0 translate-y-2`. Przejście z `motion-reduce:transition-none`.
- `type="button"`, `aria-label={t("Wróć na górę")}`, widoczny `focus-visible` ring.
- `fixed bottom-4 right-4 z-30`, od `md` `bottom-6 right-6`.
- Klik: `window.scrollTo({ top: 0, behavior })`, gdzie `behavior` zależy od `matchMedia("(prefers-reduced-motion: reduce)")`. Fokus przechodzi na `main` z `preventScroll`, żeby nie zginął razem ze znikającym przyciskiem.

#### 3. Podpięcie
**File**: `src/components/turnup/FeaturedGrid.tsx`, `src/routes/index.tsx`
**Intent**: Dać sekcji kotwicę i wyrenderować przycisk tylko na stronie głównej.
**Contract**: `<section id="featured">`; w `Home` `<ScrollTopButton anchorId="featured" />`; `main` dostaje `tabIndex={-1}` i `outline-none`.

### Success Criteria:

#### Automated Verification:
- Testy progu przechodzą: sekcja widoczna, dokładnie na krawędzi nagłówka, powyżej; brak sekcji przed i po jednej wysokości okna
- `npx tsc --noEmit && npm run lint && npm test && npm run build` przechodzi

#### Manual Verification:
- Mobile i desktop: przycisk pojawia się po minięciu wyróżnionych, znika przy powrocie, przewija na górę
- Wygląd pasuje do strony i nie zasłania linków w stopce
- Klawiatura: ukryty przycisk jest pomijany, widoczny ma ring i działa na Enter

## Testing Strategy
- Jednostkowo: `src/lib/scroll-top.test.ts`.
- Przed zmianami uruchamiam komplet bramek na stanie bazowym (`origin/dev`) i porównuję liczby testów przed i po. Jeśli coś już tam nie przechodzi, zgłaszam to i nie naprawiam przy okazji.
- Zachowania w przeglądarce nie da się tu zweryfikować (brak Playwrighta i przeglądarki), więc zostaje w punktach manualnych. Testowa baza danych nie jest potrzebna.

## Ryzyka
- **Check CI „i18n keys” będzie czerwony** po dodaniu klucza, dopóki fixture `storefront_translations.json` w repo CMS nie zostanie wygenerowany na nowo (`npm run i18n:keys` z CMS obok). Nie mam tam dostępu. Do tego czasu inne języki widzą etykietę po polsku (tylko czytniki ekranu). Zapiszę to w opisie PR.
- Przycisk może na wąskim ekranie przykryć prawy dolny róg treści. Do sprawdzenia ręcznie.
- Dane produkcyjne, dane osobowe, płatności, schemat i kontrakty API: bez zmian, to samo UI.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands.
>
> Adaptacja: po zmianach build to `npm run build:dev`, nie `npm run build`. Ten drugi czyta `.env.production` i podczas prerenderu odpytuje API produkcyjne (przy pomiarze stanu bazowego firewall to zablokował).

### Phase 1: przycisk „Wróć na górę”

#### Automated

- [x] 1.1 Testy progu przechodzą — bacd820
- [x] 1.2 `npx tsc --noEmit`, lint, testy i build przechodzą — bacd820

#### Manual

- [ ] 1.3 Pojawianie, znikanie i przewijanie na mobile i desktopie
- [ ] 1.4 Wygląd zgodny ze stroną, stopka niezasłonięta
- [ ] 1.5 Obsługa klawiaturą
