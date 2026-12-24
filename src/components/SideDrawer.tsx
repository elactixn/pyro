import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../state/useGameStore';
import { ActiveModal } from '../types/pyro';

interface SideDrawerTab {
  id: ActiveModal;
  label: string;
}

interface SideDrawerProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  groupTabs?: SideDrawerTab[];
  footer?: React.ReactNode;
  onClose?: () => void;
  children: React.ReactNode;
}

/**
 * Unified right-hand frosted-glass drawer leaving the main 3D canvas unobstructed.
 * Only one drawer is ever mounted at a time via store.activeModal; clicking the 3D canvas closes it.
 */
export const SideDrawer: React.FC<SideDrawerProps> = ({
  title,
  subtitle,
  icon,
  groupTabs,
  footer,
  onClose,
  children,
}) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const handleClose = () => {
    if (onClose) onClose();
    else setActiveModal('none');
  };

  return (
    <aside
      onPointerDown={(e) => e.stopPropagation()}
      className="pyro-drawer fixed top-12 right-0 z-30 flex h-[calc(100vh-116px)] w-[min(460px,42vw)] min-w-[380px] max-md:w-[92vw] max-md:min-w-0 flex-col overflow-hidden text-[#F4F6FA]"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-[#F5A623]">{icon}</span>}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-[#F4F6FA]">{title}</h2>
            {subtitle && <p className="truncate text-[11px] text-[#9AA5B8]">{subtitle}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="shrink-0 rounded-lg p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA]"
          aria-label="Close drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Optional Group Switcher Tabs */}
      {groupTabs && groupTabs.length > 0 && (
        <div className="shrink-0 flex flex-wrap items-center gap-1 border-b border-white/10 bg-black/25 px-3 py-1.5">
          {groupTabs.map((tab) => {
            const active = activeModal === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveModal(tab.id)}
                className={`flex-1 min-w-0 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F5A623] text-[#0B0D14]'
                    : 'text-[#9AA5B8] hover:bg-white/8 hover:text-[#F4F6FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Scrollable Drawer Body */}
      <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
        {children}
      </div>

      {/* Optional Sticky Footer */}
      {footer && (
        <div className="shrink-0 border-t border-white/10 bg-[#0A0F1A]/95 px-4 py-3">
          {footer}
        </div>
      )}
    </aside>
  );
};
