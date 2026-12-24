import {
  BadgeCheck,
  Banknote,
  CalendarClock,
  CircleX,
  FileText,
  Hourglass,
  Info,
  Mail,
  Stamp,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/components/ui/tone";

export interface CategoryStyle {
  tone: Tone;
  icon: LucideIcon;
  /** `before`: something to do until that day. `on`: something happens that day. */
  dateKind: "before" | "on";
}

const FALLBACK: CategoryStyle = { tone: "neutral", icon: Mail, dateKind: "on" };

/** Green = good news, red = refusal, amber = the agency has something to do, cyan = follow-up. */
const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  acceptance: { tone: "success", icon: BadgeCheck, dateKind: "before" },
  refusal: { tone: "danger", icon: CircleX, dateKind: "before" },
  documents_requested: { tone: "warning", icon: FileText, dateKind: "before" },
  payment_requested: { tone: "warning", icon: Banknote, dateKind: "before" },
  deadline: { tone: "warning", icon: Hourglass, dateKind: "before" },
  interview_invitation: { tone: "warning", icon: CalendarClock, dateKind: "on" },
  visa_update: { tone: "info", icon: Stamp, dateKind: "on" },
  refund: { tone: "info", icon: Undo2, dateKind: "on" },
  info: { tone: "neutral", icon: Info, dateKind: "on" },
  other: FALLBACK,
};

export function getCategoryStyle(category?: string | null): CategoryStyle {
  return (category && CATEGORY_STYLES[category]) || FALLBACK;
}
