"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  id?: string;
  value?: string;
  onValueChange: (isoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
}

function parseIsoDate(iso?: string): Date | null {
  const match = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildMonthGrid(viewMonth: Date): Array<Date | null> {
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = Array.from({ length: startOffset }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(new Date(year, month, day));
  }
  return cells;
}

function DatePickerCalendarHeader({
  monthLabel,
  onShift,
}: {
  monthLabel: string;
  onShift: (delta: number) => void;
}) {
  const t = useTranslations("ui.datePicker");
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button
        type="button"
        aria-label={t("previousMonth")}
        onClick={() => onShift(-1)}
        className="flex min-h-touch min-w-touch items-center justify-center rounded-sm border border-border bg-surface text-foreground hover:bg-muted sm:min-h-control-sm sm:min-w-control-sm"
      >
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
      </button>
      <span className="text-sm font-semibold text-foreground">{monthLabel}</span>
      <button
        type="button"
        aria-label={t("nextMonth")}
        onClick={() => onShift(1)}
        className="flex min-h-touch min-w-touch items-center justify-center rounded-sm border border-border bg-surface text-foreground hover:bg-muted sm:min-h-control-sm sm:min-w-control-sm"
      >
        <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
      </button>
    </div>
  );
}

function DatePickerDayGrid({
  weekdayLabels,
  monthDays,
  value,
  onPick,
}: {
  weekdayLabels: string[];
  monthDays: Array<Date | null>;
  value?: string;
  onPick: (iso: string) => void;
}) {
  const format = useFormatter();
  return (
    <div className="grid grid-cols-7 gap-1 text-center">
      {weekdayLabels.map((label, idx) => (
        <span key={idx} className="py-1 text-xs font-medium text-muted-foreground">
          {label}
        </span>
      ))}
      {monthDays.map((day, idx) => {
        if (!day) return <span key={`empty-${idx}`} />;
        const iso = toIsoDate(day);
        const isSelected = iso === value;
        return (
          <button
            key={iso}
            type="button"
            onClick={() => onPick(iso)}
            aria-pressed={isSelected}
            className={cn(
              "flex min-h-9 items-center justify-center rounded-sm text-sm tabular-nums transition-colors duration-fast",
              isSelected ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-muted",
            )}
          >
            {format.number(day.getDate())}
          </button>
        );
      })}
    </div>
  );
}

function ClearDateButton({ onClear }: { onClear: () => void }) {
  const t = useTranslations("ui.datePicker");
  return (
    <button
      type="button"
      aria-label={t("clearDate")}
      onClick={onClear}
      className="flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-control border border-border-strong bg-surface text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control sm:min-w-control"
    >
      <X className="size-4" aria-hidden="true" />
    </button>
  );
}

function DatePickerTriggerRow(p: {
  id?: string;
  selectedDate: Date | null;
  placeholder: string;
  clearable: boolean;
  hasError: boolean;
  disabled: boolean;
  className?: string;
  onClear: () => void;
}) {
  const format = useFormatter();

  return (
    <div className={cn("flex w-full items-center gap-2", p.className)}>
      <PopoverPrimitive.Trigger asChild>
        <button
          id={p.id}
          type="button"
          disabled={p.disabled}
          className={cn(
            "flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-control border bg-surface px-3 py-2 text-start text-sm shadow-sm transition-[border-color,box-shadow] duration-fast ease-out focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:min-h-control",
            p.hasError ? "border-danger" : "border-input",
          )}
        >
          <span className={cn("truncate tabular-nums", p.selectedDate ? "text-foreground" : "text-muted-foreground")}>
            {p.selectedDate ? format.dateTime(p.selectedDate, { day: "2-digit", month: "short", year: "numeric" }) : p.placeholder}
          </span>
          <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverPrimitive.Trigger>
      {p.clearable && p.selectedDate && !p.disabled ? <ClearDateButton onClear={p.onClear} /> : null}
    </div>
  );
}

function useDatePickerState(value?: string) {
  const locale = useLocale();
  const selectedDate = parseIsoDate(value);
  const [open, setOpen] = React.useState(false);
  const [viewMonth, setViewMonth] = React.useState<Date>(
    () => selectedDate ?? new Date(2026, 11, 1),
  );
  const weekdayLabels = React.useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(2026, 0, 5 + i)));
  }, [locale]);
  const monthDays = React.useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);

  function onOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen && selectedDate) {
      setViewMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    }
  }

  return { selectedDate, open, setOpen, onOpenChange, viewMonth, setViewMonth, weekdayLabels, monthDays };
}

export function DatePicker(props: DatePickerProps) {
  const t = useTranslations("ui.datePicker");
  const format = useFormatter();
  const s = useDatePickerState(props.value);

  return (
    <PopoverPrimitive.Root open={s.open} onOpenChange={s.onOpenChange}>
      <DatePickerTriggerRow
        id={props.id}
        selectedDate={s.selectedDate}
        placeholder={props.placeholder ?? t("placeholder")}
        clearable={props.clearable ?? true}
        hasError={props.hasError ?? false}
        disabled={props.disabled ?? false}
        className={props.className}
        onClear={() => props.onValueChange("")}
      />
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={4} className="z-dropdown w-72 space-y-3 rounded-card border border-border bg-popover p-3 text-popover-foreground shadow-lg">
          <input
            type="date"
            aria-label={props.placeholder ?? t("placeholder")}
            value={props.value ?? ""}
            onChange={(e) => {
              const next = e.target.value;
              if (next === "" || parseIsoDate(next)) {
                props.onValueChange(next);
                const parsed = parseIsoDate(next);
                if (parsed) s.setViewMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
              }
            }}
            className="min-h-touch w-full rounded-sm border border-input bg-surface px-2.5 py-1.5 text-sm text-foreground tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm"
          />
          <DatePickerCalendarHeader
            monthLabel={format.dateTime(s.viewMonth, { month: "long", year: "numeric" })}
            onShift={(d) => s.setViewMonth((p) => new Date(p.getFullYear(), p.getMonth() + d, 1))}
          />
          <DatePickerDayGrid
            weekdayLabels={s.weekdayLabels}
            monthDays={s.monthDays}
            value={props.value}
            onPick={(iso) => {
              props.onValueChange(iso);
              s.setOpen(false);
            }}
          />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
