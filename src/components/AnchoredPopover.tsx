import {useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject} from 'react';
import {createPortal} from 'react-dom';

type Props = {
  children: ReactNode;
  id: string;
  labelledBy: string;
  onClose: () => void;
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
};

type Position = {left: number; top: number; caret: number};

export function AnchoredPopover({children, id, labelledBy, onClose, open, triggerRef}: Readonly<Props>) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position>({left: 12, top: 12, caret: 18});

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;

    const triggerBounds = trigger.getBoundingClientRect();
    const popoverBounds = popover.getBoundingClientRect();
    const margin = 12;
    const center = triggerBounds.left + triggerBounds.width / 2;
    const left = Math.max(margin, Math.min(center - popoverBounds.width / 2, window.innerWidth - popoverBounds.width - margin));
    setPosition({
      left,
      top: Math.max(margin, triggerBounds.top - popoverBounds.height - 12),
      caret: Math.max(18, Math.min(center - left, popoverBounds.width - 18)),
    });
  }, [triggerRef]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [children, open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)
        || triggerRef.current?.contains(target)
        || popoverRef.current?.contains(target)) return;
      onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose, open, triggerRef, updatePosition]);

  if (!open) return null;

  return createPortal(
    <div
      id={id}
      ref={popoverRef}
      role="dialog"
      aria-labelledby={labelledBy}
      className="anchored-options-popover fixed z-50 w-[22rem] max-w-[calc(100vw-24px)] rounded-[14px] p-4"
      style={{
        left: `${position.left}px`,
        top: `${position.top}px`,
        '--popover-caret-left': `${position.caret}px`,
      } as CSSProperties}
    >
      <div className="overflow-y-auto" style={{maxHeight: 'calc(100vh - 60px)'}}>{children}</div>
    </div>,
    document.body,
  );
}
