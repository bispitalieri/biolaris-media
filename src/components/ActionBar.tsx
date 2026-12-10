import type {ReactNode} from 'react';

type Props = {
  children: ReactNode;
  className?: string;
  position?: 'top' | 'bottom';
};

export function ActionBar({children, className = '', position = 'top'}: Readonly<Props>) {
  const positionClass = position === 'bottom' ? 'bottom-4 p-3' : 'top-4 p-4';

  return (
    <div className={`sticky ${positionClass} z-10 rounded-2xl border border-zinc-700 bg-zinc-950/95 shadow-2xl backdrop-blur-md ${className}`}>
      {children}
    </div>
  );
}