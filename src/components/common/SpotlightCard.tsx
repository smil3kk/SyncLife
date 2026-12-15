import React, { useCallback, useRef } from 'react';

type SpotlightTag = 'div' | 'section' | 'article' | 'button';

type SpotlightCardProps<T extends SpotlightTag = 'div'> = {
  as?: T;
  className?: string;
  children: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, 'as' | 'className' | 'children'>;

/**
 * High-craft Linear/Raycast-inspired card wrapper that tracks relative pointer
 * coordinates directly via CSS custom properties (`--mouse-x`, `--mouse-y`)
 * on the DOM ref — ZERO React state updates, ZERO re-renders, automatically
 * disabled on touch devices (`@media (hover: hover) and (pointer: fine)`).
 */
export function SpotlightCard<T extends SpotlightTag = 'div'>({
  as,
  className = '',
  children,
  onMouseMove,
  ...rest
}: SpotlightCardProps<T>) {
  const Tag = (as ?? 'div') as React.ElementType;
  const elRef = useRef<HTMLElement | null>(null);
  const canHoverRef = useRef<boolean | null>(null);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (canHoverRef.current === null && typeof window !== 'undefined') {
        canHoverRef.current = window.matchMedia(
          '(hover: hover) and (pointer: fine)'
        ).matches;
      }

      if (canHoverRef.current && elRef.current) {
        const rect = elRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        elRef.current.style.setProperty('--mouse-x', `${x}px`);
        elRef.current.style.setProperty('--mouse-y', `${y}px`);
      }

      if (typeof onMouseMove === 'function') {
        (onMouseMove as (ev: React.MouseEvent<HTMLElement>) => void)(e);
      }
    },
    [onMouseMove]
  );

  return (
    <Tag
      ref={elRef}
      onMouseMove={handleMouseMove}
      className={`obsidian-card obsidian-spotlight ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
