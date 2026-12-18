"use client";

import { RouteErrorFallback } from "@/components/layout/route-error-fallback";

export default function DashboardError({ error, reset }: { error: Error; reset: () => void }) {
  return <RouteErrorFallback error={error} reset={reset} />;
}
