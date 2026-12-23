"use client";

import { animate } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const defaultFormat = (value: number) => Math.round(value).toLocaleString();

/**
 * Counts from the previous value (0 on mount) to `value`. Text is written
 * directly to the DOM so counting does not re-render React. With reduced or
 * no motion the final value is shown immediately.
 */
export function AnimatedNumber({
  value,
  format = defaultFormat,
  duration = 1.1,
  className,
}: {
  value: number;
  format?: (value: number) => string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef<number | null>(null);
  const formatRef = useRef(format);
  const motion = useEffectiveMotion();

  useLayoutEffect(() => {
    formatRef.current = format;
  });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = previous.current ?? 0;
    previous.current = value;
    if (motion !== "full" || from === value) {
      node.textContent = formatRef.current(value);
      return;
    }
    node.textContent = formatRef.current(from);
    const controls = animate(from, value, {
      duration,
      ease: EASE_OUT_SOFT,
      onUpdate: (latest) => {
        node.textContent = formatRef.current(latest);
      },
    });
    return () => controls.stop();
  }, [value, duration, motion]);

  return (
    <span ref={ref} className={cn("tabular", className)}>
      {format(value)}
    </span>
  );
}
