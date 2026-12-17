"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  id?: string;
  value?: string; // ISO YYYY-MM-DD
  onValueChange: (isoDate: string) => void;
  placeholder?: string;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
}

function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DatePicker({
  id,
  value,
  onValueChange,
  placeholder,
  hasError = false,
  disabled = false,
  className,
}: DatePickerProps) {
  const t = useTranslations("ui.datePicker");
  const format = useFormatter();
  const locale = useLocale();
  const selectedDate = parseIsoDate(value);

  const [open, setOpen] = React.useState(false);
  const [viewMonth, setViewMonth] = React.useState<Date>(
    () => selectedDate ?? new Date(2026, 11, 1),
  );

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen && selectedDate) {
      setViewMonth(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
      );
    }
  }

  const weekdayLabels = React.useMemo(() => {
    // Monday-first week (ISO / Tunisia / France standard)
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, idx) =>
      formatter.format(new Date(2026, 0, 5 + idx)),
    );
  }, [locale]);

  const monthDays = React.useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<Date | null> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = format.dateTime(viewMonth, {
    month: "long",
    year: "numeric",
  });

  function shiftMonth(delta: number) {
    setViewMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1),
    );
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <div className={cn("flex w-full items-center gap-2", className)}>
        <PopoverPrimitive.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            className={cn(
              "flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-control border bg-surface px-3 py-2 text-start text-sm shadow-sm transition-[border-color,box-shadow] duration-fast ease-out focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:min-h-control",
              hasError ? "border-danger" : "border-input",
            )}
          >
            <span
              className={cn(
                "truncate tabular-nums",
                selectedDate ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {selectedDate
                ? format.dateTime(selectedDate, {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : (placeholder ?? t("placeholder"))}
            </span>
            <Calendar
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        </PopoverPrimitive.Trigger>
        {selectedDate && !disabled ? (
          <button
            type="button"
            aria-label={t("clearDate")}
            onClick={() => onValueChange("")}
            className="flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-control border border-border-strong bg-surface text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control sm:min-w-control"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          className="z-dropdown w-72 rounded-card border border-border bg-popover p-3 text-popover-foreground shadow-lg"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label={t("previousMonth")}
              onClick={() => shiftMonth(-1)}
              className="flex min-h-touch min-w-touch items-center justify-center rounded-sm border border-border bg-surface text-foreground hover:bg-muted sm:min-h-control-sm sm:min-w-control-sm"
            >
              <ChevronLeft
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
            <span className="text-sm font-semibold text-foreground">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label={t("nextMonth")}
              onClick={() => shiftMonth(1)}
              className="flex min-h-touch min-w-touch items-center justify-center rounded-sm border border-border bg-surface text-foreground hover:bg-muted sm:min-h-control-sm sm:min-w-control-sm"
            >
              <ChevronRight
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdayLabels.map((label, idx) => (
              <span
                key={idx}
                className="py-1 text-xs font-medium text-muted-foreground"
              >
                {label}
              </span>
            ))}

            {monthDays.map((day, idx) => {
              if (!day) {
                return <span key={`empty-${idx}`} />;
              }
              const iso = toIsoDate(day);
              const isSelected = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    onValueChange(iso);
                    setOpen(false);
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex min-h-9 items-center justify-center rounded-sm text-sm tabular-nums transition-colors duration-fast",
                    isSelected
                      ? "bg-primary font-semibold text-primary-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  {format.number(day.getDate())}
                </button>
              );
            })}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
