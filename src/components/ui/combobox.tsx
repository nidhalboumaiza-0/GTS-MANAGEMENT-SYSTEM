"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { ChevronsUpDown, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ComboboxOptionsList, ComboboxSearchBox } from "./combobox-options";

export interface ComboboxOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  keywords?: string;
}

interface ComboboxProps {
  id?: string;
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

function ComboboxTriggerRow(p: {
  id?: string;
  ariaLabel?: string;
  open: boolean;
  listboxId: string;
  hasError: boolean;
  disabled: boolean;
  clearable: boolean;
  selectedOption?: ComboboxOption;
  placeholder: string;
  clearLabel: string;
  className?: string;
  onClear: () => void;
}) {
  return (
    <div className={cn("flex w-full items-center gap-2", p.className)}>
      <PopoverPrimitive.Trigger asChild>
        <button
          id={p.id} type="button" role="combobox" aria-label={p.ariaLabel}
          aria-expanded={p.open} aria-controls={p.listboxId} aria-invalid={p.hasError} disabled={p.disabled}
          className={cn(
            "flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-control border bg-surface px-3 py-2 text-start text-sm shadow-sm transition-[border-color,box-shadow] duration-fast ease-out focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:min-h-control",
            p.hasError ? "border-danger" : "border-input",
          )}
        >
          <span className={cn("flex min-w-0 items-center gap-2", p.selectedOption ? "text-foreground" : "text-muted-foreground")}>
            {p.selectedOption?.icon ?? null}
            <span className="truncate">{p.selectedOption?.label ?? p.placeholder}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverPrimitive.Trigger>
      {p.clearable && p.selectedOption && !p.disabled ? (
        <button
          type="button"
          aria-label={p.clearLabel}
          onClick={p.onClear}
          className="flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-control border border-border-strong bg-surface text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control sm:min-w-control"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function useComboboxState(options: ComboboxOption[], onValueChange: (val: string) => void) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? options.filter((o) => (o.keywords ?? o.label).toLowerCase().includes(q))
      : options;
  }, [options, query]);

  function handleSelect(optionValue: string) {
    onValueChange(optionValue);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const total = filtered.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((prev) => (total > 0 ? (prev + delta + total) % total : 0));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      handleSelect(filtered[activeIndex].value);
    }
  }

  return { open, setOpen, query, setQuery, activeIndex, setActiveIndex, filtered, handleSelect, handleKeyDown };
}

export function Combobox(props: ComboboxProps) {
  const t = useTranslations("ui.combobox");
  const tCommon = useTranslations("common");
  const listboxId = React.useId();
  const s = useComboboxState(props.options, props.onValueChange);
  const selected = props.options.find((opt) => opt.value === props.value);
  const handleOpenChange = (n: boolean) => { s.setOpen(n); if (n) s.setActiveIndex(0); };
  const handleQuery = (q: string) => { s.setQuery(q); s.setActiveIndex(0); };

  return (
    <PopoverPrimitive.Root open={s.open} onOpenChange={handleOpenChange}>
      <ComboboxTriggerRow
        id={props.id}
        ariaLabel={props["aria-label"]}
        open={s.open}
        listboxId={listboxId}
        hasError={props.hasError ?? false}
        disabled={props.disabled ?? false}
        clearable={props.clearable ?? true}
        selectedOption={selected}
        placeholder={props.placeholder ?? t("placeholder")}
        clearLabel={tCommon("clear")}
        className={props.className}
        onClear={() => props.onValueChange("")}
      />
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={4} className="z-dropdown w-72 rounded-control border border-border bg-popover p-2 text-popover-foreground shadow-lg">
          <ComboboxSearchBox query={s.query} placeholder={props.searchPlaceholder ?? t("searchPlaceholder")} onQueryChange={handleQuery} onKeyDown={s.handleKeyDown} />
          <ComboboxOptionsList listboxId={listboxId} filtered={s.filtered} value={props.value} activeIndex={s.activeIndex} emptyText={props.emptyText ?? t("empty")} onSelect={s.handleSelect} />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
