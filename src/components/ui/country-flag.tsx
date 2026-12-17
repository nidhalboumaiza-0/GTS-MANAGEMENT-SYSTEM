import * as React from "react";
import { Globe } from "lucide-react";
import { hasFlag } from "country-flag-icons";
import * as FlagIcons from "country-flag-icons/react/3x2";
import { cn } from "@/lib/utils";

export type CountryFlagSize = "sm" | "md" | "lg";

type FlagSvgComponent = (
  props: React.SVGAttributes<SVGElement>,
) => React.JSX.Element;

const FLAG_MAP = FlagIcons as Record<string, FlagSvgComponent | undefined>;

const SIZE_CLASSES: Record<CountryFlagSize, string> = {
  sm: "w-4",
  md: "w-5",
  lg: "w-6",
};

function normalizeFlagKey(code: string): string {
  return code.trim().toUpperCase().replace(/-/g, "_");
}

/**
 * Decorative 3:2 SVG country flag. Screen readers ignore it because the country name
 * is always rendered alongside it.
 */
export function CountryFlag({
  code,
  size = "md",
  className,
}: {
  code: string;
  size?: CountryFlagSize;
  className?: string;
}) {
  const isoUpper = code.trim().toUpperCase();
  const mapKey = normalizeFlagKey(code);
  const FlagSvg = hasFlag(isoUpper) ? FLAG_MAP[mapKey] : undefined;

  return (
    <span
      aria-hidden="true"
      data-slot="country-flag"
      data-country-code={isoUpper.toLowerCase()}
      className={cn(
        "inline-flex aspect-[3/2] shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted",
        SIZE_CLASSES[size],
        className,
      )}
    >
      {FlagSvg ? (
        <FlagSvg className="size-full object-cover" focusable="false" />
      ) : (
        <Globe className="size-3 text-muted-foreground" />
      )}
    </span>
  );
}

/**
 * Standard flag + localized country name pair.
 */
export function CountryLabel({
  code,
  name,
  size = "md",
  className,
}: {
  code: string;
  name: string;
  size?: CountryFlagSize;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <CountryFlag code={code} size={size} />
      <span className="truncate">{name}</span>
    </span>
  );
}
