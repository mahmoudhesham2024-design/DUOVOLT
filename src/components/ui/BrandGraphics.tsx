import React from 'react';

export const HeroAmbientGraphic: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 420 180"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="dv-wave" x1="0" y1="0" x2="420" y2="180" gradientUnits="userSpaceOnUse">
        <stop stopColor="rgb(var(--color-accent))" stopOpacity="0.55" />
        <stop offset="1" stopColor="rgb(var(--color-accent-strong))" stopOpacity="0.06" />
      </linearGradient>
    </defs>
    <path
      d="M0 140 C 70 110, 120 160, 190 95 C 250 40, 315 110, 420 30"
      stroke="url(#dv-wave)"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <path
      d="M0 165 C 90 130, 165 170, 235 120 C 295 75, 350 125, 420 65"
      stroke="rgb(var(--color-accent) / 0.22)"
      strokeWidth="1.5"
      strokeDasharray="4 6"
    />
    <circle cx="190" cy="95" r="5" fill="rgb(var(--color-accent))" />
    <circle cx="190" cy="95" r="14" fill="rgb(var(--color-accent) / 0.16)" />
    <circle cx="330" cy="76" r="3.5" fill="rgb(var(--color-accent-strong))" />
  </svg>
);

export const RestDayIllustration: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 120 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`select-none ${className}`}
    aria-hidden="true"
  >
    <circle cx="60" cy="40" r="28" stroke="rgb(var(--color-accent) / 0.28)" strokeWidth="2" />
    <path
      d="M66 24C57 24 50 31 50 40C50 49 57 56 66 56C69.5 56 72.7 54.9 75.3 53C67.5 52.5 61.5 46.8 61.5 40C61.5 33.2 67.5 27.5 75.3 27C72.7 25.1 69.5 24 66 24Z"
      fill="rgb(var(--color-accent) / 0.85)"
    />
    <circle cx="84" cy="24" r="2.5" fill="rgb(var(--color-accent))" />
    <circle cx="34" cy="54" r="2" fill="rgb(var(--color-accent) / 0.6)" />
  </svg>
);

export const MiniSparkline: React.FC<{ values: readonly number[]; className?: string }> = ({
  values,
  className = '',
}) => {
  const safe = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const points = safe
    .map((v, idx) => {
      const x = (idx / (safe.length - 1)) * 100;
      const y = 26 - ((v - min) / span) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox="0 0 100 30"
      fill="none"
      className={`h-7 w-full ${className}`}
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="rgb(var(--color-accent))"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const AiCoachOrb: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`dv-ambient-orb ${className}`}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="dv-ai-orb" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgb(var(--color-accent))" stopOpacity="0.95" />
        <stop offset="65%" stopColor="rgb(var(--color-accent-strong))" stopOpacity="0.45" />
        <stop offset="100%" stopColor="rgb(var(--color-accent))" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="28" fill="url(#dv-ai-orb)" />
    <circle cx="32" cy="32" r="14" stroke="rgb(var(--color-accent-contrast) / 0.7)" strokeWidth="1.5" />
    <circle cx="32" cy="32" r="5" fill="rgb(var(--color-accent-contrast))" />
  </svg>
);
