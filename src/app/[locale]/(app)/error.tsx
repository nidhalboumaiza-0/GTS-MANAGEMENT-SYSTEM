"use client";

import { RouteErrorFallback } from "@/components/layout/route-error-fallback";

export default function AppRouteError({ error, reset }: { error: Error; reset: () => void }) {
  return <RouteErrorFallback error={error} reset={reset} />;
}
