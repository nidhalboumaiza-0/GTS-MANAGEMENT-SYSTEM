"use client";

import * as React from "react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ComboboxOption } from "./combobox";

export function ComboboxSearchBox({
  query,
  placeholder,
  onQueryChange,
  onKeyDown,
}: {
  query: string;
  placeholder: string;
  onQueryChange: (q: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="relative mb-2 flex items-center">
      <Search className="pointer-events-none absolute start-2.5 size-4 text-muted-foreground" aria-hidden="true" />
      <input
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-touch w-full rounded-sm border border-input bg-surface ps-8 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm"
      />
    </div>
  );
}

export function ComboboxOptionsList({
  listboxId,
  filtered,
  value,
  activeIndex,
  emptyText,
  onSelect,
}: {
  listboxId: string;
  filtered: ComboboxOption[];
  value: string;
  activeIndex: number;
  emptyText: string;
  onSelect: (optionValue: string) => void;
}) {
  return (
    <ul id={listboxId} role="listbox" className="max-h-56 overflow-y-auto">
      {filtered.length === 0 ? (
        <li className="px-3 py-4 text-center text-sm text-muted-foreground">{emptyText}</li>
      ) : (
        filtered.map((option, index) => {
          const isSelected = option.value === value;
          return (
            <li key={option.value} role="option" aria-selected={isSelected}>
              <button
                type="button"
                onClick={() => onSelect(option.value)}
                className={cn(
                  "flex min-h-touch w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-start text-sm text-foreground transition-colors duration-fast sm:min-h-control-sm",
                  index === activeIndex ? "bg-muted" : "hover:bg-muted",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.icon ?? null}
                  <span className="truncate">{option.label}</span>
                </span>
                {isSelected ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
              </button>
            </li>
          );
        })
      )}
    </ul>
  );
}
