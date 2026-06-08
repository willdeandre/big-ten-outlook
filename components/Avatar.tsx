"use client";

import { useState } from "react";

// A circular (or rounded) image that walks a fallback chain on load error:
//   headshot → team logo → colored initials.
// Headshots are cover-cropped from the top; logos are contained & centered.
export function Avatar({
  name,
  src,
  fallbackSrc = null,
  color = null,
  size = 36,
  rounded = "full",
  className = "",
}: {
  name: string;
  src: string | null;
  fallbackSrc?: string | null;
  color?: string | null;
  size?: number;
  rounded?: "full" | "lg";
  className?: string;
}) {
  const sources = [src, fallbackSrc].filter((s): s is string => !!s);
  const [step, setStep] = useState(0);
  const current = step < sources.length ? sources[step] : null;

  const accent = color ?? "#374151"; // gray-700 when we have no team color
  const radius = rounded === "full" ? 9999 : Math.round(size * 0.28);
  const isLogo = current?.includes("teamlogos");

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 align-middle ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: `linear-gradient(160deg, ${accent}33, #0b0f17)`,
        boxShadow: `inset 0 0 0 1px ${accent}66`,
      }}
      title={name}
    >
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          onError={() => setStep((s) => s + 1)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: isLogo ? "contain" : "cover",
            objectPosition: isLogo ? "center" : "top center",
            padding: isLogo ? Math.round(size * 0.14) : 0,
          }}
        />
      ) : (
        <span
          style={{ fontSize: Math.round(size * 0.38), fontWeight: 600, color: "#e5e7eb" }}
        >
          {initials}
        </span>
      )}
    </span>
  );
}
