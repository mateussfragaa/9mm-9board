import { BarChart3, CalendarRange, Kanban, Table2, type LucideIcon } from 'lucide-react';
import type { BoardViewKey } from '../board.utils';

interface BoardViewTabConfig {
  key: BoardViewKey;
  label: string;
  icon: LucideIcon;
  enabled: boolean;
  comingSoonLabel?: string;
}

const BOARD_VIEW_TABS: ReadonlyArray<BoardViewTabConfig> = [
  {
    key: 'table',
    label: 'Tabela Principal',
    icon: Table2,
    enabled: true,
  },
  {
    key: 'kanban',
    label: 'Kanban',
    icon: Kanban,
    enabled: true,
  },
  {
    key: 'dashboard',
    label: 'Dashboard',
    icon: BarChart3,
    enabled: false,
    comingSoonLabel: 'Em breve',
  },
  {
    key: 'float',
    label: 'Timeline / Float',
    icon: CalendarRange,
    enabled: false,
    comingSoonLabel: 'Em breve',
  },
];

interface BoardViewTabsProps {
  activeView: BoardViewKey;
  onChangeView: (view: BoardViewKey) => void;
}

export function BoardViewTabs({ activeView, onChangeView }: BoardViewTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Visualizações do board"
      className="flex items-center gap-1 overflow-x-auto border-b border-[#26292E]"
    >
      {BOARD_VIEW_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeView === tab.key;

        if (!tab.enabled) {
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={false}
              disabled
              title={`${tab.label} — Em breve`}
              className="-mb-px inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium text-[#6B7280]/80"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
              {tab.comingSoonLabel && (
                <span className="rounded border border-[#26292E] bg-[#16181A] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#6B7280] uppercase">
                  {tab.comingSoonLabel}
                </span>
              )}
            </button>
          );
        }

        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => {
              if (!isActive) {
                onChangeView(tab.key);
              }
            }}
            className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-xs transition-colors focus:outline-hidden ${
              isActive
                ? 'border-[#FACC15] font-semibold text-[#FACC15]'
                : 'border-transparent font-medium text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
