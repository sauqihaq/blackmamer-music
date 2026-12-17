import React from 'react';
import { m } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Coffee,
  Compass,
  Heart,
  Home,
  Library,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import type { AppView } from '../types/music';
import { GlassCircleButton } from './GlassButton';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: React.ElementType }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'liked', label: 'Liked', icon: Heart },
  { id: 'support', label: 'Support', icon: Coffee },
];

export const Sidebar: React.FC = () => {
  const {
    view,
    setView,
    sidebarCollapsed,
    setSidebarCollapsed,
    playlists,
    activePlaylistId,
    openPlaylist,
    setCreatePlOpen,
    likedIds,
    tracks,
  } = usePlayer();
  const activeIndex = NAV_ITEMS.findIndex(item => item.id === view);
  const visibleLikedCount = likedIds.filter((id) => tracks.some((t) => t.id === id)).length;

  if (sidebarCollapsed) {
    return (
      <m.aside
        layout
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className="glass-panel hidden w-[72px] shrink-0 flex-col items-center rounded-[36px] py-3.5 md:flex"
      >
        <button
          type="button"
          title="Blackmamer Music"
          aria-label="Blackmamer Music Home"
          onClick={() => setView('home')}
          className="logo-badge-circle mb-5 flex h-12 w-12 cursor-pointer items-center justify-center overflow-hidden rounded-full p-1 transition hover:scale-105"
        >
          <img
            src="/brand/blackmamer-logo.webp"
            alt="Blackmamer"
            className="w-full object-contain"
          />
        </button>

        <nav className="flex flex-1 flex-col items-center gap-3.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = view === id;
            return (
              <GlassCircleButton
                key={id}
                size="lg"
                active={active}
                label={label}
                onClick={() => setView(id)}
              >
                <Icon
                  size={18}
                  className={active ? 'text-[#090a0d]' : 'text-white'}
                  fill={active && (id === 'home' || id === 'liked') ? '#090a0d' : 'none'}
                />
              </GlassCircleButton>
            );
          })}
        </nav>

        <div className="mt-3 flex flex-col items-center gap-2.5">
          <GlassCircleButton
            size="md"
            active={view === 'settings'}
            label="Settings & Updates"
            onClick={() => setView('settings')}
          >
            <Settings size={16} />
          </GlassCircleButton>
          <GlassCircleButton
            size="sm"
            label="Expand sidebar"
            onClick={() => setSidebarCollapsed(false)}
          >
            <ChevronRight size={14} />
          </GlassCircleButton>
        </div>
      </m.aside>
    );
  }

  return (
    <m.aside
      layout
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
      className="glass-panel hidden w-[238px] shrink-0 flex-col overflow-hidden rounded-[26px] pt-3.5 pb-3 md:flex lg:w-[248px]"
    >
      {/* Top: Exact Blackmamer transparent logo + glossy collapse circle */}
      <div className="mb-4 flex items-center justify-between px-4">
        <button
          type="button"
          onClick={() => setView('home')}
          className="cursor-pointer transition hover:opacity-95"
          title="Blackmamer Music"
        >
          <img
            src="/brand/blackmamer-logo.webp"
            alt="Blackmamer Music"
            className="h-12 w-auto max-w-[162px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          />
        </button>
        <GlassCircleButton
          size="sm"
          label="Collapse sidebar"
          onClick={() => setSidebarCollapsed(true)}
        >
          <ChevronLeft size={15} />
        </GlassCircleButton>
      </div>

      {/* Navigation: signature concave active white tab + directional frosted-silver pills */}
      <nav className="relative flex shrink-0 flex-col gap-3 pl-3.5">
        <span aria-hidden="true" className="nav-tab-active selection-light absolute inset-x-0 top-0 ml-3.5 h-11"
          style={{ transform: `translateY(${Math.max(0, activeIndex) * 3.5}rem)`, opacity: activeIndex < 0 ? 0 : 1 }} />
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative z-[3] flex h-11 cursor-pointer items-center gap-3 px-4 text-left text-[14px] ${
                active
                  ? 'font-semibold text-[#090a0d]'
                  : 'glass-pill-dir mr-3.5 font-medium text-white/92 hover:text-white'
              }`}
            >
              <Icon
                size={17}
                className={active ? 'text-[#090a0d]' : 'text-white'}
                fill={active && (id === 'home' || id === 'liked') ? '#090a0d' : 'none'}
              />
              <span className="flex-1 truncate">{label}</span>
              {id === 'liked' && visibleLikedCount > 0 && (
                <span
                  className={`text-[11px] font-medium ${
                    active ? 'text-black/60' : 'text-white/60'
                  }`}
                >
                  {visibleLikedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="mx-4 my-4 h-px bg-white/20" />

      {/* Playlists */}
      <div className="flex min-h-0 flex-1 flex-col px-3.5">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="text-[10px] font-bold tracking-[0.14em] text-white/75 uppercase">
            Playlists
          </span>
          <GlassCircleButton
            size="xs"
            label="Create new playlist"
            onClick={() => setCreatePlOpen(true)}
          >
            <Plus size={12} />
          </GlassCircleButton>
        </div>

        <div className="glass-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {playlists.map((pl) => {
            const active = view === 'playlist' && activePlaylistId === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => openPlaylist(pl.id)}
                className={`flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-2 py-1.5 text-left transition ${
                  active
                    ? 'bg-white/22 text-white ring-1 ring-white/40'
                    : 'text-white/85 hover:bg-white/12 hover:text-white'
                }`}
              >
                <img
                  src={pl.cover}
                  alt={pl.name}
                  className="h-9 w-9 shrink-0 rounded-lg border border-white/25 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight">{pl.name}</p>
                  <p className="truncate text-[11px] text-white/60">
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Settings & Auto-Update shortcut */}
      <div className="mt-2 px-3.5 pt-1">
        <button
          type="button"
          onClick={() => setView('settings')}
          className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-full px-3.5 text-xs font-medium transition ${
            view === 'settings'
              ? 'glass-white-btn font-semibold'
              : 'glass-pill-dir text-white/85 hover:text-white'
          }`}
        >
          <Settings size={14} />
          <span>Settings & Updates</span>
        </button>
      </div>
    </m.aside>
  );
};
