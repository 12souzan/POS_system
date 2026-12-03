import { ICONS } from './icons';

/** Faint electricity-themed pattern (bolts, bulbs, plugs, cables, switches) used as a page background. */
export default function BackgroundIcons({ className = 'text-slate-900 opacity-[0.05]' }: { className?: string }) {
  const tile = [
    { n: 'zap', x: 14, y: 16, r: -12, s: 1.9 },
    { n: 'bulb', x: 104, y: 22, r: 10, s: 1.8 },
    { n: 'plug', x: 58, y: 84, r: -8, s: 1.8 },
    { n: 'cable', x: 150, y: 96, r: 14, s: 1.7 },
    { n: 'switch', x: 12, y: 132, r: 6, s: 1.8 },
    { n: 'power', x: 100, y: 150, r: -10, s: 1.6 },
  ];
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden>
      <defs>
        <pattern id="electric-pattern" width="200" height="200" patternUnits="userSpaceOnUse">
          {tile.map((t) => (
            <g key={t.n} transform={`translate(${t.x} ${t.y}) rotate(${t.r} 12 12) scale(${t.s})`}
              fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
              {ICONS[t.n]}
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#electric-pattern)" />
    </svg>
  );
}
