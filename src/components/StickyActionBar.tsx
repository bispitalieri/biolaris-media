import type {ReactNode} from 'react';
import {ActionBar} from './ActionBar';

type Props = {
  children: ReactNode;
  className?: string;
};

export function StickyActionBar({children, className = ''}: Readonly<Props>) {
  return <ActionBar position="bottom" className={className}>{children}</ActionBar>;
}
