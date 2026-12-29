import { useId, type ReactNode } from "react";

/** Square (24×24) artwork, cropped to a circle by the wrapper. */
function PolishFlag() {
  return (
    <>
      <path fill="#fff" d="M0 0h24v12H0z" />
      <path fill="#dc143c" d="M0 12h24v12H0z" />
    </>
  );
}

function UkrainianFlag() {
  return (
    <>
      <path fill="#0057b7" d="M0 0h24v12H0z" />
      <path fill="#ffd700" d="M0 12h24v12H0z" />
    </>
  );
}

function BritishFlag() {
  // Several switchers are on the page at once, so the clip id must be unique.
  const clipId = useId();
  return (
    <>
      <clipPath id={clipId}>
        <path d="M12 12h12v12zv12H0zH0V0zV0h12z" />
      </clipPath>
      <path fill="#012169" d="M0 0h24v24H0z" />
      <path stroke="#fff" strokeWidth="5" d="m0 0 24 24M24 0 0 24" />
      <path
        stroke="#c8102e"
        strokeWidth="3"
        clipPath={`url(#${clipId})`}
        d="m0 0 24 24M24 0 0 24"
      />
      <path stroke="#fff" strokeWidth="8" d="M12 0v24M0 12h24" />
      <path stroke="#c8102e" strokeWidth="5" d="M12 0v24M0 12h24" />
    </>
  );
}

/** Keyed by the emoji the CMS sends in `LanguageResource.flag`. */
const FLAGS = new Map([
  ["🇵🇱", PolishFlag],
  ["🇺🇦", UkrainianFlag],
  ["🇬🇧", BritishFlag],
]);

/**
 * Round SVG flag. Emoji flags look different on every system (Windows shows
 * two letters instead), so known ones are drawn here; any other value is
 * rendered by `fallback`.
 */
export function FlagIcon({
  flag,
  className,
  fallback = null,
}: {
  flag: string;
  className: string;
  fallback?: ReactNode;
}) {
  const Artwork = FLAGS.get(flag?.trim());
  if (!Artwork) return fallback;

  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-foreground/20 ${className}`}
    >
      <svg viewBox="0 0 24 24" className="block size-full">
        <Artwork />
      </svg>
    </span>
  );
}
