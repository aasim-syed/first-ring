"use client";

import { MotionConfig } from "motion/react";

/** Honour the visitor's reduced-motion setting in every motion/react animation. */
export function Motion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
