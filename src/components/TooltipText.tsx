import {createElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import type {ComponentPropsWithoutRef, ComponentPropsWithRef, ElementType, KeyboardEvent as ReactKeyboardEvent, ReactNode} from 'react';
import {createPortal} from 'react-dom';

type Props<T extends ElementType> = {
  as?: T;
  children?: ReactNode;
  fullText?: string;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'children' | 'title'>;

type TooltipPosition = {left: number; top: number; maxWidth: number; above: boolean};

export function TooltipText<T extends ElementType = 'span'>({
  as,
  children,
  fullText,
  className,
  tabIndex,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onClick,
  onKeyDown,
  'aria-describedby': describedBy,
  ...props
}: Props<T>) {
  const Tag = as ?? 'span';
  const elementRef = useRef<HTMLElement | null>(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const tooltipId = useId();

  const measureOverflow = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    const truncated = element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
    setIsTruncated((current) => current === truncated ? current : truncated);
    if (!truncated) {
      setIsOpen(false);
      setIsPinned(false);
    }
  }, []);

  const updatePosition = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const maxWidth = Math.max(0, Math.min(384, window.innerWidth - 16));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - maxWidth - 8));
    const above = rect.bottom + 112 > window.innerHeight && rect.top > 112;
    setPosition({left, top: above ? rect.top - 8 : rect.bottom + 8, maxWidth, above});
  }, []);

  const showTooltip = useCallback(() => {
    if (!isTruncated) return;
    updatePosition();
    setIsOpen(true);
  }, [isTruncated, updatePosition]);

  useLayoutEffect(() => {
    measureOverflow();
    const element = elementRef.current;
    if (!element) return;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureOverflow);
    observer?.observe(element);
    window.addEventListener('resize', measureOverflow);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureOverflow);
    };
  }, [children, className, fullText, measureOverflow]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isPinned) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (elementRef.current?.contains(event.target as Node)) return;
      setIsPinned(false);
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [isPinned]);

  const handleMouseEnter = (event: Parameters<NonNullable<typeof onMouseEnter>>[0]) => {
    hovered.current = true;
    showTooltip();
    onMouseEnter?.(event);
  };

  const handleMouseLeave = (event: Parameters<NonNullable<typeof onMouseLeave>>[0]) => {
    hovered.current = false;
    if (!focused.current && !isPinned) setIsOpen(false);
    onMouseLeave?.(event);
  };

  const handleFocus = (event: Parameters<NonNullable<typeof onFocus>>[0]) => {
    focused.current = true;
    showTooltip();
    onFocus?.(event);
  };

  const handleBlur = (event: Parameters<NonNullable<typeof onBlur>>[0]) => {
    focused.current = false;
    if (!hovered.current && !isPinned) setIsOpen(false);
    onBlur?.(event);
  };

  const handleClick = (event: Parameters<NonNullable<typeof onClick>>[0]) => {
    if (isTruncated) {
      const pinned = !isPinned;
      setIsPinned(pinned);
      if (pinned) showTooltip();
      else if (!hovered.current && !focused.current) setIsOpen(false);
    }
    onClick?.(event);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      setIsPinned(false);
      setIsOpen(false);
    }
    onKeyDown?.(event as Parameters<NonNullable<typeof onKeyDown>>[0]);
  };

  const text = fullText ?? elementRef.current?.textContent ?? '';
  const visibleDescribedBy = isOpen && isTruncated
    ? [describedBy, tooltipId].filter(Boolean).join(' ')
    : describedBy;
  const elementClassName = [className, isTruncated && 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400']
    .filter(Boolean)
    .join(' ');

  return <>
    {createElement(Tag, {
      ...props,
      ref: elementRef,
      className: elementClassName,
      tabIndex: isTruncated ? tabIndex ?? 0 : tabIndex,
      'aria-describedby': visibleDescribedBy,
      onMouseEnter: handleMouseEnter,
      onMouseLeave: handleMouseLeave,
      onFocus: handleFocus,
      onBlur: handleBlur,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
    } as ComponentPropsWithRef<T>, children)}
    {isOpen && isTruncated && text && position && createPortal(
      <div
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none fixed z-9999 max-h-[50vh] overflow-auto whitespace-normal wrap-break-word rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-normal text-zinc-100 shadow-xl"
        style={{
          left: position.left,
          top: position.top,
          maxWidth: position.maxWidth,
          overflowWrap: 'anywhere',
          transform: position.above ? 'translateY(-100%)' : undefined,
        }}
      >
        {text}
      </div>,
      document.body,
    )}
  </>;
}