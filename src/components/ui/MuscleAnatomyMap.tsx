import React from 'react';
import { useI18n } from '@/app/providers/I18nProvider';

export type AnatomyMuscle =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'calves'
  | 'core';

interface MuscleAnatomyMapProps {
  activeMuscles: readonly string[];
  compact?: boolean;
  className?: string;
}

const KNOWN_MUSCLES: readonly AnatomyMuscle[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'calves',
  'core',
];

/**
 * High-craft bespoke front + back human physique SVG map.
 * Dynamically glows/pulses targeted muscle groups using theme CSS variables.
 */
export const MuscleAnatomyMap: React.FC<MuscleAnatomyMapProps> = ({
  activeMuscles,
  compact = false,
  className = '',
}) => {
  const { t } = useI18n();
  const activeSet = new Set(activeMuscles.map((m) => m.toLowerCase()));
  const highlightedList = KNOWN_MUSCLES.filter((m) => activeSet.has(m));

  const fillFor = (muscle: AnatomyMuscle) =>
    activeSet.has(muscle) ? 'rgb(var(--color-accent))' : 'rgb(var(--color-ink-muted) / 0.16)';

  const strokeFor = (muscle: AnatomyMuscle) =>
    activeSet.has(muscle) ? 'rgb(var(--color-accent))' : 'rgb(var(--color-border) / 0.65)';

  const pulseClass = (muscle: AnatomyMuscle) =>
    activeSet.has(muscle) ? 'dv-muscle-active' : '';

  return (
    <div className={`flex flex-col items-center gap-3 ${className}`}>
      <div className="grid w-full max-w-[320px] grid-cols-2 items-center gap-4">
        {/* FRONT VIEW */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 140 280"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={compact ? 'h-44 w-auto' : 'h-56 w-auto'}
            role="img"
            aria-label={t('anatomy.frontView')}
          >
            {/* Head & Neck silhouette */}
            <circle cx="70" cy="24" r="14" fill="rgb(var(--color-ink-muted) / 0.14)" stroke="rgb(var(--color-border))" strokeWidth="1.5" />
            <rect x="63" y="38" width="14" height="10" rx="4" fill="rgb(var(--color-ink-muted) / 0.14)" />

            {/* Shoulders (Front Delts) */}
            <ellipse cx="42" cy="58" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="1.4" className={pulseClass('shoulders')} />
            <ellipse cx="98" cy="58" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="1.4" className={pulseClass('shoulders')} />

            {/* Chest (Pectorals) */}
            <path d="M48 54 C48 49, 68 49, 69 56 L69 76 C59 79, 49 74, 48 66 Z" fill={fillFor('chest')} stroke={strokeFor('chest')} strokeWidth="1.4" className={pulseClass('chest')} />
            <path d="M92 54 C92 49, 72 49, 71 56 L71 76 C81 79, 91 74, 92 66 Z" fill={fillFor('chest')} stroke={strokeFor('chest')} strokeWidth="1.4" className={pulseClass('chest')} />

            {/* Core (Abs & Obliques) */}
            <rect x="56" y="80" width="28" height="44" rx="8" fill={fillFor('core')} stroke={strokeFor('core')} strokeWidth="1.4" className={pulseClass('core')} />
            <line x1="70" y1="82" x2="70" y2="122" stroke="rgb(var(--color-canvas) / 0.45)" strokeWidth="1.2" />
            <line x1="58" y1="95" x2="82" y2="95" stroke="rgb(var(--color-canvas) / 0.45)" strokeWidth="1.2" />
            <line x1="58" y1="109" x2="82" y2="109" stroke="rgb(var(--color-canvas) / 0.45)" strokeWidth="1.2" />

            {/* Biceps */}
            <rect x="29" y="68" width="12" height="30" rx="6" fill={fillFor('biceps')} stroke={strokeFor('biceps')} strokeWidth="1.4" className={pulseClass('biceps')} />
            <rect x="99" y="68" width="12" height="30" rx="6" fill={fillFor('biceps')} stroke={strokeFor('biceps')} strokeWidth="1.4" className={pulseClass('biceps')} />

            {/* Forearms */}
            <rect x="25" y="102" width="10" height="34" rx="5" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="1.4" className={pulseClass('forearms')} />
            <rect x="105" y="102" width="10" height="34" rx="5" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="1.4" className={pulseClass('forearms')} />

            {/* Adductors (Inner Thighs) */}
            <path d="M62 134 L69 134 L67 178 L60 174 Z" fill={fillFor('adductors')} stroke={strokeFor('adductors')} strokeWidth="1.2" className={pulseClass('adductors')} />
            <path d="M71 134 L78 134 L80 174 L73 178 Z" fill={fillFor('adductors')} stroke={strokeFor('adductors')} strokeWidth="1.2" className={pulseClass('adductors')} />

            {/* Quads */}
            <path d="M47 132 C47 128, 61 128, 62 135 L60 192 C52 195, 46 188, 46 176 Z" fill={fillFor('quads')} stroke={strokeFor('quads')} strokeWidth="1.4" className={pulseClass('quads')} />
            <path d="M93 132 C93 128, 79 128, 78 135 L80 192 C88 195, 94 188, 94 176 Z" fill={fillFor('quads')} stroke={strokeFor('quads')} strokeWidth="1.4" className={pulseClass('quads')} />

            {/* Calves (Front Tibialis / Lower Leg) */}
            <rect x="48" y="202" width="12" height="52" rx="6" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="1.4" className={pulseClass('calves')} />
            <rect x="80" y="202" width="12" height="52" rx="6" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="1.4" className={pulseClass('calves')} />
          </svg>
          <span className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            {t('anatomy.frontView')}
          </span>
        </div>

        {/* BACK VIEW */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 140 280"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={compact ? 'h-44 w-auto' : 'h-56 w-auto'}
            role="img"
            aria-label={t('anatomy.backView')}
          >
            {/* Head & Neck */}
            <circle cx="70" cy="24" r="14" fill="rgb(var(--color-ink-muted) / 0.14)" stroke="rgb(var(--color-border))" strokeWidth="1.5" />
            <rect x="63" y="38" width="14" height="10" rx="4" fill="rgb(var(--color-ink-muted) / 0.14)" />

            {/* Rear Shoulders */}
            <ellipse cx="42" cy="58" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="1.4" className={pulseClass('shoulders')} />
            <ellipse cx="98" cy="58" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="1.4" className={pulseClass('shoulders')} />

            {/* Back (Traps + Lats + Mid-Back) */}
            <path d="M52 48 L88 48 L95 72 L83 116 L57 116 L45 72 Z" fill={fillFor('back')} stroke={strokeFor('back')} strokeWidth="1.4" className={pulseClass('back')} />
            <line x1="70" y1="50" x2="70" y2="114" stroke="rgb(var(--color-canvas) / 0.45)" strokeWidth="1.2" />

            {/* Triceps */}
            <rect x="29" y="68" width="12" height="30" rx="6" fill={fillFor('triceps')} stroke={strokeFor('triceps')} strokeWidth="1.4" className={pulseClass('triceps')} />
            <rect x="99" y="68" width="12" height="30" rx="6" fill={fillFor('triceps')} stroke={strokeFor('triceps')} strokeWidth="1.4" className={pulseClass('triceps')} />

            {/* Forearms */}
            <rect x="25" y="102" width="10" height="34" rx="5" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="1.4" className={pulseClass('forearms')} />
            <rect x="105" y="102" width="10" height="34" rx="5" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="1.4" className={pulseClass('forearms')} />

            {/* Glutes */}
            <path d="M49 122 C49 118, 69 118, 69 124 L69 144 C59 148, 49 142, 49 134 Z" fill={fillFor('glutes')} stroke={strokeFor('glutes')} strokeWidth="1.4" className={pulseClass('glutes')} />
            <path d="M91 122 C91 118, 71 118, 71 124 L71 144 C81 148, 91 142, 91 134 Z" fill={fillFor('glutes')} stroke={strokeFor('glutes')} strokeWidth="1.4" className={pulseClass('glutes')} />

            {/* Hamstrings */}
            <rect x="49" y="149" width="18" height="44" rx="8" fill={fillFor('hamstrings')} stroke={strokeFor('hamstrings')} strokeWidth="1.4" className={pulseClass('hamstrings')} />
            <rect x="73" y="149" width="18" height="44" rx="8" fill={fillFor('hamstrings')} stroke={strokeFor('hamstrings')} strokeWidth="1.4" className={pulseClass('hamstrings')} />

            {/* Calves (Gastrocnemius) */}
            <ellipse cx="55" cy="222" rx="8" ry="22" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="1.4" className={pulseClass('calves')} />
            <ellipse cx="85" cy="222" rx="8" ry="22" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="1.4" className={pulseClass('calves')} />
          </svg>
          <span className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            {t('anatomy.backView')}
          </span>
        </div>
      </div>

      {/* Active Muscle Pills */}
      {highlightedList.length > 0 ? (
        <div className="flex flex-wrap justify-center gap-1.5">
          {highlightedList.map((m) => (
            <span
              key={m}
              className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {t(`anatomy.muscles.${m}`)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
};
