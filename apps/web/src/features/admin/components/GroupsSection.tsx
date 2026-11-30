import {
  type AdminGroup,
  type AdminUser,
  type CreateGroupBody,
  type GroupMemberRole,
  type UpdateGroupBody,
} from '@9board/shared';
import {
  Crown,
  Edit2,
  FolderTree,
  Loader2,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { ApiError } from '../../../lib/api';
import {
  addGroupMember,
  createAdminGroup,
  deleteAdminGroup,
  listAdminGroups,
  listAdminUsers,
  removeGroupMember,
  updateAdminGroup,
} from '../../../services/admin';
import { ConfirmModal } from './ConfirmModal';

const COLOR_PRESETS = [
  '#FACC15', // Amarelo 9mm
  '#3B82F6', // Azul
  '#10B981', // Verde
  '#EC4899', // Rosa
  '#8B5CF6', // Roxo
  '#F97316', // Laranja
  '#06B6D4', // Ciano
  '#EF4444', // Vermelho
];

interface GroupModalProps {
  isOpen: boolean;
  groupToEdit: AdminGroup | null;
  onClose: () => void;
  onSuccess: (savedGroup: AdminGroup) => void;
}

function GroupFormModal({ isOpen, groupToEdit, onClose, onSuccess }: GroupModalProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#FACC15');
  const [isActive, setIsActive] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (groupToEdit) {
      setName(groupToEdit.name);
      setSlug(groupToEdit.slug);
      setDescription(groupToEdit.description || '');
      setColor(groupToEdit.color || '#FACC15');
      setIsActive(groupToEdit.isActive);
    } else {
      setName('');
      setSlug('');
      setDescription('');
      setColor('#FACC15');
      setIsActive(true);
    }
    setError(null);
  }, [groupToEdit, isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (groupToEdit) {
        const payload: UpdateGroupBody = {
          name: name.trim(),
          slug: slug.trim() ? slug.trim().toLowerCase() : undefined,
          description: description.trim() || null,
          color: color || null,
          isActive,
        };
        const res = await updateAdminGroup(groupToEdit.id, payload);
        onSuccess(res.group);
      } else {
        const payload: CreateGroupBody = {
          name: name.trim(),
          slug: slug.trim() ? slug.trim().toLowerCase() : undefined,
          description: description.trim() || null,
          color: color || null,
          isActive,
        };
        const res = await createAdminGroup(payload);
        onSuccess(res.group);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Ocorreu um erro ao salvar o grupo.');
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
            {groupToEdit ? 'EDIÇÃO DE GRUPO' : 'NOVO GRUPO'}
          </p>
          <h3 className="text-lg font-semibold text-[#F3F4F6]">
            {groupToEdit ? 'Editar grupo / setor' : 'Criar grupo / setor'}
          </h3>
          <p className="text-xs text-[#9CA3AF]">
            Configure os setores de atendimento e criação da 9mm.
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
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Nome do grupo</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!groupToEdit && !slug) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, ''),
                  );
                }
              }}
              placeholder="Ex.: Criação, Mídia, Atendimento"
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Identificador (Slug)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
              }}
              placeholder="ex.: criacao, midia"
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Descrição (opcional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              placeholder="Breve descrição das responsabilidades do setor..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden resize-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Cor do setor</label>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setColor(preset);
                  }}
                  style={{ backgroundColor: preset }}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    color === preset
                      ? 'scale-110 border-white ring-2 ring-[#FACC15]/40'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                }}
                className="h-7 w-7 cursor-pointer rounded border border-[#26292E] bg-transparent"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isActiveGroup"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
              }}
              className="h-4 w-4 rounded border-[#26292E] bg-[#0E1012] text-[#FACC15] focus:ring-0"
            />
            <label htmlFor="isActiveGroup" className="text-xs text-[#F3F4F6] cursor-pointer">
              Grupo ativo no sistema
            </label>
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
              {groupToEdit ? 'Salvar alterações' : 'Criar grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface GroupMembersModalProps {
  group: AdminGroup | null;
  onClose: () => void;
  onGroupUpdated: (group: AdminGroup) => void;
}

function GroupMembersModal({ group, onClose, onGroupUpdated }: GroupMembersModalProps) {
  const [availableUsers, setAvailableUsers] = useState<AdminUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [memberRole, setMemberRole] = useState<GroupMemberRole>('MEMBER');
  const [isAdding, setIsAdding] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!group) return;
    void listAdminUsers({ isActive: true }).then((res) => {
      setAvailableUsers(res.users);
      const existingIds = new Set(group.members.map((m) => m.userId));
      const firstAvailable = res.users.find((u) => !existingIds.has(u.id));
      setSelectedUserId(firstAvailable ? firstAvailable.id : '');
    });
  }, [group]);

  if (!group) return null;

  const currentMemberIds = new Set(group.members.map((m) => m.userId));
  const candidateUsers = availableUsers.filter((u) => !currentMemberIds.has(u.id));

  async function handleAddMember(e: SyntheticEvent) {
    e.preventDefault();
    if (!group || !selectedUserId) return;
    setError(null);
    setIsAdding(true);

    try {
      const res = await addGroupMember(group.id, {
        userId: selectedUserId,
        role: memberRole,
      });

      const updatedMembers = [...group.members, res.member];
      const updatedGroup: AdminGroup = {
        ...group,
        members: updatedMembers,
        memberCount: updatedMembers.length,
      };
      onGroupUpdated(updatedGroup);

      const nextAvailable = availableUsers.find(
        (u) => u.id !== selectedUserId && !currentMemberIds.has(u.id),
      );
      setSelectedUserId(nextAvailable ? nextAvailable.id : '');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Erro ao adicionar membro ao grupo.');
      }
    } finally {
      setIsAdding(false);
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!group) return;
    setError(null);
    setRemovingUserId(userId);

    try {
      await removeGroupMember(group.id, userId);
      const updatedMembers = group.members.filter((m) => m.userId !== userId);
      const updatedGroup: AdminGroup = {
        ...group,
        members: updatedMembers,
        memberCount: updatedMembers.length,
      };
      onGroupUpdated(updatedGroup);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Erro ao remover membro do grupo.');
      }
    } finally {
      setRemovingUserId(null);
    }
  }

  async function handleToggleMemberRole(userId: string, currentRole: GroupMemberRole) {
    if (!group) return;
    const newRole: GroupMemberRole = currentRole === 'LEADER' ? 'MEMBER' : 'LEADER';
    setError(null);
    try {
      const res = await addGroupMember(group.id, {
        userId,
        role: newRole,
      });
      const updatedMembers = group.members.map((m) => (m.userId === userId ? res.member : m));
      const updatedGroup: AdminGroup = {
        ...group,
        members: updatedMembers,
      };
      onGroupUpdated(updatedGroup);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Erro ao alterar papel do membro.');
      }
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
      <div className="relative w-full max-w-xl rounded-xl border border-[#26292E] bg-[#16181A] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1 text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: group.color || '#FACC15' }}
            />
            <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              GESTÃO DE MEMBROS
            </p>
          </div>
          <h3 className="text-lg font-semibold text-[#F3F4F6]">
            {group.name}{' '}
            <span className="text-xs font-normal text-[#9CA3AF]">
              ({group.members.length} {group.members.length === 1 ? 'membro' : 'membros'})
            </span>
          </h3>
          <p className="text-xs text-[#9CA3AF]">
            Atribua os colaboradores responsáveis por este setor e defina as lideranças.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {/* Add member form */}
        <form
          onSubmit={(e) => {
            void handleAddMember(e);
          }}
          className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-[#26292E] bg-[#0E1012] p-3"
        >
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-[10px] font-medium text-[#9CA3AF] uppercase">
              Colaborador
            </label>
            <select
              value={selectedUserId}
              disabled={candidateUsers.length === 0}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
              }}
              className="w-full rounded-md border border-[#26292E] bg-[#16181A] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
            >
              {candidateUsers.length === 0 ? (
                <option value="">Todos os usuários já pertencem a este grupo</option>
              ) : (
                candidateUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="w-28">
            <label className="mb-1 block text-[10px] font-medium text-[#9CA3AF] uppercase">
              Papel
            </label>
            <select
              value={memberRole}
              onChange={(e) => {
                setMemberRole(e.target.value as GroupMemberRole);
              }}
              className="w-full rounded-md border border-[#26292E] bg-[#16181A] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
            >
              <option value="MEMBER">Membro</option>
              <option value="LEADER">Líder</option>
            </select>
          </div>

          <div className="self-end">
            <button
              type="submit"
              disabled={isAdding || !selectedUserId}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:opacity-50"
            >
              {isAdding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              Adicionar
            </button>
          </div>
        </form>

        {/* Current members list */}
        <div className="max-h-72 overflow-y-auto rounded-lg border border-[#26292E] bg-[#0E1012]">
          {group.members.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9CA3AF]">
              Nenhum colaborador adicionado neste grupo ainda.
            </div>
          ) : (
            <ul className="divide-y divide-[#26292E]">
              {group.members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-[#16181A]"
                >
                  <div className="flex items-center gap-3">
                    {m.userAvatarUrl ? (
                      <img
                        src={m.userAvatarUrl}
                        alt={m.userName}
                        className="h-7 w-7 rounded-full border border-[#26292E] object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#26292E] bg-[#1D2024] text-[10px] font-semibold text-[#F3F4F6]">
                        {m.userName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-medium text-[#F3F4F6]">{m.userName}</p>
                      <p className="text-[10px] text-[#9CA3AF]">{m.userEmail}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleMemberRole(m.userId, m.role);
                      }}
                      title="Alternar entre Líder e Membro"
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        m.role === 'LEADER'
                          ? 'border border-[#FACC15]/40 bg-[#FACC15]/15 text-[#FACC15] hover:bg-[#FACC15]/25'
                          : 'border border-[#26292E] bg-[#16181A] text-[#9CA3AF] hover:text-[#F3F4F6]'
                      }`}
                    >
                      {m.role === 'LEADER' && <Crown className="h-3 w-3" />}
                      {m.role === 'LEADER' ? 'LÍDER' : 'MEMBRO'}
                    </button>

                    <button
                      type="button"
                      disabled={removingUserId === m.userId}
                      onClick={() => {
                        void handleRemoveMember(m.userId);
                      }}
                      title="Remover do grupo"
                      className="rounded p-1 text-[#9CA3AF] transition-colors hover:bg-[#EF4444]/15 hover:text-[#EF4444] disabled:opacity-50"
                    >
                      {removingUserId === m.userId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#26292E] bg-[#0E1012] px-4 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

export function GroupsSection() {
  const [groups, setGroups] = useState<AdminGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modals
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupToEdit, setGroupToEdit] = useState<AdminGroup | null>(null);
  const [groupForMembers, setGroupForMembers] = useState<AdminGroup | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<AdminGroup | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchGroups = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await listAdminGroups();
      setGroups(res.groups);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível carregar a lista de grupos.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchGroups();
  }, [fetchGroups]);

  async function handleDeleteConfirm() {
    if (!groupToDelete) return;
    setIsDeleting(true);
    try {
      await deleteAdminGroup(groupToDelete.id);
      setGroups((prev) => prev.filter((g) => g.id !== groupToDelete.id));
      setGroupToDelete(null);
    } catch (err) {
      if (err instanceof ApiError) {
        alert(err.message);
      } else {
        alert('Erro ao excluir grupo.');
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#26292E] bg-[#16181A] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-[#F3F4F6]">Setores & Equipes da 9mm</h3>
          <p className="text-xs text-[#9CA3AF]">
            Organize os núcleos operacionais e controle quem lidera cada frente de pauta.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setGroupToEdit(null);
            setIsGroupModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo grupo
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-xs text-[#EF4444]">
          {errorMessage}
        </div>
      )}

      {/* Groups Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-xs text-[#9CA3AF]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#FACC15]" />
          Carregando grupos e setores...
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#26292E] bg-[#16181A]/40 py-16 text-center">
          <FolderTree className="mx-auto h-8 w-8 text-[#6B7280]" />
          <p className="mt-2 text-xs font-medium text-[#F3F4F6]">Nenhum grupo cadastrado</p>
          <p className="text-xs text-[#9CA3AF]">
            Clique em &quot;Novo grupo&quot; para criar o primeiro setor.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => {
            const leaderCount = group.members.filter((m) => m.role === 'LEADER').length;

            return (
              <div
                key={group.id}
                className="flex flex-col justify-between rounded-xl border border-[#26292E] bg-[#16181A] p-5 transition-colors hover:border-[#3A3F47]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 shadow-xs"
                        style={{ backgroundColor: group.color || '#FACC15' }}
                      />
                      <h4 className="font-semibold text-[#F3F4F6] text-sm">{group.name}</h4>
                    </div>

                    <span
                      className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        group.isActive
                          ? 'border border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]'
                          : 'border border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]'
                      }`}
                    >
                      {group.isActive ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>

                  <p className="font-mono text-[11px] text-[#6B7280]">slug: {group.slug}</p>

                  {group.description && (
                    <p className="text-xs text-[#9CA3AF] line-clamp-2">{group.description}</p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-[#9CA3AF] pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#6B7280]" />
                      <strong className="text-[#F3F4F6]">{group.memberCount}</strong>{' '}
                      {group.memberCount === 1 ? 'membro' : 'membros'}
                    </span>
                    {leaderCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#FACC15]">
                        <Crown className="h-3 w-3" />
                        {leaderCount} {leaderCount === 1 ? 'líder' : 'líderes'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#26292E] pt-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setGroupForMembers(group);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Membros
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setGroupToEdit(group);
                        setIsGroupModalOpen(true);
                      }}
                      title="Editar grupo"
                      className="rounded-md border border-[#26292E] bg-[#0E1012] p-1.5 text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGroupToDelete(group);
                      }}
                      title="Excluir grupo"
                      className="rounded-md border border-[#26292E] bg-[#0E1012] p-1.5 text-[#9CA3AF] transition-colors hover:border-[#EF4444]/40 hover:text-[#EF4444]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <GroupFormModal
        isOpen={isGroupModalOpen}
        groupToEdit={groupToEdit}
        onClose={() => {
          setIsGroupModalOpen(false);
          setGroupToEdit(null);
        }}
        onSuccess={(saved) => {
          setGroups((prev) => {
            const exists = prev.some((g) => g.id === saved.id);
            if (exists) {
              return prev.map((g) => (g.id === saved.id ? saved : g));
            }
            return [saved, ...prev];
          });
        }}
      />

      {/* Members Modal */}
      <GroupMembersModal
        group={groupForMembers}
        onClose={() => {
          setGroupForMembers(null);
        }}
        onGroupUpdated={(updated) => {
          setGroupForMembers(updated);
          setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={groupToDelete !== null}
        title={groupToDelete ? `Excluir setor "${groupToDelete.name}"?` : 'Excluir setor'}
        description={
          <p>
            Esta ação removerá o grupo e suas vinculações. Tarefas ativas vinculadas a este setor
            impedirão a exclusão.
          </p>
        }
        confirmLabel="Excluir grupo"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={() => {
          void handleDeleteConfirm();
        }}
        onClose={() => {
          setGroupToDelete(null);
        }}
      />
    </div>
  );
}
