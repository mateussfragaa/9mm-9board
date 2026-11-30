import {
  USER_ROLES,
  type AdminUser,
  type CreateUserBody,
  type ListUsersQuery,
  type UserRole,
} from '@9board/shared';
import {
  ChevronDown,
  Loader2,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { ApiError } from '../../../lib/api';
import { createAdminUser, listAdminUsers, updateAdminUser } from '../../../services/admin';
import { ConfirmModal } from './ConfirmModal';

function formatDateTime(isoString: string | null): string {
  if (!isoString) return 'Nunca acessou';
  const date = new Date(isoString);
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function RoleBadge({ role }: { role: UserRole }) {
  if (role === 'ADMIN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#FACC15]/30 bg-[#FACC15]/10 px-2 py-0.5 text-[11px] font-semibold text-[#FACC15]">
        <ShieldCheck className="h-3 w-3" />
        ADMIN
      </span>
    );
  }
  if (role === 'GESTOR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
        <Shield className="h-3 w-3" />
        GESTOR
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF]">
      COLABORADOR
    </span>
  );
}

interface NewUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AdminUser) => void;
}

function NewUserModal({ isOpen, onClose, onSuccess }: NewUserModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('COLABORADOR');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const payload: CreateUserBody = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
      };
      const res = await createAdminUser(payload);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Ocorreu um erro ao criar usuário.');
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md rounded-xl border border-[#26292E] bg-[#16181A] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1 text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 space-y-1">
          <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            PRÉ-CADASTRO
          </p>
          <h3 className="text-lg font-semibold text-[#F3F4F6]">Novo usuário</h3>
          <p className="text-xs text-[#9CA3AF]">
            Adicione um colaborador pré-autorizado para acesso via Slack.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Nome completo</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              placeholder="Ex.: Carolina Silva"
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              E-mail corporativo
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
              placeholder="nome@9mm.com.br"
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Papel no sistema
            </label>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value as UserRole);
              }}
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="rounded-lg border border-[#26292E] bg-[#0E1012] px-4 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:opacity-50"
            >
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Criar usuário
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function UsersSection() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals & Actions
  const [isNewUserModalOpen, setIsNewUserModalOpen] = useState(false);
  const [userToToggleStatus, setUserToToggleStatus] = useState<AdminUser | null>(null);
  const [editingRoleUserId, setEditingRoleUserId] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const query: ListUsersQuery = {};
      if (searchTerm.trim()) {
        query.search = searchTerm.trim();
      }
      if (roleFilter !== 'ALL') {
        query.role = roleFilter as UserRole;
      }
      if (statusFilter === 'active') {
        query.isActive = true;
      } else if (statusFilter === 'inactive') {
        query.isActive = false;
      }

      const res = await listAdminUsers(query);
      setUsers(res.users);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível carregar a lista de usuários.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [searchTerm, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [fetchUsers]);

  async function handleRoleChange(user: AdminUser, newRole: UserRole) {
    if (user.role === newRole) {
      setEditingRoleUserId(null);
      return;
    }
    setActionLoadingId(user.id);
    try {
      const res = await updateAdminUser(user.id, { role: newRole });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? res.user : u)));
    } catch (err) {
      if (err instanceof ApiError) {
        alert(err.message);
      } else {
        alert('Erro ao atualizar papel do usuário.');
      }
    } finally {
      setActionLoadingId(null);
      setEditingRoleUserId(null);
    }
  }

  async function handleToggleStatusConfirm() {
    if (!userToToggleStatus) return;
    const target = userToToggleStatus;
    setActionLoadingId(target.id);
    try {
      const res = await updateAdminUser(target.id, { isActive: !target.isActive });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      setUserToToggleStatus(null);
    } catch (err) {
      if (err instanceof ApiError) {
        alert(err.message);
      } else {
        alert('Erro ao alterar status do usuário.');
      }
    } finally {
      setActionLoadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top action & filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#26292E] bg-[#16181A] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
              }}
              placeholder="Buscar por nome ou e-mail..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-2 pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
              }}
              className="rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#9CA3AF] focus:border-[#FACC15] focus:outline-hidden"
            >
              <option value="ALL">Todos os papéis</option>
              <option value="ADMIN">ADMIN</option>
              <option value="GESTOR">GESTOR</option>
              <option value="COLABORADOR">COLABORADOR</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#9CA3AF] focus:border-[#FACC15] focus:outline-hidden"
            >
              <option value="ALL">Todos os status</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsNewUserModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo usuário
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-xs text-[#EF4444]">
          {errorMessage}
        </div>
      )}

      {/* Users table */}
      <div className="overflow-hidden rounded-xl border border-[#26292E] bg-[#16181A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#26292E] bg-[#1D2024]/60 text-[11px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Papel</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Grupos / Setores</th>
                <th className="px-4 py-3">Último Acesso</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26292E]">
              {isLoading && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#9CA3AF]">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[#FACC15]" />
                      Carregando usuários...
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#9CA3AF]">
                    Nenhum usuário encontrado com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isActing = actionLoadingId === u.id;
                  const isEditingRole = editingRoleUserId === u.id;

                  return (
                    <tr key={u.id} className="transition-colors hover:bg-[#1D2024]/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.name}
                              className="h-8 w-8 rounded-full border border-[#26292E] object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#26292E] bg-[#1D2024] font-semibold text-[#F3F4F6]">
                              {u.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[#F3F4F6] truncate max-w-[200px]">
                              {u.name}
                            </p>
                            <p className="text-[11px] text-[#9CA3AF] truncate max-w-[200px]">
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {isEditingRole ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              defaultValue={u.role}
                              autoFocus
                              disabled={isActing}
                              onChange={(e) => {
                                void handleRoleChange(u, e.target.value as UserRole);
                              }}
                              className="rounded-md border border-[#FACC15] bg-[#0E1012] px-2 py-1 text-xs text-[#F3F4F6] focus:outline-hidden"
                            >
                              {USER_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoleUserId(null);
                              }}
                              className="p-1 text-[#9CA3AF] hover:text-[#F3F4F6]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="group relative inline-flex items-center gap-1.5">
                            <RoleBadge role={u.role} />
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoleUserId(u.id);
                              }}
                              title="Alterar papel"
                              className="rounded p-1 text-[#6B7280] opacity-0 transition-opacity hover:bg-[#1D2024] hover:text-[#FACC15] group-hover:opacity-100"
                            >
                              <ChevronDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#22C55E]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                            Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#EF4444]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                            Inativo
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {u.groups.length === 0 ? (
                          <span className="text-[11px] text-[#6B7280]">Nenhum grupo</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {u.groups.map((g) => (
                              <span
                                key={g.groupId}
                                style={{
                                  borderColor: g.groupColor ? `${g.groupColor}40` : undefined,
                                }}
                                className="inline-flex items-center gap-1 rounded border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] text-[#9CA3AF]"
                              >
                                {g.groupColor && (
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: g.groupColor }}
                                  />
                                )}
                                {g.groupName}
                                {g.role === 'LEADER' && (
                                  <span className="text-[9px] font-bold text-[#FACC15]">★</span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-[#9CA3AF] tabular-nums">
                        {formatDateTime(u.lastLoginAt)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoleUserId(u.id);
                            }}
                            className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-1 text-[11px] text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
                          >
                            Editar papel
                          </button>

                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() => {
                              setUserToToggleStatus(u);
                            }}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                              u.isActive
                                ? 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444] hover:bg-[#EF4444]/20'
                                : 'border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20'
                            }`}
                          >
                            {u.isActive ? (
                              <>
                                <UserX className="h-3 w-3" />
                                Desativar
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3" />
                                Ativar
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New User Modal */}
      <NewUserModal
        isOpen={isNewUserModalOpen}
        onClose={() => {
          setIsNewUserModalOpen(false);
        }}
        onSuccess={(newUser) => {
          setUsers((prev) => [newUser, ...prev]);
        }}
      />

      {/* Toggle status confirmation modal */}
      <ConfirmModal
        isOpen={userToToggleStatus !== null}
        title={
          userToToggleStatus
            ? userToToggleStatus.isActive
              ? `Desativar usuário ${userToToggleStatus.name}?`
              : `Reativar usuário ${userToToggleStatus.name}?`
            : 'Alterar status'
        }
        description={
          userToToggleStatus?.isActive ? (
            <p>
              Ao desativar este usuário, ele perderá imediatamente o acesso ao sistema e todas as
              suas sessões ativas serão encerradas.
            </p>
          ) : (
            <p>O usuário voltará a ter acesso às ferramentas do 9Board conforme seu papel.</p>
          )
        }
        confirmLabel={userToToggleStatus?.isActive ? 'Desativar usuário' : 'Reativar usuário'}
        variant={userToToggleStatus?.isActive ? 'danger' : 'warning'}
        onConfirm={() => {
          void handleToggleStatusConfirm();
        }}
        onClose={() => {
          setUserToToggleStatus(null);
        }}
      />
    </div>
  );
}
