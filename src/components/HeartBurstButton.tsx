import React, { useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Heart } from 'lucide-react';
import { GlassCircleButton } from './GlassButton';

interface HeartBurstButtonProps {
  liked: boolean;
  onToggle: () => void;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  activeStyle?: 'white' | 'glass';
}

const PARTICLES = [
  { x: -16, y: -14, s: 0.7 },
  { x: 0, y: -22, s: 0.9 },
  { x: 16, y: -14, s: 0.75 },
  { x: 20, y: 2, s: 0.6 },
  { x: 12, y: 16, s: 0.65 },
  { x: -12, y: 16, s: 0.65 },
  { x: -20, y: 2, s: 0.6 },
];

export const HeartBurstButton: React.FC<HeartBurstButtonProps> = ({
  liked,
  onToggle,
  size = 'sm',
  activeStyle = 'glass',
}) => {
  const [burstKey, setBurstKey] = useState(0);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!liked) setBurstKey((k) => k + 1);
    onToggle();
  };

  const iconSize = size === 'xs' ? 12 : size === 'sm' ? 14 : size === 'md' ? 16 : 18;
  const isWhiteActive = activeStyle === 'white' && liked;

  return (
    <div className="relative inline-flex items-center justify-center">
      <GlassCircleButton
        size={size}
        active={isWhiteActive}
        label={liked ? 'Remove from Liked' : 'Save to Liked'}
        onClick={handleClick}
      >
        <m.span
          key={liked ? 'liked' : 'unliked'}
          initial={{ scale: 0.75 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22 }}
          className="inline-flex items-center justify-center"
        >
          <Heart
            size={iconSize}
            className={
              isWhiteActive
                ? 'fill-[#090a0d] text-[#090a0d]'
                : liked
                ? 'fill-white text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.65)]'
                : 'text-white/90'
            }
          />
        </m.span>
      </GlassCircleButton>

      <AnimatePresence>
        {burstKey > 0 && liked && (
          <div
            key={burstKey}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            {PARTICLES.map((p, i) => (
              <m.span
                key={i}
                initial={{ opacity: 0.95, scale: 0.3, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: p.s, x: p.x, y: p.y }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.52, ease: 'easeOut' }}
                className="absolute h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
              />
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
