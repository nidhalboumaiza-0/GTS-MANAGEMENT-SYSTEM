"use client";

import * as React from "react";

export function Sparkline({
  values,
  ariaLabel,
  className = "h-8 w-20",
}: {
  values: number[];
  ariaLabel: string;
  className?: string;
}) {
  const gradId = React.useId();
  if (values.length === 0) return null;

  const pts = values.length === 1 ? [values[0], values[0]] : values;
  const max = Math.max(...pts, 1);
  const min = Math.min(...pts, 0);
  const span = Math.max(max - min, 1);
  const width = 100;
  const height = 32;
  const coords = pts.map((v, idx) => {
    const x = pts.length <= 1 ? 0 : (idx / (pts.length - 1)) * width;
    const y = height - 4 - ((v - min) / span) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePoints = coords.join(" ");
  const areaPoints = `0,${height} ${linePoints} ${width},${height}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`${className} shrink-0 overflow-visible rtl:-scale-x-100`}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke="var(--color-chart-1)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
}
