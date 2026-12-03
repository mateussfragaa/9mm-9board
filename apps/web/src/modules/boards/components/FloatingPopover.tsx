import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

interface FloatingPopoverProps {
  isOpen: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  minWidth?: number;
  className?: string;
}

export function FloatingPopover({
  isOpen,
  anchorRef,
  onClose,
  children,
  align = 'start',
  minWidth = 200,
  className = '',
}: FloatingPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    function updatePosition() {
      const anchor = anchorRef.current;
      const popover = popoverRef.current;
      if (!anchor || !popover) return;

      const anchorRect = anchor.getBoundingClientRect();
      const popRect = popover.getBoundingClientRect();
      const margin = 8;
      const gap = 6;

      let left = anchorRect.left;
      if (align === 'center') {
        left = anchorRect.left + anchorRect.width / 2 - popRect.width / 2;
      } else if (align === 'end') {
        left = anchorRect.right - popRect.width;
      }

      left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

      let top = anchorRect.bottom + gap;
      if (top + popRect.height > window.innerHeight - margin) {
        const flippedTop = anchorRect.top - popRect.height - gap;
        if (flippedTop >= margin) {
          top = flippedTop;
        } else {
          top = Math.max(margin, window.innerHeight - popRect.height - margin);
        }
      }

      setCoords({ top, left, ready: true });
    }

    updatePosition();
    const observer =
      typeof ResizeObserver !== 'undefined' && popoverRef.current
        ? new ResizeObserver(() => {
            updatePosition();
          })
        : null;
    if (observer && popoverRef.current) {
      observer.observe(popoverRef.current);
    }
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, anchorRef, align]);

  useEffect(() => {
    if (!isOpen) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, anchorRef, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      style={{
        top: `${String(coords.top)}px`,
        left: `${String(coords.left)}px`,
        minWidth: `${String(minWidth)}px`,
        visibility: coords.ready ? 'visible' : 'hidden',
      }}
      className={`fixed z-50 rounded-xl border border-[#26292E] bg-[#16181A] p-1.5 shadow-2xl ring-1 ring-black/40 ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
