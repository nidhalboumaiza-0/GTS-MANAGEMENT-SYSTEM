import { User } from "lucide-react";
import { cn } from "@/lib/utils";

export type AvatarSize = "sm" | "md" | "lg";

const AVATAR_TONES = [
  "border-info-border bg-info-bg text-info-fg",
  "border-success-border bg-success-bg text-success-fg",
  "border-warning-border bg-warning-bg text-warning-fg",
  "border-danger-border bg-danger-bg text-danger-fg",
  "border-border bg-surface-muted text-foreground",
] as const;

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-lg",
};

const ICON_SIZES: Record<AvatarSize, string> = {
  sm: "size-4",
  md: "size-5",
  lg: "size-7",
};

/**
 * Computes up to 2 uppercase initials from a full name (Latin or Arabic letters),
 * ignoring bracketed tags such as "[qa]" or "[demo]".
 */
export function getStudentInitials(fullName: string): string {
  const cleaned = fullName.replace(/\[[^\]]*\]/g, " ").trim();
  const parts = cleaned
    .split(/\s+/)
    .map((tok) => tok.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((tok) => /\p{L}/u.test(tok));
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join("").toLocaleUpperCase();
  }
  const first = Array.from(parts[0])[0] ?? "";
  const last = Array.from(parts[parts.length - 1])[0] ?? "";
  return `${first}${last}`.toLocaleUpperCase();
}

/**
 * Maps a student name/id deterministically to one WCAG-AA token-backed surface pair.
 */
export function getAvatarToneClass(seed: string): string {
  const normalized = seed.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function StudentAvatar({
  name,
  photoUrl,
  seed,
  size = "sm",
  className,
}: {
  name: string;
  photoUrl?: string | null;
  seed?: string;
  size?: AvatarSize;
  className?: string;
}) {
  const initials = getStudentInitials(name);
  const isEmptyPlaceholder = initials === "?";
  const toneClass = isEmptyPlaceholder
    ? "border-border bg-surface-subtle text-muted-foreground"
    : getAvatarToneClass(seed ?? name);

  return (
    <span
      data-slot="student-avatar"
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full border font-semibold",
        SIZE_CLASSES[size],
        photoUrl ? "border-border bg-surface-muted" : toneClass,
        className,
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived private Supabase signed URLs
        <img
          src={photoUrl}
          alt={name}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : isEmptyPlaceholder ? (
        <User className={ICON_SIZES[size]} aria-hidden="true" />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
