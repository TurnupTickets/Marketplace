# Plan: większy tytuł „Wyróżnione” i czytelne flagi języków

## Context
Karta zgłasza dwie rzeczy: tytuł „Wyróżnione” nad dużym sliderem na stronie głównej jest słabo widoczny, a flagi języków w nagłówku są małe i nie pasują do reszty strony. Czcionkę i flagi ma dobrać ocena w duchu `frontend-design`.

## Diagnoza
- `FeaturedGrid.tsx`: tytuł to `text-sm` (14 px) z szerokim spacingiem (nagłówki podstron mają `text-3xl md:text-5xl`).
- `LanguageSwitcher.tsx`: flaga to emoji z CMS (`lang.flag`) w `text-sm`. Wygląd emoji zależy od systemu, a Windows zamiast flag pokazuje litery „PL”/„GB”.
- `Space Grotesk` (font nagłówków) nie ma cyrylicy, więc ukraiński tytuł dostaje font zastępczy.

## Założenia
1. Skill `frontend-design:frontend-design` nie jest dostępny w kontenerze (`Unknown skill`). Czcionka i flagi dobrane bez niego.
2. Brak designu z docelowym rozmiarem. Przyjęte: 24 px na mobile i 36 px od `md`.
3. Czcionka tylko dla tego tytułu: Unbounded 700 (polskie znaki i cyrylica).
4. Kolory tytułu bez zmian (`foreground`).
5. CMS przysyła flagę jako emoji (tak jest w typach i mocku).

## Zmiany
1. `src/components/turnup/FeaturedGrid.tsx`: `h2` → `font-featured text-2xl md:text-4xl`, `tracking-[0.04em]`, `mb-4 md:mb-6`.
2. `src/styles.css`: token `--font-featured` w `@theme inline`.
3. `src/routes/__root.tsx`: `family=Unbounded:wght@700` w linku Google Fonts.
4. Nowy `src/components/turnup/FlagIcon.tsx`: okrągłe SVG dla PL, UA, GB; rozpoznanie po emoji; nieznana flaga → emoji; `aria-hidden`; bez nowej zależności.
5. `src/components/turnup/LanguageSwitcher.tsx`: flaga zamiast „globus + emoji” (mobile `size-6`, desktop `size-7`); bez języka globus; nieznana flaga: globus i emoji; na liście `size-6`.

## Testy i bramki
- Nowy `src/components/turnup/FlagIcon.test.ts` (`renderToStaticMarkup`, środowisko `node`).
- Przed i po: `npx tsc --noEmit && npm run lint && npm test && npm run build`. Baza danych nie jest używana.

## Ryzyka
- Wygląd niezweryfikowany (brak przeglądarki w kontenerze): sprawdzić mobile, desktop, język ukraiński i otwartą listę języków.
- Dodatkowy krój do pobrania; przy `display=swap` chwilowy font zastępczy.
- Tylko UI: bez API, płatności, danych osobowych.
- Poza zakresem: `--font-sans` wskazuje „Rubik”, a ładowany jest „DM Sans”.
