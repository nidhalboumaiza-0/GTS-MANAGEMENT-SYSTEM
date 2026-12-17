"use client";

import type { ReactNode } from "react";
import { Direction } from "radix-ui";

interface DirectionProviderProps {
  dir: "ltr" | "rtl";
  children: ReactNode;
}

export function DirectionProvider({ dir, children }: DirectionProviderProps) {
  return <Direction.DirectionProvider dir={dir}>{children}</Direction.DirectionProvider>;
}
