"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/**
 * Re-mounted on every navigation inside the app shell: a short rise only. The
 * page is fully opaque from its first frame, so navigating never blanks the
 * screen; MotionConfig drops the rise when motion is reduced.
 */
export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ y: 6 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
