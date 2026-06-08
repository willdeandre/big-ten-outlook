"use client";

import { useEffect, useState } from "react";

// A Card whose body collapses/expands from its header. Used to tame the long
// methodology reference — each section minimizes independently. Defaults open;
// jumping to its #anchor (from the section nav) auto-expands it.
export function CollapsibleCard({
  id,
  title,
  hint,
  defaultOpen = true,
  children,
  className = "",
}: {
  id?: string;
  title: React.ReactNode;
  hint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    if (!id) return;
    const openIfTarget = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    openIfTarget();
    window.addEventListener("hashchange", openIfTarget);
    return () => window.removeEventListener("hashchange", openIfTarget);
  }, [id]);

  return (
    <div
      id={id}
      className={`scroll-mt-6 rounded-xl border border-gray-800 bg-gray-900/60 ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group flex w-full items-baseline justify-between gap-4 p-5 text-left"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-gray-300 transition-colors group-hover:text-white">
          <svg
            viewBox="0 0 16 16"
            aria-hidden
            className={`h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform duration-200 group-hover:text-gray-300 ${
              open ? "rotate-90" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {title}
        </h2>
        {hint && <span className="shrink-0 text-xs text-gray-600">{hint}</span>}
      </button>
      {open && <div className="-mt-1 px-5 pb-5">{children}</div>}
    </div>
  );
}
