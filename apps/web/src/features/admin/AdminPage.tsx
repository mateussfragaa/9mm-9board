import { ArrowLeft, FileClock, FolderTree, Shield, Sliders, Users } from 'lucide-react';
import { useState } from 'react';
import { AuditLogsSection } from './components/AuditLogsSection';
import { GroupsSection } from './components/GroupsSection';
import { SettingsSection } from './components/SettingsSection';
import { UsersSection } from './components/UsersSection';

export type AdminTab = 'users' | 'groups' | 'settings' | 'audit';

interface AdminPageProps {
  onBackToBoard: () => void;
  initialTab?: AdminTab;
}

export function AdminPage({ onBackToBoard, initialTab = 'users' }: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  const TABS = [
    {
      id: 'users' as const,
      label: 'Usuários',
      description: 'Gestão de acessos, papéis e pré-cadastros',
      icon: Users,
    },
    {
      id: 'groups' as const,
      label: 'Grupos / Setores',
      description: 'Estrutura de equipes e lideranças da agência',
      icon: FolderTree,
    },
    {
      id: 'settings' as const,
      label: 'Configurações & Segurança',
      description: 'Parâmetros de workspace, Slack e sessões ativas',
      icon: Sliders,
    },
    {
      id: 'audit' as const,
      label: 'Logs de Auditoria',
      description: 'Histórico completo e rastreabilidade de ações',
      icon: FileClock,
    },
  ] as const;

  const currentTabInfo = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header with back button */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#26292E] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              PAINEL ADMINISTRATIVO
            </span>
            <span className="text-[#6B7280]">·</span>
            <span className="inline-flex items-center gap-1 rounded bg-[#FACC15]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FACC15]">
              <Shield className="h-3 w-3" /> ADMIN
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[#F3F4F6]">
            {currentTabInfo.label}
          </h2>
          <p className="text-xs text-[#9CA3AF]">{currentTabInfo.description}</p>
        </div>

        <button
          type="button"
          onClick={onBackToBoard}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#26292E] bg-[#16181A] px-3.5 py-2 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15] sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao 9Board
        </button>
      </div>

      {/* Internal Navigation Tabs */}
      <nav
        aria-label="Seções Administrativas"
        className="flex flex-wrap gap-2 border-b border-[#26292E] pb-3"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
              }}
              className={
                isActive
                  ? 'inline-flex items-center gap-2 rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-bold text-[#0E1012] shadow-sm transition-colors'
                  : 'inline-flex items-center gap-2 rounded-lg border border-[#26292E] bg-[#16181A] px-3.5 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]'
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Section Content */}
      <div className="pt-2">
        {activeTab === 'users' && <UsersSection />}
        {activeTab === 'groups' && <GroupsSection />}
        {activeTab === 'settings' && <SettingsSection />}
        {activeTab === 'audit' && <AuditLogsSection />}
      </div>
    </div>
  );
}
