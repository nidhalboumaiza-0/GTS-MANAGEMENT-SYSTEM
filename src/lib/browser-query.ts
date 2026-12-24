export type QueryPatch = Record<string, string | null>;

/**
 * Changes the query string without asking the server for the page again. `useSearchParams` follows,
 * because Next.js listens to the native history methods.
 */
export function updateBrowserQuery(patch: QueryPatch, mode: "push" | "replace" = "replace") {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  const href = `${url.pathname}${url.search}${url.hash}`;
  if (mode === "push") window.history.pushState(null, "", href);
  else window.history.replaceState(null, "", href);
}
