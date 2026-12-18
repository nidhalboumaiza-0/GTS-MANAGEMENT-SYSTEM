"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";

export const DEFAULT_PAGE_SIZE = 20;

/**
 * In-memory pagination for lists that are already loaded (filters applied on the client).
 * Goes back to page 1 when `resetKey` changes (by default, when the number of items changes,
 * which is what a new filter or search usually does).
 */
export function useClientPagination<T>(
  items: T[],
  pageSize: number = DEFAULT_PAGE_SIZE,
  resetKey: string | number = items.length,
) {
  const [page, setPage] = React.useState(1);
  const [lastKey, setLastKey] = React.useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setPage(1);
  }
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = React.useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize],
  );
  return {
    pageItems,
    pagination: {
      page: safePage,
      totalPages,
      totalItems: items.length,
      pageSize,
      onPageChange: setPage,
    },
  };
}

/** Builds the href of another page of the current URL, keeping every other filter. */
export function usePageHref(param: string = "page") {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return React.useCallback(
    (page: number) => {
      const next = new URLSearchParams(searchParams.toString());
      if (page <= 1) next.delete(param);
      else next.set(param, String(page));
      const query = next.toString();
      return query ? `${pathname}?${query}` : pathname;
    },
    [pathname, searchParams, param],
  );
}
