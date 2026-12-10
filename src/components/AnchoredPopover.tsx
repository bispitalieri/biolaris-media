import {autoUpdate, flip, offset, shift, size, useDismiss, useFloating, useInteractions, useRole} from '@floating-ui/react';
import {useLayoutEffect, type CSSProperties, type ReactNode, type RefObject} from 'react';
import {createPortal} from 'react-dom';

type Props = {
  children: ReactNode;
  id: string;
  labelledBy: string;
  onClose: () => void;
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
};

export function AnchoredPopover({children, id, labelledBy, onClose, open, triggerRef}: Readonly<Props>) {
  const {
    context,
    floatingStyles,
    isPositioned,
    placement,
    refs,
    x,
  } = useFloating({
    open,
    onOpenChange: (nextOpen) => {
      if (!nextOpen) onClose();
    },
    placement: 'top',
    strategy: 'fixed',
    middleware: [
      offset(12),
      flip({padding: 12}),
      shift({padding: 12}),
      size({
        padding: 12,
        apply({availableHeight, elements}) {
          const innerHeight = Math.max(0, availableHeight - 34);
          elements.floating.style.maxHeight = `${availableHeight}px`;
          elements.floating.style.setProperty('--popover-inner-max-height', `${innerHeight}px`);
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });
  const dismiss = useDismiss(context);
  const role = useRole(context, {role: 'dialog'});
  const {getFloatingProps} = useInteractions([dismiss, role]);
  const setReference = refs.setReference;

  useLayoutEffect(() => {
    if (!open) return;
    setReference(triggerRef.current);
    return () => setReference(null);
  }, [open, setReference, triggerRef]);

  if (!open) return null;

  const referenceBounds = refs.reference.current?.getBoundingClientRect();
  const floatingWidth = refs.floating.current?.getBoundingClientRect().width ?? 0;
  const caret = referenceBounds && floatingWidth > 0 && x !== null
    ? Math.max(18, Math.min(referenceBounds.left + referenceBounds.width / 2 - x, floatingWidth - 18))
    : 18;

  return createPortal(
    <div
      id={id}
      ref={refs.setFloating}
      {...getFloatingProps({'aria-labelledby': labelledBy})}
      className="anchored-options-popover fixed z-50 w-[22rem] max-w-[calc(100vw-24px)] rounded-[14px] p-4"
      data-side={placement.split('-')[0]}
      style={{
        ...floatingStyles,
        visibility: isPositioned ? 'visible' : 'hidden',
        '--popover-caret-left': `${caret}px`,
      } as CSSProperties}
    >
      <div className="overflow-y-auto p-1" style={{maxHeight: 'min(calc(100vh - 60px), var(--popover-inner-max-height, calc(100vh - 60px)))'}}>{children}</div>
    </div>,
    document.body,
  );
}
