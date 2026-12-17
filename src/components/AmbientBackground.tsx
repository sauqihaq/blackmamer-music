import React from 'react';
import { usePlayer } from '../context/PlayerContext';

export const AmbientBackground: React.FC = () => {
  const { settings } = usePlayer();
  const src = settings.liteGlass ? '/brand/vinyl-bg-blur.webp' : '/brand/vinyl-bg.webp';

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050608]">
      <img
        src={src}
        alt=""
        decoding="async"
        className="h-full w-full object-cover object-[50%_56%] select-none"
      />
      {/* Subtle balanced atmospheric vignette so white typography remains crisp */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: `
            radial-gradient(ellipse 90% 80% at 50% 52%, rgba(4, 5, 8, ${settings.bgDim}) 0%, rgba(4, 5, 8, ${
              settings.bgDim + 0.22
            }) 100%),
            linear-gradient(180deg, rgba(4, 5, 8, 0.26) 0%, rgba(4, 5, 8, 0) 20%, rgba(4, 5, 8, 0) 74%, rgba(4, 5, 8, 0.44) 100%)
          `,
        }}
      />
    </div>
  );
};
