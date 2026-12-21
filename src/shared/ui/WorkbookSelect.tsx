import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/cn';

export interface WorkbookSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  fullWidth?: boolean;
  selectSize?: 'sm' | 'md';
  wrapperClassName?: string;
}

export function WorkbookSelect({
  fullWidth = false,
  selectSize = 'sm',
  wrapperClassName,
  className,
  children,
  ...props
}: WorkbookSelectProps) {
  return (
    <div
      className={cn('relative inline-flex items-center', fullWidth && 'w-full', wrapperClassName)}
    >
      <select
        className={cn(
          'wb-select min-h-10 cursor-pointer rounded-md border-[1.5px] border-ink bg-card pr-9 pl-3 font-semibold text-ink-strong shadow-[2px_2px_0_var(--color-shadow)] transition-colors hover:bg-[#F7F3EA] disabled:cursor-not-allowed disabled:opacity-50',
          selectSize === 'md' ? 'py-2 text-sm' : 'py-2 text-xs',
          fullWidth && 'w-full',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 h-4 w-4 text-ink-muted"
        aria-hidden="true"
      />
    </div>
  );
}
