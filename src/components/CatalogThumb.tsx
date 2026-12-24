import React, { useMemo } from 'react';
import { FireworkItem } from '../types/pyro';
import {
  generateCatalogThumb,
  getBakedCatalogThumb,
  getItemCategoryShortLabel,
} from '../utils/generateCatalogThumb';

interface CatalogThumbProps {
  item: FireworkItem;
  className?: string;
  showBadges?: boolean;
}

export const CatalogThumb: React.FC<CatalogThumbProps> = React.memo(
  ({ item, className = '', showBadges = true }) => {
    const src = useMemo(() => {
      return getBakedCatalogThumb(item.id) ?? generateCatalogThumb(item);
    }, [item]);

    const shortLabel = getItemCategoryShortLabel(item);
    const isDrone = shortLabel === 'Drone';

    return (
      <div className={`relative overflow-hidden bg-[#050a18] ${className}`}>
        {src ? (
          <img
            src={src}
            alt={item.name}
            draggable={false}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover select-none"
          />
        ) : (
          <div className="h-full w-full bg-slate-950" />
        )}

        {/* Subtle dark vignette at bottom edge for crisp contrast */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-slate-950/80 to-transparent" />

        {showBadges && (
          <>
            <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-100 tabular-nums backdrop-blur-sm">
              {isDrone ? '360 DRONES' : `${item.caliberInches}"`}
            </span>
            <span
              className={`pointer-events-none absolute top-1.5 right-1.5 rounded px-1.5 py-0.5 text-[9px] font-semibold backdrop-blur-sm ${
                isDrone
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/35'
                  : shortLabel === 'Custom'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/35'
                    : shortLabel === 'Slice'
                      ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35'
                      : 'bg-slate-950/75 text-slate-300'
              }`}
            >
              {shortLabel}
            </span>
          </>
        )}
      </div>
    );
  },
);

CatalogThumb.displayName = 'CatalogThumb';
