"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

/** Gently fades its children in the first time they scroll into view. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.45, delay: Math.min(delay, 0.15), ease }}
    >
      {children}
    </motion.div>
  );
}

/** Heading. Wrap a word in *asterisks* to set it in accent italics. (No animation — kept calm.) */
export function RevealHeading({
  text,
  as: Tag = "h2",
  className = "",
}: {
  text: string;
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
}) {
  const words = text.split(" ");
  return (
    <Tag className={className}>
      {words.map((raw, i) => {
        const word = raw.replaceAll("*", "");
        const sep = i < words.length - 1 ? " " : "";
        return raw.startsWith("*") ? (
          <span key={i}>
            <span className="italic text-accent-deep">{word}</span>
            {sep}
          </span>
        ) : (
          <span key={i}>{word + sep}</span>
        );
      })}
    </Tag>
  );
}
