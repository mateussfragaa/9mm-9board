import { MONDAY_LABEL_COLORS, type BoardLabelItem, type BoardLabelKind } from '@9board/shared';
import { Check, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { getContrastingTextColor } from '../board.utils';

export interface LabelManagementHandlers {
  onCreateLabel?:
    | ((input: {
        kind: BoardLabelKind;
        label: string;
        color: string;
        isDone?: boolean;
      }) => Promise<void> | void)
    | undefined;
  onUpdateLabel?:
    | ((
        labelId: string,
        patch: { label?: string; color?: string; isDone?: boolean },
      ) => Promise<void> | void)
    | undefined;
  onDeleteLabel?: ((labelId: string) => Promise<void> | void) | undefined;
}

interface LabelEditorPopoverProps extends LabelManagementHandlers {
  kind: BoardLabelKind;
  value: string;
  labels: BoardLabelItem[];
  canManageLabels?: boolean | undefined;
  onSelect: (key: string) => void;
  onClose: () => void;
}

function EditableLabelRow({
  label,
  kind,
  canDelete,
  onUpdateLabel,
  onDeleteLabel,
}: {
  label: BoardLabelItem;
  kind: BoardLabelKind;
  canDelete: boolean;
  onUpdateLabel: NonNullable<LabelManagementHandlers['onUpdateLabel']>;
  onDeleteLabel: NonNullable<LabelManagementHandlers['onDeleteLabel']>;
}) {
  const [draftName, setDraftName] = useState(label.label);
  const [isColorOpen, setIsColorOpen] = useState(false);

  useEffect(() => {
    setDraftName(label.label);
  }, [label.label]);

  function commitName() {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setDraftName(label.label);
      return;
    }
    if (trimmed !== label.label) {
      void onUpdateLabel(label.id, { label: trimmed });
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDraftName(label.label);
      e.currentTarget.blur();
    }
  }

  return (
    <div className="space-y-1.5 rounded-lg border border-[#26292E] bg-[#0E1012]/80 p-1.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIsColorOpen((prev) => !prev);
          }}
          style={{ backgroundColor: label.color }}
          title="Alterar cor da etiqueta"
          aria-label={`Alterar cor de ${label.label}`}
          className="h-6 w-6 shrink-0 rounded-md border border-white/15 transition-transform hover:scale-105"
        />

        <input
          type="text"
          maxLength={60}
          value={draftName}
          onChange={(e) => {
            setDraftName(e.target.value);
          }}
          onBlur={commitName}
          onKeyDown={handleKeyDown}
          aria-label={`Nome da etiqueta ${label.label}`}
          className="min-w-0 flex-1 rounded-md border border-transparent bg-[#16181A] px-2 py-1 text-xs font-medium text-[#F3F4F6] transition-colors focus:border-[#FACC15] focus:outline-hidden"
        />

        {kind === 'STATUS' && (
          <button
            type="button"
            onClick={() => {
              void onUpdateLabel(label.id, { isDone: !label.isDone });
            }}
            title={
              label.isDone
                ? 'Conta como concluído (clique para desmarcar)'
                : 'Marcar como status de conclusão'
            }
            aria-label={`Marcar ${label.label} como concluído`}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
              label.isDone
                ? 'border-[#00C875]/50 bg-[#00C875]/15 text-[#00C875]'
                : 'border-transparent text-[#6B7280] hover:bg-[#1D2024] hover:text-[#D1D5DB]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={!canDelete}
          onClick={() => {
            void onDeleteLabel(label.id);
          }}
          title={canDelete ? 'Excluir etiqueta' : 'Mantenha ao menos 1 etiqueta'}
          aria-label={`Excluir etiqueta ${label.label}`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#EF4444]/15 hover:text-[#FCA5A5] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {isColorOpen && (
        <div className="grid grid-cols-6 gap-1.5 border-t border-[#26292E] pt-1.5">
          {MONDAY_LABEL_COLORS.map((swatch) => {
            const active = swatch.toLowerCase() === label.color.toLowerCase();
            return (
              <button
                key={swatch}
                type="button"
                onClick={() => {
                  setIsColorOpen(false);
                  if (!active) {
                    void onUpdateLabel(label.id, { color: swatch });
                  }
                }}
                style={{ backgroundColor: swatch }}
                aria-label={`Cor ${swatch}`}
                className={`h-5 w-full rounded transition-transform hover:scale-105 ${
                  active ? 'ring-2 ring-white ring-offset-1 ring-offset-[#0E1012]' : ''
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LabelEditorPopover({
  kind,
  value,
  labels,
  canManageLabels = false,
  onSelect,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
  onClose,
}: LabelEditorPopoverProps) {
  const [isEditingMode, setIsEditingMode] = useState(false);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState<string>(MONDAY_LABEL_COLORS[0]);

  const canEdit =
    canManageLabels &&
    onCreateLabel !== undefined &&
    onUpdateLabel !== undefined &&
    onDeleteLabel !== undefined;

  function handleOpenAddNew() {
    const nextColor =
      MONDAY_LABEL_COLORS[labels.length % MONDAY_LABEL_COLORS.length] ?? MONDAY_LABEL_COLORS[0];
    setNewLabelColor(nextColor);
    setNewLabelName('');
    setIsAddingNew(true);
  }

  function handleCreateSubmit(e: SyntheticEvent) {
    e.preventDefault();
    if (!onCreateLabel) return;
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    void onCreateLabel({
      kind,
      label: trimmed,
      color: newLabelColor,
      isDone: false,
    });
    setNewLabelName('');
    setIsAddingNew(false);
  }

  if (isEditingMode && canEdit) {
    return (
      <div className="w-[264px] space-y-2 p-1">
        <div className="flex items-center justify-between px-1">
          <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            {kind === 'STATUS' ? 'Editar status' : 'Editar prioridades'}
          </p>
          {kind === 'STATUS' && (
            <span className="text-[10px] text-[#6B7280]" title="Ícone verde indica concluído">
              ✓ = Concluído
            </span>
          )}
        </div>

        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
          {labels.map((item) => (
            <EditableLabelRow
              key={item.id}
              label={item}
              kind={kind}
              canDelete={labels.length > 1}
              onUpdateLabel={onUpdateLabel}
              onDeleteLabel={onDeleteLabel}
            />
          ))}
        </div>

        {isAddingNew ? (
          <form
            onSubmit={handleCreateSubmit}
            className="space-y-2 rounded-lg border border-[#FACC15]/40 bg-[#0E1012] p-2"
          >
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={newLabelName}
              onChange={(e) => {
                setNewLabelName(e.target.value);
              }}
              placeholder={kind === 'STATUS' ? 'Ex.: Aprovação Interna' : 'Ex.: Crítica'}
              className="w-full rounded-md border border-[#26292E] bg-[#16181A] px-2 py-1 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
            <div className="grid grid-cols-6 gap-1.5">
              {MONDAY_LABEL_COLORS.map((swatch) => {
                const active = swatch === newLabelColor;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => {
                      setNewLabelColor(swatch);
                    }}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Cor ${swatch}`}
                    className={`h-5 w-full rounded transition-transform hover:scale-105 ${
                      active ? 'ring-2 ring-white ring-offset-1 ring-offset-[#0E1012]' : ''
                    }`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsAddingNew(false);
                }}
                className="rounded-md border border-[#26292E] px-2 py-1 text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={newLabelName.trim().length === 0}
                className="rounded-md bg-[#FACC15] px-2.5 py-1 text-[11px] font-semibold text-[#0E1012] hover:bg-[#EAB308] disabled:opacity-50"
              >
                Adicionar
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={handleOpenAddNew}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#3A3F47] bg-[#0E1012]/60 px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15] hover:text-[#FACC15]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nova etiqueta</span>
          </button>
        )}

        <div className="border-t border-[#26292E] pt-1.5">
          <button
            type="button"
            onClick={() => {
              setIsAddingNew(false);
              setIsEditingMode(false);
            }}
            className="w-full rounded-lg bg-[#1D2024] px-3 py-1.5 text-xs font-semibold text-[#F3F4F6] transition-colors hover:bg-[#26292E]"
          >
            Concluir edição
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1 p-1">
      <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
        {kind === 'STATUS' ? 'Alterar status' : 'Prioridade'}
      </p>

      {labels.map((option) => {
        const isSelected = option.key === value;

        if (kind === 'STATUS') {
          const optionTextColor = getContrastingTextColor(option.color);
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                onClose();
                if (option.key !== value) {
                  onSelect(option.key);
                }
              }}
              style={{ backgroundColor: option.color, color: optionTextColor }}
              className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-110"
            >
              <span className="truncate">{option.label}</span>
              {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        }

        return (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              onClose();
              if (option.key !== value) {
                onSelect(option.key);
              }
            }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isSelected ? 'bg-[#1D2024] text-[#F3F4F6]' : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: option.color }}
              />
              <span style={{ color: option.color }} className="truncate font-semibold">
                {option.label}
              </span>
            </span>
            {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />}
          </button>
        );
      })}

      {canEdit && (
        <div className="mt-1 border-t border-[#26292E] pt-1">
          <button
            type="button"
            onClick={() => {
              setIsEditingMode(true);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#FACC15]"
          >
            <Pencil className="h-3 w-3" />
            <span>Editar etiquetas</span>
          </button>
        </div>
      )}
    </div>
  );
}
