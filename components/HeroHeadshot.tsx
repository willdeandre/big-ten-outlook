"use client";

import { useState } from "react";

// Large portrait headshot card for detail-page heroes.
// Falls back headshot → team logo → initials, on a team-color backdrop.
export function HeroHeadshot({
  name,
  src,
  logo = null,
  bg,
  accent,
  className = "",
}: {
  name: string;
  src: string | null;
  logo?: string | null;
  bg?: string | null;
  accent: string;
  className?: string;
}) {
  const sources: { url: string; kind: "headshot" | "logo" }[] = [];
  if (src) sources.push({ url: src, kind: "headshot" });
  if (logo) sources.push({ url: logo, kind: "logo" });
  const [step, setStep] = useState(0);
  const current = step < sources.length ? sources[step] : null;

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg ${className}`}
      style={{ background: bg ?? accent, border: `3px solid ${accent}` }}
    >
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current.url}
          alt={name}
          onError={() => setStep((s) => s + 1)}
          className={
            current.kind === "logo"
              ? "absolute inset-0 h-full w-full object-contain p-8"
              : "absolute inset-0 h-full w-full object-cover object-top"
          }
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="font-(family-name:--font-oswald) font-bold leading-none"
            style={{ fontSize: "clamp(48px, 9vw, 96px)", color: accent, opacity: 0.45 }}
          >
            {initials}
          </span>
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(to bottom, rgba(255,255,255,0.06), rgba(0,0,0,0.30))" }}
      />
    </div>
  );
}
