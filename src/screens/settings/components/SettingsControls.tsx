import type {SelectHTMLAttributes} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faChevronDown, faChevronUp, faGear} from '@fortawesome/free-solid-svg-icons';

const selectClass = 'w-full appearance-none rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none transition accent-focus';

export function SelectControl({children, ...props}: Readonly<SelectHTMLAttributes<HTMLSelectElement>>) {
  return (
    <div className="relative">
      <select {...props} className={`${selectClass} pr-9 ${props.className ?? ''}`}>
        {children}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex flex-col justify-center text-[8px] leading-[7px] text-zinc-400" aria-hidden="true">
        <FontAwesomeIcon icon={faChevronUp} />
        <FontAwesomeIcon icon={faChevronDown} />
      </span>
    </div>
  );
}

export function CardHeading({icon, title, description, color, compact = false}: Readonly<{
  icon: typeof faGear;
  title: string;
  description: string;
  color: string;
  compact?: boolean
}>) {
  return (
    <div className={`${compact ? 'mb-0 items-center' : 'mb-4 items-start'} flex gap-3`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-800 ${color}`}>
        <FontAwesomeIcon icon={icon} />
      </span>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>
      </div>
    </div>
  );
}