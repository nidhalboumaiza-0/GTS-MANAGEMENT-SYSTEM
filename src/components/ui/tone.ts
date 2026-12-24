/** Green = good, amber = the agency has something to do, red = refused, cyan = being followed. */
export type Tone = "success" | "danger" | "warning" | "info" | "neutral";

export const TONE_FILL: Record<Tone, string> = {
  success: "border-success-border bg-success-bg text-success-fg",
  danger: "border-danger-border bg-danger-bg text-danger-fg",
  warning: "border-warning-border bg-warning-bg text-warning-fg",
  info: "border-info-border bg-info-bg text-info-fg",
  neutral: "border-border bg-surface-subtle text-muted-foreground",
};

export const TONE_TEXT: Record<Tone, string> = {
  success: "text-success-fg",
  danger: "text-danger-fg",
  warning: "text-warning-fg",
  info: "text-info-fg",
  neutral: "text-muted-foreground",
};
