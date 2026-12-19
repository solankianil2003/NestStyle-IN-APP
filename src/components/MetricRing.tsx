import React from 'react';

interface MetricRingProps {
  valuePct: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  trackColor?: string;
  strokeColor?: string;
}

export function MetricRing({
  valuePct,
  size = 54,
  strokeWidth = 5,
  label,
  trackColor = 'rgba(255,255,255,0.2)',
  strokeColor = '#34D399',
}: MetricRingProps) {
  const clamped = Math.max(0, Math.min(100, valuePct));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold font-mono-num">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
