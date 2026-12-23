"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring } from "motion/react";
import type { ComponentProps, PointerEvent, ReactNode } from "react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { springs } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Surface that tilts toward the cursor and lights up under it. Mouse/pen only:
 * touch input keeps the card flat so scrolling and tapping stay predictable.
 * Exposes `--tilt-x` / `--tilt-y` (0–100%) for illumination layers.
 */
export function TiltSurface({
  children,
  className,
  maxTilt = 7,
  style,
  ...props
}: ComponentProps<typeof motion.div> & { maxTilt?: number }) {
  const enabled = useEffectiveMotion() === "full";
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateX = useSpring(0, springs.follow);
  const rotateY = useSpring(0, springs.follow);
  const background = useMotionTemplate`radial-gradient(420px circle at calc(${px} * 100%) calc(${py} * 100%), color-mix(in oklch, var(--tilt-color, var(--ring)) 16%, transparent), transparent 60%)`;

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    px.set(x);
    py.set(y);
    rotateY.set((x - 0.5) * 2 * maxTilt);
    rotateX.set(-(y - 0.5) * 2 * maxTilt);
  };

  const onPointerLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      {...props}
      className={cn("group/tilt relative", className)}
      style={{
        ...style,
        rotateX: enabled ? rotateX : 0,
        rotateY: enabled ? rotateY : 0,
        transformPerspective: 900,
      }}
      onPointerMove={(event) => {
        onPointerMove(event);
        props.onPointerMove?.(event);
      }}
      onPointerLeave={(event) => {
        onPointerLeave();
        props.onPointerLeave?.(event);
      }}
    >
      {enabled && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100"
          style={{ background }}
        />
      )}
      {children as ReactNode}
    </motion.div>
  );
}
