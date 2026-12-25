import { useState } from 'react';
import { Menu, Moon, Pause, Play, Sun, Zap } from 'lucide-react';
import { SCENARIO_CATALOG, ZONE_META } from '../data/seed';
import type { AttackScenarioId, NavView, ZoneFilter } from '../types/security';

interface TopBarProps {
  activeView: NavView;
  zoneFilter: ZoneFilter;
  streaming: boolean;
  onToggleStreaming: () => void;
  onTriggerScenario: (scenarioId: AttackScenarioId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
}

const VIEW_TITLES: Record<NavView, string> = {
  overview: 'Overview',
  topology: 'Topology',
  flows: 'Live Flows',
  alerts: 'Alerts',
  thresholds: 'Thresholds',
  agent: 'Agent & Rules',
  mobile: 'Mobile Apps',
};

export function TopBar({
  activeView,
  zoneFilter,
  streaming,
  onToggleStreaming,
  onTriggerScenario,
  isDark,
  onToggleTheme,
  onOpenMobileMenu,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-[#0B0F14]/95 backdrop-blur-sm border-b border-slate-200 dark:border-[#1E2631] px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161D26] cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {zoneFilter === 'all' ? 'All Zones' : ZONE_META[zoneFilter].label}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {VIEW_TITLES[activeView]}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleStreaming}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {streaming ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{streaming ? 'Live' : 'Paused'}</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Simulate Anomaly</span>
            <span className="sm:hidden">Simulate</span>
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                aria-label="Choose anomaly simulation scenario"
                className="absolute right-0 mt-1.5 w-72 z-50 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg shadow-lg py-1"
              >
                <div className="px-3 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-[#1E2631]">
                  Inject traffic spike to test thresholds
                </div>
                {SCENARIO_CATALOG.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onTriggerScenario(sc.id);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                      <span>{sc.label}</span>
                      <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        {ZONE_META[sc.zone].label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {sc.description}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-1.5 rounded-md border border-slate-200 dark:border-[#242D38] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#18202B] transition-colors cursor-pointer shrink-0"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
