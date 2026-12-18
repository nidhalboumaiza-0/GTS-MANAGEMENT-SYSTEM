"use client";

import * as React from "react";

const noopSubscribe = () => () => {};

export function useHasMounted(): boolean {
  return React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function subscribeReducedMotion(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

export function CountUpNumber({
  value,
  formatter,
  durationMs = 600,
}: {
  value: number;
  formatter: (n: number) => string;
  durationMs?: number;
}) {
  const mounted = useHasMounted();
  const reducedMotion = usePrefersReducedMotion();
  const [displayValue, setDisplayValue] = React.useState(value);
  const animatedOnceRef = React.useRef(false);

  React.useEffect(() => {
    if (!mounted || reducedMotion || animatedOnceRef.current || value === 0) {
      animatedOnceRef.current = true;
      return;
    }
    animatedOnceRef.current = true;
    const startTs = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(value * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [mounted, reducedMotion, value, durationMs]);

  const shown = reducedMotion || !mounted ? value : displayValue;
  return <span className="tabular-nums">{formatter(shown)}</span>;
}
