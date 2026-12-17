import React, { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Download, RefreshCw, X } from 'lucide-react';
import { applyUpdate, dismissUpdate, subscribeUpdateStatus } from '../services/updater';
import type { UpdateStatus } from '../types/music';
import { WhitePillButton } from './GlassButton';

export const UpdateBanner: React.FC = () => {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' });

  useEffect(() => subscribeUpdateStatus(setStatus), []);

  const visible =
    status.state === 'available' || status.state === 'downloading' || status.state === 'ready';

  return (
    <AnimatePresence>
      {visible && (
        <m.div
          initial={{ opacity: 0, y: -18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="glass-panel-strong fixed top-[calc(var(--safe-top)+0.75rem)] right-3 left-3 z-[80] flex items-center gap-3 rounded-2xl px-4 py-3 md:top-4 md:right-4 md:left-auto md:w-full md:max-w-sm"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
            {status.state === 'ready' ? (
              <RefreshCw size={16} />
            ) : (
              <Download size={16} className={status.state === 'downloading' ? 'animate-bounce' : ''} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {status.state === 'available' && (
              <>
                <p className="text-xs font-semibold text-white">
                  Update v{status.version} tersedia
                </p>
                <p className="truncate text-[11px] text-white/75">
                  {status.kind === 'download'
                    ? 'Ketuk Unduh lalu Instal untuk memperbarui.'
                    : status.notes || 'Perbaikan & peningkatan terbaru siap dipasang.'}
                </p>
              </>
            )}
            {status.state === 'downloading' && (
              <>
                <p className="text-xs font-semibold text-white">
                  Mengunduh v{status.version}... {status.progress}%
                </p>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-white transition-all"
                    style={{ width: `${status.progress}%` }}
                  />
                </div>
              </>
            )}
            {status.state === 'ready' && (
              <>
                <p className="text-xs font-semibold text-white">Update siap dipasang</p>
                <p className="truncate text-[11px] text-white/75">
                  {status.kind === 'tauri'
                    ? 'Mulai ulang Blackmamer Music untuk menerapkan.'
                    : 'Muat ulang untuk memakai versi terbaru.'}
                </p>
              </>
            )}
          </div>

          {(status.state === 'available' || status.state === 'ready') && (
            <WhitePillButton compact onClick={() => void applyUpdate()}>
              {status.state === 'ready'
                ? status.kind === 'tauri'
                  ? 'Mulai ulang'
                  : 'Muat ulang'
                : status.kind === 'download'
                ? 'Unduh'
                : 'Update'}
            </WhitePillButton>
          )}
          <button
            type="button"
            aria-label="Tutup notifikasi update"
            onClick={dismissUpdate}
            className="cursor-pointer rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <X size={13} />
          </button>
        </m.div>
      )}
    </AnimatePresence>
  );
};
