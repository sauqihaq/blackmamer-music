import React, { useCallback, useEffect, useRef } from 'react';

interface CircleBtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  label?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
  xl: 'w-14 h-14',
};

export const GlassCircleButton: React.FC<CircleBtnProps> = ({
  size = 'md',
  active = false,
  label,
  className = '',
  children,
  ...rest
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`inline-flex shrink-0 items-center justify-center cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
      SIZE_MAP[size]
    } ${active ? 'glass-white-btn' : 'glass-circle'} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

interface WhitePillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  compact?: boolean;
}

export const WhitePillButton: React.FC<WhitePillProps> = ({
  compact = false,
  className = '',
  children,
  ...rest
}) => (
  <button
    type="button"
    className={`glass-white-btn inline-flex items-center justify-center gap-2 font-semibold cursor-pointer disabled:opacity-45 ${
      compact ? 'px-4 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

interface GlassPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export const GlassPillButton: React.FC<GlassPillProps> = ({
  active = false,
  className = '',
  children,
  ...rest
}) => (
  <button
    type="button"
    aria-pressed={active}
    className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer transition ${
      active
        ? 'glass-white-btn font-semibold'
        : 'glass-card text-white/90 hover:text-white'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

interface GlassToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}

export const GlassToggle: React.FC<GlassToggleProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ${
      checked
        ? 'border-white/75 bg-white/25'
        : 'border-white/25 bg-black/40'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)] transition-transform duration-200 ${
        checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

interface SpotlightTiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tilt?: boolean;
  disabled?: boolean;
}

/**
 * Lightweight 3D tilt + interactive cursor spotlight glass card.
 * Uses direct CSS custom properties (no React re-renders on mousemove!).
 */
export const SpotlightTiltCard: React.FC<SpotlightTiltCardProps> = ({
  tilt = false,
  disabled = false,
  className = '',
  children,
  style,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const frame = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (disabled || window.matchMedia('(prefers-reduced-motion: reduce), (hover: none)').matches) return;
      pointer.current.x = e.clientX;
      pointer.current.y = e.clientY;
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = pointer.current.x - rect.left;
        const y = pointer.current.y - rect.top;
        el.style.setProperty('--mx', x + 'px');
        el.style.setProperty('--my', y + 'px');
        el.style.setProperty('--spot-opacity', '1');
        if (tilt) {
          const rx = ((y / rect.height) - 0.5) * -5;
          const ry = ((x / rect.width) - 0.5) * 5;
          el.style.transform = `perspective(720px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        }
      });
    },
    [tilt, disabled]
  );

  const handleLeave = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--spot-opacity', '0');
    if (tilt) {
      el.style.transform = 'perspective(720px) rotateX(0deg) rotateY(0deg) translateZ(0)';
    }
  }, [tilt]);

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transition: 'transform 180ms ease-out, border-color 180ms ease, box-shadow 180ms ease',
        ...style,
      }}
      className={`glass-card glass-spotlight min-w-0 overflow-hidden ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
