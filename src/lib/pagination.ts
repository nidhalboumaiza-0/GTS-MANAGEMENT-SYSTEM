/** Reads a `page` search param: a positive integer, 1 when missing or invalid. */
export function parsePageParam(value: unknown): number {
  if (typeof value !== "string") return 1;
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}
