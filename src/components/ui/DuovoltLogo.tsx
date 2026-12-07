import React from 'react';

interface DuovoltLogoProps {
  size?: number;
  className?: string;
}

/**
 * Bespoke DUOVOLT geometric emblem representing "TWO MINDS. ONE DRIVE."
 * Twin interlocking voltage bolts that adapt dynamically to Telemetry, Atelier, and Neutral themes.
 */
export const DuovoltLogo: React.FC<DuovoltLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="rgb(var(--color-surface-elevated))"
        stroke="rgb(var(--color-accent) / 0.45)"
        strokeWidth="2"
      />
      {/* Left Mind Bolt */}
      <path
        d="M17 16H29.5L22 32.5H30.5L17.5 49L22.5 34.5H13.5L17 16Z"
        fill="rgb(var(--color-accent))"
      />
      {/* Right Mind Bolt — interlocking surge */}
      <path
        d="M35.5 15H49.5L40.5 31H50L34 49.5L39 34H30L35.5 15Z"
        fill="rgb(var(--color-accent-strong))"
        fillOpacity="0.92"
      />
      {/* Subtle unifying drive arc */}
      <path
        d="M15 54C25 57.5 39 57.5 49 54"
        stroke="rgb(var(--color-accent) / 0.55)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};
