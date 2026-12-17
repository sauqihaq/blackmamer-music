import React from 'react';
import { usePlayer } from '../context/PlayerContext';

export const YouTubeStage: React.FC = () => {
  const { currentTrack, attachYouTubeContainer } = usePlayer();
  if (currentTrack?.source !== 'youtube' || !currentTrack.youtubeId) return null;

  // Keep the same iframe host across play, pause, track changes and fullscreen.
  return <div ref={attachYouTubeContainer} hidden />;
};
