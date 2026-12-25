import {
  Activity,
  Bell,
  Network,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Terminal,
  Waves,
  X,
} from 'lucide-react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type { NavView, ZoneFilter } from '../types/security';

interface SidebarProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  activeAlertCount: number;
  zoneFilter: ZoneFilter;
  onZoneFilterChange: (zone: ZoneFilter) => void;
  openMobile: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'topology', label: 'Topology', icon: Network },
  { id: 'flows', label: 'Live Flows', icon: Waves },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'thresholds', label: 'Thresholds', icon: SlidersHorizontal },
  { id: 'agent', label: 'Agent & Rules', icon: Terminal },
  { id: 'mobile', label: 'Mobile Apps', icon: Smartphone },
];

export function Sidebar({
  activeView,
  onNavigate,
  activeAlertCount,
  zoneFilter,
  onZoneFilterChange,
  openMobile,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0E1319] border-r border-slate-200 dark:border-[#1E2631]">
      {/* Brand header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-[#1E2631] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('overview');
            onCloseMobile();
          }}
          className="inline-flex items-center gap-2.5 text-slate-900 dark:text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shield className="w-5 h-5 text-blue-600 dark:text-blue-500 shrink-0" />
          <span className="font-display font-bold text-[15px] tracking-tight">
            SentinelWin
          </span>
        </button>

        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={onCloseMobile}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary navigation" className="px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-blue-50 dark:bg-[#172130] text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161D26] hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.id === 'alerts' && activeAlertCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {activeAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quick Zone Filter Section */}
      <div className="px-4 py-4 border-t border-slate-200 dark:border-[#1E2631] mt-1">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
          Zone Scope
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onZoneFilterChange('all');
              onCloseMobile();
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
              zoneFilter === 'all'
                ? 'bg-slate-100 dark:bg-[#1A222D] text-slate-900 dark:text-slate-100 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All Zones
          </button>
          {ZONE_ORDER.map((z) => {
            const meta = ZONE_META[z];
            const active = zoneFilter === z;
            return (
              <button
                key={z}
                type="button"
                onClick={() => {
                  onZoneFilterChange(z);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 dark:bg-[#1A222D] text-slate-900 dark:text-slate-100 font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: meta.accentHex }}
                  />
                  {meta.label}
                </span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  {z === 'sector' ? '10.10/16' : z === 'intranet' ? '172.16/16' : '192.168.240/22'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Platform footer info */}
      <div className="mt-auto px-5 py-4 border-t border-slate-200 dark:border-[#1E2631] text-[11px] text-slate-500 dark:text-slate-400">
        <div className="font-medium text-slate-700 dark:text-slate-300">
          Windows 10 Pro x64
        </div>
        <div className="font-mono text-[10.5px] mt-0.5 tabular-nums">
          Build 22H2 · 9 endpoints
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {openMobile && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full shadow-xl z-10">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
