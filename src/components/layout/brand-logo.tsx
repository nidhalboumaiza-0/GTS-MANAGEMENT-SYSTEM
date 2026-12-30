"use client";

import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogoMark({
  logoUrl,
  alt,
  size = "md",
  className,
}: {
  logoUrl?: string | null;
  alt: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const boxClass = size === "sm" ? "size-8" : size === "lg" ? "size-11" : "size-9";
  const iconClass = size === "sm" ? "size-4" : size === "lg" ? "size-6" : "size-5";

  if (logoUrl) {
    return (
      <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface", boxClass, className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={alt} className="h-full w-full object-contain p-0.5" />
      </span>
    );
  }

  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground", boxClass, className)}>
      <GraduationCap className={iconClass} aria-hidden="true" />
    </span>
  );
}
