import {
  BOARD_TYPE_META,
  BOARD_TYPES,
  type BoardSummary,
  type BoardType,
  type CreateBoardBody,
} from '@9board/shared';
import { Check, LayoutGrid, Loader2, X } from 'lucide-react';
import { useEffect, useState, type SyntheticEvent } from 'react';
import { ApiError } from '../../../lib/api';
import { createBoard } from '../boards.api';
import { BOARD_PALETTE_COLORS } from '../board.utils';

interface CreateBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (board: BoardSummary) => void;
}

export function CreateBoardModal({ isOpen, onClose, onCreated }: CreateBoardModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<BoardType>('GENERAL');
  const [color, setColor] = useState<string>(BOARD_PALETTE_COLORS[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setDescription('');
    setType('GENERAL');
    setColor(BOARD_PALETTE_COLORS[0]);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Nome do board deve ter pelo menos 2 caracteres.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const trimmedDescription = description.trim();
      const body: CreateBoardBody = {
        name: trimmedName,
        type,
        color,
        icon: 'layout-grid',
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
      };
      const res = await createBoard(body);
      onCreated(res.board);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Não foi possível criar o board.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-board-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative w-full max-w-md rounded-2xl border border-[#26292E] bg-[#16181A] p-6 shadow-2xl">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onClose}
          aria-label="Fechar modal"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-start gap-3">
          <div
            style={{ backgroundColor: `${color}22`, borderColor: `${color}55`, color }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
          >
            <LayoutGrid className="h-5 w-5" />
          </div>
          <div className="space-y-0.5">
            <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              NOVO WORKSPACE
            </p>
            <h2 id="create-board-title" className="text-lg font-semibold text-[#F3F4F6]">
              Criar novo board
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Os grupos padrão (A Fazer, Em Produção e Concluído) serão criados automaticamente.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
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
            <label
              htmlFor="board-name-input"
              className="mb-1.5 block text-xs font-medium text-[#D1D5DB]"
            >
              Nome do board
            </label>
            <input
              id="board-name-input"
              type="text"
              autoFocus
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              placeholder="Ex.: Pauta Comunicação 2026"
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <label
              htmlFor="board-desc-input"
              className="mb-1.5 block text-xs font-medium text-[#D1D5DB]"
            >
              Descrição <span className="text-[#6B7280]">(opcional)</span>
            </label>
            <textarea
              id="board-desc-input"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              placeholder="Descreva o propósito ou cliente deste board..."
              className="w-full resize-none rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">Tipo do board</span>
            <div className="grid grid-cols-3 gap-2">
              {BOARD_TYPES.map((option) => {
                const isSelected = type === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setType(option);
                    }}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'border-[#FACC15] bg-[#FACC15]/12 text-[#FACC15]'
                        : 'border-[#26292E] bg-[#0E1012] text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
                    }`}
                  >
                    {BOARD_TYPE_META[option].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#D1D5DB]">
              Cor identificadora
            </span>
            <div className="flex flex-wrap gap-2">
              {BOARD_PALETTE_COLORS.map((swatch) => {
                const isSelected = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => {
                      setColor(swatch);
                    }}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Selecionar cor ${swatch}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 ${
                      isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#16181A]' : ''
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 text-[#0E1012]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#26292E] pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-lg border border-[#26292E] bg-[#0E1012] px-4 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Criar board
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
