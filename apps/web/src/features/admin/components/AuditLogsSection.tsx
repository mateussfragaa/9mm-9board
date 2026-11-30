import type { AuditLogItem, ListAuditLogsQuery } from '@9board/shared';
import { ChevronLeft, ChevronRight, Clock, Filter, Loader2, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { listAuditLogs } from '../../../services/admin';

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function ActionBadge({ action }: { action: string }) {
  let color = 'border-[#26292E] bg-[#0E1012] text-[#9CA3AF]';

  if (action.includes('CREATE') || action.includes('ADDED')) {
    color = 'border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]';
  } else if (action.includes('UPDATE') || action.includes('EDIT')) {
    color = 'border-[#FACC15]/30 bg-[#FACC15]/10 text-[#FACC15]';
  } else if (action.includes('DELETE') || action.includes('REMOVE') || action.includes('REVOKE')) {
    color = 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]';
  } else if (action.includes('LOGIN')) {
    color = 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#60A5FA]';
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${color}`}
    >
      {action}
    </span>
  );
}

export function AuditLogsSection() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(15);
  const [actionFilter, setActionFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const query: ListAuditLogsQuery = {
        page,
        pageSize,
        action: actionFilter.trim() || undefined,
        userId: userIdFilter.trim() || undefined,
      };

      const res = await listAuditLogs(query);
      setLogs(res.items);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.total);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível carregar os logs de auditoria.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, actionFilter, userIdFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLogs();
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [fetchLogs]);

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#26292E] bg-[#16181A] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]" />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar por ação (ex.: USER_CREATED)..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-2 pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Filter className="absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]" />
            <input
              type="text"
              value={userIdFilter}
              onChange={(e) => {
                setUserIdFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar por ID do autor..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-2 pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <span className="text-xs text-[#9CA3AF] tabular-nums">
            Total: <strong className="text-[#F3F4F6]">{totalCount}</strong> registros
          </span>

          <button
            type="button"
            onClick={() => {
              void fetchLogs();
            }}
            title="Atualizar logs"
            className="rounded-lg border border-[#26292E] bg-[#0E1012] p-2 text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-xs text-[#EF4444]">
          {errorMessage}
        </div>
      )}

      {/* Logs Table */}
      <div className="overflow-hidden rounded-xl border border-[#26292E] bg-[#16181A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#26292E] bg-[#1D2024]/60 text-[11px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                <th className="px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Autor</th>
                <th className="px-4 py-3">Ação</th>
                <th className="px-4 py-3">Alvo / Entidade</th>
                <th className="px-4 py-3">Detalhes / Metadados</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26292E]">
              {isLoading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#9CA3AF]">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[#FACC15]" />
                      Carregando trilha de auditoria...
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#9CA3AF]">
                    Nenhum registro de auditoria encontrado.
                  </td>
                </tr>
              ) : (
                logs.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-[#1D2024]/40 font-normal">
                    <td className="px-4 py-3 text-[#9CA3AF] tabular-nums whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-[#6B7280]" />
                        {formatDateTime(item.createdAt)}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      {item.actor ? (
                        <div>
                          <p className="font-semibold text-[#F3F4F6] truncate max-w-[160px]">
                            {item.actor.name}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] truncate max-w-[160px]">
                            {item.actor.email}
                          </p>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-[#6B7280]">
                          Sistema / Automático
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <ActionBadge action={item.action} />
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-[#F3F4F6]">
                        <span className="text-[#9CA3AF]">{item.entityType}:</span>{' '}
                        <span className="truncate inline-block max-w-[140px] align-bottom">
                          {item.entityId || '—'}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      {item.metadata && Object.keys(item.metadata).length > 0 ? (
                        <pre className="max-w-xs truncate rounded border border-[#26292E] bg-[#0E1012] p-1 text-[10px] text-[#9CA3AF]">
                          {JSON.stringify(item.metadata)}
                        </pre>
                      ) : (
                        <span className="text-[11px] text-[#6B7280]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        <div className="flex items-center justify-between border-t border-[#26292E] bg-[#16181A] px-4 py-3">
          <span className="text-xs text-[#9CA3AF] tabular-nums">
            Página <strong className="text-[#F3F4F6]">{page}</strong> de{' '}
            <strong className="text-[#F3F4F6]">{totalPages}</strong>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => {
                setPage((p) => p + 1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6] disabled:opacity-40"
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
