import { normalizeExternalUrl, type BoardColumnItem } from '@9board/shared';
import { Calendar, ExternalLink, Link2, Pencil, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { extractLinkDisplayLabel, formatCustomDateDisplay } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';

interface CustomColumnCellProps {
  column: BoardColumnItem;
  value: string | undefined;
  onChange: (nextValue: string | null) => void;
  variant?: 'table' | 'drawer';
}

export function CustomColumnCell({
  column,
  value,
  onChange,
  variant = 'table',
}: CustomColumnCellProps) {
  const normalizedValue = value && value.trim().length > 0 ? value.trim() : null;

  if (column.type === 'LINK') {
    return (
      <LinkColumnCell
        column={column}
        value={normalizedValue}
        onChange={onChange}
        variant={variant}
      />
    );
  }

  if (column.type === 'DATE') {
    return (
      <DateColumnCell
        column={column}
        value={normalizedValue}
        onChange={onChange}
        variant={variant}
      />
    );
  }

  return (
    <TextOrNumberColumnCell
      column={column}
      value={normalizedValue}
      onChange={onChange}
      variant={variant}
    />
  );
}

function LinkColumnCell({
  column,
  value,
  onChange,
  variant,
}: {
  column: BoardColumnItem;
  value: string | null;
  onChange: (nextValue: string | null) => void;
  variant: 'table' | 'drawer';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(value ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftUrl(value ?? '');
      setUrlError(null);
    }
  }, [isOpen, value]);

  function handleOpenEdit() {
    setDraftUrl(value ?? '');
    setUrlError(null);
    setIsOpen(true);
  }

  function handleSave(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = draftUrl.trim();
    if (!trimmed) {
      setIsOpen(false);
      if (value !== null) onChange(null);
      return;
    }

    const normalized = normalizeExternalUrl(trimmed);
    if (!normalized) {
      setUrlError('Informe uma URL válida (ex.: https://drive.google.com/...).');
      return;
    }

    setIsOpen(false);
    if (normalized !== value) {
      onChange(normalized);
    }
  }

  function handleClear() {
    setIsOpen(false);
    if (value !== null) {
      onChange(null);
    }
  }

  const displayLabel = value ? extractLinkDisplayLabel(value) : '';
  const isDrawer = variant === 'drawer';

  return (
    <>
      <div
        ref={triggerRef}
        className={`group/cell flex items-center gap-1 ${isDrawer ? 'w-full' : 'h-8 w-full'}`}
      >
        {value ? (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
              }}
              title={value}
              className={`inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-[#26292E] bg-[#0E1012]/90 px-2 text-[11px] font-medium text-[#60A5FA] transition-colors hover:border-[#3B82F6]/60 hover:bg-[#3B82F6]/10 hover:text-[#93C5FD] ${
                isDrawer ? 'h-8' : 'h-7'
              }`}
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span className="truncate">{displayLabel}</span>
            </a>

            <button
              type="button"
              onClick={handleOpenEdit}
              title={`Editar ${column.name}`}
              aria-label={`Editar ${column.name}`}
              className={`flex shrink-0 items-center justify-center rounded-md border border-transparent text-[#6B7280] transition-all hover:border-[#26292E] hover:bg-[#1D2024] hover:text-[#FACC15] focus:opacity-100 ${
                isDrawer
                  ? 'h-8 w-8 border-[#26292E] bg-[#0E1012]/60 opacity-100'
                  : 'h-7 w-7 opacity-0 group-hover/cell:opacity-100'
              }`}
            >
              <Pencil className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleOpenEdit}
            title={`Adicionar link em ${column.name}`}
            className={`flex w-full items-center justify-center gap-1 rounded-md border border-transparent px-2 text-[11px] transition-colors focus:border-[#26292E] focus:text-[#FACC15] focus:outline-hidden ${
              isDrawer
                ? 'h-8 justify-start border-dashed border-[#26292E] bg-[#0E1012]/60 text-[#9CA3AF] hover:border-[#FACC15]/50 hover:text-[#FACC15]'
                : 'h-7 text-[#4B5563] hover:border-[#26292E] hover:bg-[#0E1012]/70 hover:text-[#FACC15]'
            }`}
          >
            {isDrawer ? (
              <>
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Adicionar link</span>
              </>
            ) : (
              <>
                <span className="group-hover/cell:hidden">—</span>
                <span className="hidden items-center gap-1 group-hover/cell:inline-flex">
                  <Plus className="h-3 w-3 shrink-0" />
                  <span>Adicionar link</span>
                </span>
              </>
            )}
          </button>
        )}
      </div>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align={isDrawer ? 'start' : 'center'}
        minWidth={292}
      >
        <form onSubmit={handleSave} className="space-y-2.5 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              <Link2 className="h-3 w-3" />
              {column.name}
            </span>
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            )}
          </div>

          <input
            type="text"
            autoFocus
            value={draftUrl}
            onChange={(e) => {
              setDraftUrl(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="https://docs.google.com/..."
            className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
          />

          {urlError ? (
            <p className="text-[11px] text-[#FCA5A5]">{urlError}</p>
          ) : (
            <p className="text-[10px] text-[#6B7280]">
              Se omitir o protocolo, adicionaremos https:// automaticamente.
            </p>
          )}

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
              }}
              className="rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
            >
              Salvar
            </button>
          </div>
        </form>
      </FloatingPopover>
    </>
  );
}

function DateColumnCell({
  column,
  value,
  onChange,
  variant,
}: {
  column: BoardColumnItem;
  value: string | null;
  onChange: (nextValue: string | null) => void;
  variant: 'table' | 'drawer';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const isDrawer = variant === 'drawer';

  function applyDate(nextKey: string) {
    setIsOpen(false);
    const trimmed = nextKey.trim();
    if (!trimmed) {
      if (value !== null) onChange(null);
      return;
    }
    if (trimmed !== value) {
      onChange(trimmed);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        title={
          value ? `${column.name}: ${formatCustomDateDisplay(value)}` : `Definir ${column.name}`
        }
        className={`inline-flex w-full items-center gap-1.5 rounded-md border px-2 text-xs tabular-nums transition-colors focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
          isDrawer ? 'h-8 justify-start' : 'h-7 justify-center'
        } ${
          value
            ? 'border-[#26292E] bg-[#0E1012]/60 text-[#D1D5DB] hover:border-[#3A3F47]'
            : isDrawer
              ? 'border-dashed border-[#26292E] bg-[#0E1012]/60 text-[#9CA3AF] hover:border-[#FACC15]/50 hover:text-[#FACC15]'
              : 'border-transparent text-[#6B7280] hover:border-[#26292E] hover:text-[#9CA3AF]'
        }`}
      >
        <Calendar className="h-3.5 w-3.5 shrink-0" />
        <span>{value ? formatCustomDateDisplay(value) : isDrawer ? 'Definir data' : '—'}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align={isDrawer ? 'start' : 'center'}
        minWidth={216}
      >
        <div className="space-y-2 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              {column.name}
            </span>
            {value && (
              <button
                type="button"
                onClick={() => {
                  applyDate('');
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            )}
          </div>

          <input
            type="date"
            value={value ?? ''}
            onChange={(e) => {
              applyDate(e.target.value);
            }}
            className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] tabular-nums [color-scheme:dark] focus:border-[#FACC15] focus:outline-hidden"
          />
        </div>
      </FloatingPopover>
    </>
  );
}

function TextOrNumberColumnCell({
  column,
  value,
  onChange,
  variant,
}: {
  column: BoardColumnItem;
  value: string | null;
  onChange: (nextValue: string | null) => void;
  variant: 'table' | 'drawer';
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const skipBlurRef = useRef(false);

  const isNumber = column.type === 'NUMBER';
  const isDrawer = variant === 'drawer';

  function startEdit() {
    setDraft(value ?? '');
    setIsEditing(true);
  }

  function commit() {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const trimmed = draft.trim();
    setIsEditing(false);

    if (!trimmed) {
      if (value !== null) onChange(null);
      return;
    }

    if (isNumber) {
      const candidate = trimmed.replace(',', '.');
      if (!Number.isFinite(Number(candidate))) {
        setDraft(value ?? '');
        return;
      }
    }

    if (trimmed !== value) {
      onChange(trimmed);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      skipBlurRef.current = true;
      setDraft(value ?? '');
      setIsEditing(false);
    }
  }

  if (isEditing) {
    return (
      <input
        type="text"
        inputMode={isNumber ? 'decimal' : 'text'}
        autoFocus
        maxLength={500}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        placeholder={isNumber ? '0' : `Preencher ${column.name}...`}
        className={`w-full rounded-md border border-[#FACC15] bg-[#0E1012] px-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:outline-hidden ${
          isDrawer ? 'h-8' : 'h-7'
        } ${isNumber ? 'text-right tabular-nums' : ''}`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={startEdit}
      title={value ?? `Clique para preencher ${column.name}`}
      className={`group/cell flex w-full items-center rounded-md border px-2 text-xs transition-colors focus:border-[#FACC15] focus:outline-hidden ${
        isDrawer ? 'h-8' : 'h-7'
      } ${isNumber ? 'justify-end tabular-nums' : 'justify-start'} ${
        value
          ? 'border-transparent text-[#E5E7EB] hover:border-[#26292E] hover:bg-[#0E1012]/70'
          : isDrawer
            ? 'justify-start border-dashed border-[#26292E] bg-[#0E1012]/60 text-[#6B7280] hover:border-[#FACC15]/50 hover:text-[#FACC15]'
            : 'justify-center border-transparent text-[#4B5563] hover:border-[#26292E] hover:bg-[#0E1012]/70 hover:text-[#9CA3AF]'
      }`}
    >
      {value ? (
        <span className="truncate">{value}</span>
      ) : (
        <span className="truncate text-[11px]">
          {isDrawer ? `Adicionar ${column.name}...` : '—'}
        </span>
      )}
    </button>
  );
}
