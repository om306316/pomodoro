import { createElement, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { categoryIcon } from "./appearance";

const SIZES = {
  sm: "size-7 rounded-lg [&_svg]:size-3.5",
  md: "size-9 rounded-xl [&_svg]:size-4",
  lg: "size-12 rounded-2xl [&_svg]:size-5.5",
} as const;

/** The category's icon on a tile tinted with its color. */
export function CategoryGlyph({
  icon,
  color,
  size = "md",
  muted = false,
  className,
}: {
  icon: string;
  color: string;
  size?: keyof typeof SIZES;
  /** Desaturated, for inactive categories. */
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "cat-glyph grid shrink-0 place-items-center transition-[filter,opacity]",
        SIZES[size],
        muted && "opacity-70 grayscale",
        className,
      )}
      style={{ "--cat": color } as CSSProperties}
    >
      {/* Icons are static module-level components looked up by key. */}
      {createElement(categoryIcon(icon), { className: "cat-ink", strokeWidth: 1.9 })}
    </span>
  );
}
