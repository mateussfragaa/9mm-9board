import type { AdminSession, WorkspaceSettings } from '@9board/shared';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Laptop,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { ApiError } from '../../../lib/api';
import {
  getWorkspaceSettings,
  listAdminSessions,
  revokeAdminSession,
  updateWorkspaceSettings,
} from '../../../services/admin';
import { ConfirmModal } from './ConfirmModal';

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseBrowserInfo(userAgent: string | null): string {
  if (!userAgent) return 'Dispositivo desconhecido';
  if (userAgent.includes('Chrome')) return 'Google Chrome';
  if (userAgent.includes('Safari')) return 'Apple Safari';
  if (userAgent.includes('Firefox')) return 'Mozilla Firefox';
  if (userAgent.includes('Edge')) return 'Microsoft Edge';
  return userAgent.slice(0, 30);
}

export function SettingsSection() {
  // Workspace Settings
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [domains, setDomains] = useState<string[]>([]);
  const [newDomainInput, setNewDomainInput] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Active Sessions
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [sessionToRevoke, setSessionToRevoke] = useState<AdminSession | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [s, sess] = await Promise.all([getWorkspaceSettings(), listAdminSessions()]);
      setSettings(s);
      setWorkspaceName(s.workspaceName);
      setDomains(s.allowedDomains);
      setSessions(sess.sessions);
    } catch (err) {
      if (err instanceof ApiError) {
        setSettingsError(err.message);
      } else {
        setSettingsError('Erro ao carregar configurações do workspace.');
      }
    } finally {
      setIsLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleAddDomain() {
    const val = newDomainInput.trim().toLowerCase().replace(/^@/, '');
    if (!val) return;
    if (domains.includes(val)) {
      setNewDomainInput('');
      return;
    }
    setDomains([...domains, val]);
    setNewDomainInput('');
  }

  function handleRemoveDomain(domainToRemove: string) {
    if (domains.length <= 1) {
      alert('Pelo menos um domínio permitido deve ser mantido.');
      return;
    }
    setDomains(domains.filter((d) => d !== domainToRemove));
  }

  async function handleSaveSettings(e: SyntheticEvent) {
    e.preventDefault();
    setSettingsSuccess(false);
    setSettingsError(null);
    setIsSavingSettings(true);

    try {
      const updated = await updateWorkspaceSettings({
        workspaceName: workspaceName.trim(),
        allowedDomains: domains,
      });
      setSettings(updated);
      setSettingsSuccess(true);
      setTimeout(() => {
        setSettingsSuccess(false);
      }, 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setSettingsError(err.message);
      } else {
        setSettingsError('Erro ao atualizar configurações.');
      }
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleRevokeConfirm() {
    if (!sessionToRevoke) return;
    setIsRevoking(true);
    try {
      await revokeAdminSession(sessionToRevoke.id);
      setSessions((prev) => prev.filter((s) => s.id !== sessionToRevoke.id));
      setSessionToRevoke(null);
    } catch (err) {
      if (err instanceof ApiError) {
        alert(err.message);
      } else {
        alert('Erro ao revogar sessão.');
      }
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Workspace Settings Form */}
      <section className="rounded-xl border border-[#26292E] bg-[#16181A] p-5">
        <div className="mb-5 flex items-center justify-between border-b border-[#26292E] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#FACC15]" aria-hidden="true" />
            <h3 className="text-xs font-semibold tracking-wider text-[#F3F4F6] uppercase">
              PARÂMETROS DO WORKSPACE
            </h3>
          </div>
          {settings?.updatedAt && (
            <span className="text-[11px] text-[#6B7280]">
              Última alteração em {formatDateTime(settings.updatedAt)}{' '}
              {settings.updatedBy ? `por ${settings.updatedBy.name}` : ''}
            </span>
          )}
        </div>

        {settingsError && (
          <div className="mb-4 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
            {settingsError}
          </div>
        )}

        {settingsSuccess && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 p-3 text-xs text-[#22C55E]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Configurações do workspace salvas com sucesso!
          </div>
        )}

        <form
          onSubmit={(e) => {
            void handleSaveSettings(e);
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Nome da Organização / Workspace
              </label>
              <input
                type="text"
                required
                value={workspaceName}
                onChange={(e) => {
                  setWorkspaceName(e.target.value);
                }}
                placeholder="Ex.: 9mm Propaganda"
                className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Domínios de e-mail permitidos no Slack OAuth
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute top-2 left-3 text-xs text-[#6B7280]">@</span>
                  <input
                    type="text"
                    value={newDomainInput}
                    onChange={(e) => {
                      setNewDomainInput(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDomain();
                      }
                    }}
                    placeholder="9mm.com.br"
                    className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-2 pr-3 pl-7 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddDomain}
                  className="rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs font-medium text-[#FACC15] hover:border-[#FACC15]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {/* Tag list */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {domains.map((dom) => (
                  <span
                    key={dom}
                    className="inline-flex items-center gap-1 rounded-md border border-[#FACC15]/30 bg-[#FACC15]/10 px-2 py-0.5 text-xs text-[#FACC15]"
                  >
                    @{dom}
                    <button
                      type="button"
                      onClick={() => {
                        handleRemoveDomain(dom);
                      }}
                      className="text-[#FACC15]/70 hover:text-[#FACC15]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:opacity-50"
            >
              {isSavingSettings ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Salvar configurações
            </button>
          </div>
        </form>
      </section>

      {/* Slack Integration Card (Read-only) */}
      <section className="rounded-xl border border-[#26292E] bg-[#16181A] p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[#26292E] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#3B82F6]" aria-hidden="true" />
            <h3 className="text-xs font-semibold tracking-wider text-[#F3F4F6] uppercase">
              STATUS DA INTEGRAÇÃO SLACK OAUTH
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
              settings?.slack.configured
                ? 'border border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]'
                : 'border border-[#FACC15]/30 bg-[#FACC15]/10 text-[#FACC15]'
            }`}
          >
            {settings?.slack.configured ? 'Configurado' : 'Parcial / Pendente'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[#26292E] bg-[#0E1012] p-3">
            <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase">Client ID</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#F3F4F6]">
              {settings?.slack.clientIdConfigured ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Presente (.env)
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5 text-[#EF4444]" /> Não informado
                </>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-[#26292E] bg-[#0E1012] p-3">
            <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase">Client Secret</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#F3F4F6]">
              {settings?.slack.clientSecretConfigured ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Presente (.env)
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5 text-[#EF4444]" /> Não informado
                </>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-[#26292E] bg-[#0E1012] p-3">
            <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase">Redirect URI</p>
            <p className="mt-1 truncate font-mono text-[11px] text-[#6B7280]">
              {settings?.slack.redirectUri || 'Pendente'}
            </p>
          </div>
        </div>

        <p className="mt-3 text-[11px] text-[#6B7280]">
          * As credenciais do Slack App são lidas a partir das variáveis de ambiente
          (`SLACK_CLIENT_ID` e `SLACK_CLIENT_SECRET`) para máxima segurança.
        </p>
      </section>

      {/* Active Sessions List */}
      <section className="rounded-xl border border-[#26292E] bg-[#16181A] p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[#26292E] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#EF4444]" aria-hidden="true" />
            <h3 className="text-xs font-semibold tracking-wider text-[#F3F4F6] uppercase">
              SESSÕES ATIVAS ({sessions.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadData();
            }}
            title="Atualizar lista"
            className="rounded p-1 text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {isLoadingSessions ? (
          <div className="flex items-center justify-center py-8 text-xs text-[#9CA3AF]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#FACC15]" />
            Carregando sessões ativas...
          </div>
        ) : sessions.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#9CA3AF]">
            Nenhuma sessão ativa encontrada.
          </p>
        ) : (
          <div className="divide-y divide-[#26292E] rounded-lg border border-[#26292E] bg-[#0E1012]">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#16181A] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#26292E] bg-[#1D2024] text-[#9CA3AF]">
                    <Laptop className="h-4 w-4" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[#F3F4F6] truncate">
                        {sess.userName}
                      </p>
                      <span className="text-[10px] text-[#9CA3AF]">({sess.userEmail})</span>
                      {sess.isCurrent && (
                        <span className="rounded border border-[#FACC15]/40 bg-[#FACC15]/15 px-1.5 py-0.2 text-[9px] font-semibold text-[#FACC15]">
                          Esta sessão
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280] pt-0.5">
                      <span className="flex items-center gap-1">
                        <Globe className="h-3 w-3" />
                        {sess.ipAddress || 'IP local'}
                      </span>
                      <span>·</span>
                      <span>{parseBrowserInfo(sess.userAgent)}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        Iniciada em {formatDateTime(sess.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSessionToRevoke(sess);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-1.5 text-xs font-medium text-[#EF4444] transition-colors hover:bg-[#EF4444]/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revogar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Revoke confirmation */}
      <ConfirmModal
        isOpen={sessionToRevoke !== null}
        title="Revogar sessão imediatamente?"
        description={
          sessionToRevoke?.isCurrent ? (
            <p className="text-[#EF4444]">
              Atenção: Esta é a <strong>sua sessão atual</strong>! Se revogar, você será
              desconectado imediatamente e terá que fazer login novamente.
            </p>
          ) : (
            <p>
              O usuário <strong>{sessionToRevoke?.userName}</strong> perderá o acesso neste
              dispositivo imediatamente.
            </p>
          )
        }
        confirmLabel="Revogar agora"
        variant="danger"
        isLoading={isRevoking}
        onConfirm={() => {
          void handleRevokeConfirm();
        }}
        onClose={() => {
          setSessionToRevoke(null);
        }}
      />
    </div>
  );
}
