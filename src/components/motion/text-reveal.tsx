"use client";

import { motion } from "motion/react";
import { EASE_OUT_SOFT } from "@/lib/motion";

/**
 * Word-by-word blur/fade reveal for headings. The full text stays available to
 * assistive technology; the animated words are hidden from it.
 */
export function TextReveal({
  text,
  as: Tag = "span",
  className,
  delay = 0,
  gap = 0.05,
}: {
  text: string;
  as?: "span" | "h1" | "h2" | "p";
  className?: string;
  delay?: number;
  gap?: number;
}) {
  const words = text.split(" ");
  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <motion.span
        aria-hidden="true"
        initial="hidden"
        animate="show"
        variants={{
          show: { transition: { staggerChildren: gap, delayChildren: delay } },
        }}
      >
        {words.map((word, index) => (
          <motion.span
            key={`${word}-${index}`}
            className="inline-block whitespace-pre"
            variants={{
              hidden: { opacity: 0, y: "0.35em", filter: "blur(8px)" },
              show: {
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                transition: { duration: 0.6, ease: EASE_OUT_SOFT },
              },
            }}
          >
            {index < words.length - 1 ? `${word} ` : word}
          </motion.span>
        ))}
      </motion.span>
    </Tag>
  );
}
