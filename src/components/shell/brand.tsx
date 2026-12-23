"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/** FocusFlow mark: a minimal hourglass built from two soft triangles. */
export function BrandMark({ className }: { className?: string }) {
  // Unique gradient ids per instance: a duplicated id would resolve to the first
  // match in the document, which may sit inside a hidden (display: none) subtree.
  const id = useId().replace(/:/g, "");
  const bg = `ff-mark-bg-${id}`;
  const glass = `ff-mark-glass-${id}`;
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-8 shrink-0", className)}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--brand-2)" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill={`url(#${bg})`} />
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="8.5"
        fill="none"
        stroke="var(--brand)"
        strokeOpacity="0.35"
      />
      <path
        d="M10 8.5h12c.6 0 .9.7.5 1.1L17.2 15a1.6 1.6 0 0 0 0 2l5.3 5.4c.4.4.1 1.1-.5 1.1H10c-.6 0-.9-.7-.5-1.1l5.3-5.4a1.6 1.6 0 0 0 0-2L9.5 9.6c-.4-.4-.1-1.1.5-1.1Z"
        fill="none"
        stroke={`url(#${glass})`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M12.6 21.6 16 18.4l3.4 3.2Z" fill="var(--sand)" />
      <circle cx="16" cy="16.9" r="0.8" fill="var(--sand)" />
    </svg>
  );
}

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      {!collapsed && (
        <span className="text-[15px] font-semibold tracking-tight">
          Focus<span className="text-brand">Flow</span>
        </span>
      )}
    </span>
  );
}
