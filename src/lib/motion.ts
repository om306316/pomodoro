import type { Transition, Variants } from "motion/react";

/** Shared motion vocabulary so springs and easings feel consistent app-wide. */

export const EASE_OUT_SOFT = [0.22, 1, 0.36, 1] as const;

export const springs = {
  /** Selection indicators, toggles, small UI. */
  snappy: { type: "spring", stiffness: 500, damping: 40 },
  /** Cards expanding, panels, layout changes. */
  smooth: { type: "spring", stiffness: 260, damping: 30 },
  /** Large surfaces and cinematic transitions. */
  gentle: { type: "spring", stiffness: 140, damping: 24 },
  /** Cursor-following effects (tilt, magnetic hover). */
  follow: { type: "spring", stiffness: 220, damping: 22, mass: 0.6 },
} satisfies Record<string, Transition>;

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_OUT_SOFT } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.45, ease: EASE_OUT_SOFT } },
};

export function staggerChildren(gap = 0.06, delay = 0): Variants {
  return {
    hidden: {},
    show: { transition: { staggerChildren: gap, delayChildren: delay } },
  };
}

/** Hover lift + press feedback for motion elements (cards, tiles, chips). */
export const pressable = {
  whileHover: { y: -2 },
  whileTap: { scale: 0.97 },
  transition: springs.snappy,
} as const;
