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
          className="glass-panel-strong fixed top-4 right-4 z-[80] flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3"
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
                  Update v{status.version} available
                </p>
                <p className="truncate text-[11px] text-white/75">
                  {status.notes || 'New improvements & fixes ready.'}
                </p>
              </>
            )}
            {status.state === 'downloading' && (
              <>
                <p className="text-xs font-semibold text-white">
                  Downloading v{status.version}... {status.progress}%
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
                <p className="text-xs font-semibold text-white">Update ready</p>
                <p className="text-[11px] text-white/75">
                  {status.kind === 'tauri'
                    ? 'Restart Blackmamer Music to apply.'
                    : 'Refresh to load the latest version.'}
                </p>
              </>
            )}
          </div>

          {(status.state === 'available' || status.state === 'ready') && (
            <WhitePillButton compact onClick={() => void applyUpdate()}>
              {status.state === 'ready'
                ? status.kind === 'tauri'
                  ? 'Restart'
                  : 'Refresh'
                : status.kind === 'download'
                ? 'Download'
                : 'Update'}
            </WhitePillButton>
          )}
          <button
            type="button"
            aria-label="Dismiss update"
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
