import React, { useId } from 'react';

// ─── Spinner de marca ────────────────────────────────────────────────────────
// La V se dibuja sola: el trazo recorre brazo → vértice → brazo y sigue de largo
// hasta borrarse, así que nunca insinúa un porcentaje (las esperas son
// indeterminadas).
//
// Los keyframes viven en index.css y NO en Framer Motion a propósito:
// TenantProvider y AuthProvider se montan en main.jsx, fuera del <LazyMotion>
// de App.jsx, y ahí un `m.*` renderiza pero no anima — justo en las dos
// pantallas que más se miran.
//
// El menta sale del robot del favicon, el único activo de marca del proyecto.

const ACCENT   = '#63f1c5';
const ACCENT_2 = '#a855f7';
const GLOW     = 'rgba(99, 241, 197, 0.55)';

const VeeSpinner = ({ size = 40, label, layout = 'stack' }) => {
  // Dos spinners en la misma pantalla compartirían el degradado sin esto.
  const uid = useId().replace(/:/g, '');
  const blur = Math.max(2, Math.round(size * 0.13));
  const inline = layout === 'inline';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ? undefined : 'Cargando'}
      className={`flex items-center ${inline ? 'flex-row gap-3' : 'flex-col gap-4'}`}
    >
      <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
        {size >= 32 && (
          <span
            aria-hidden="true"
            className="animate-vee-aura pointer-events-none absolute -inset-2 rounded-full"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${GLOW} 0%, transparent 70%)`,
              filter: `blur(${blur * 2}px)`,
            }}
          />
        )}

        <svg viewBox="0 0 24 24" fill="none" width={size} height={size} className="relative">
          <defs>
            <linearGradient id={`vee-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={ACCENT} />
              <stop offset="1" stopColor={ACCENT_2} />
            </linearGradient>
          </defs>
          <path
            d="M4 5 L12 19 L20 5"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-slate-900/10 dark:stroke-white/10"
          />
          <path
            d="M4 5 L12 19 L20 5"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            stroke={`url(#vee-${uid})`}
            className="animate-vee-draw"
            style={{ filter: `drop-shadow(0 0 ${blur}px ${GLOW})` }}
          />
        </svg>
      </span>

      {label && (
        <span className={`font-semibold uppercase tracking-widest text-slate-400 dark:text-white/30 ${inline ? 'text-[0.7rem]' : 'text-xs'}`}>
          {label}
        </span>
      )}
    </div>
  );
};

export default VeeSpinner;
