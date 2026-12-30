import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { shouldShowScrollTop } from "@/lib/scroll-top";
import { t } from "@/lib/i18n";

/** Floating "back to top" button, shown after scrolling past `#anchorId`. */
export function ScrollTopButton({ anchorId }: { anchorId: string }) {
  // Hidden on the server and on the first client render (hydration).
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => {
      const anchor = document.getElementById(anchorId);
      const header = document.querySelector("header");
      setVisible(
        shouldShowScrollTop({
          anchorBottom: anchor?.getBoundingClientRect().bottom ?? null,
          headerBottom: header?.getBoundingClientRect().bottom ?? 0,
          scrollY: window.scrollY,
          viewportHeight: window.innerHeight,
        }),
      );
    };

    // Right away too: the browser may restore a scrolled position.
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [anchorId]);

  const scrollToTop = () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The button hides on the way up; don't let focus vanish with it.
    document.querySelector("main")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={t("Wróć na górę")}
      // Outline, not ring: `glow-brand` owns box-shadow. z-30 stays under
      // the header, language menu and search modal.
      className={`gradient-brand glow-brand fixed bottom-4 right-4 z-30 flex size-11 items-center justify-center rounded-full text-primary-foreground transition-[opacity,translate,visibility] duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none md:bottom-6 md:right-6 ${
        visible ? "visible translate-y-0 opacity-100" : "invisible translate-y-2 opacity-0"
      }`}
    >
      <ArrowUp className="size-5" strokeWidth={2.5} aria-hidden />
    </button>
  );
}
