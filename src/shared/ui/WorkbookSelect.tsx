import { Check, ChevronDown } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/shared/lib/cn';

export interface WorkbookSelectOption {
  value: string;
  label: string;
  group?: string;
}

export interface WorkbookSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly WorkbookSelectOption[];
  'aria-label'?: string;
  fullWidth?: boolean;
  align?: 'left' | 'right';
  selectSize?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

export function WorkbookSelect({
  id,
  value,
  onChange,
  options,
  'aria-label': ariaLabel,
  fullWidth = false,
  align = 'left',
  selectSize = 'sm',
  disabled = false,
  className,
}: WorkbookSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value],
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const groupedSections = useMemo(() => {
    const sections: Array<{
      group?: string;
      items: Array<{ opt: WorkbookSelectOption; idx: number }>;
    }> = [];
    for (let idx = 0; idx < options.length; idx += 1) {
      const opt = options[idx];
      if (!opt) continue;
      const prev = sections.at(-1);
      if (prev && prev.group === opt.group) {
        prev.items.push({ opt, idx });
      } else {
        sections.push({ group: opt.group, items: [{ opt, idx }] });
      }
    }
    return sections;
  }, [options]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      setActiveIndex(Math.max(selectedIndex, 0));
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const commitValue = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(selectedIndex, 0));
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1) % Math.max(options.length, 1));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(selectedIndex, 0));
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % Math.max(options.length, 1));
      }
      return;
    }
    if (open && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const target = options[activeIndex];
      if (target) commitValue(target.value);
    }
  };

  return (
    <div ref={containerRef} className={cn('relative inline-block', fullWidth && 'w-full')}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={toggleOpen}
        onKeyDown={handleKeyDown}
        className={cn(
          'wb-btn inline-flex h-10 items-center justify-between gap-2 rounded-md bg-card px-3 font-semibold text-ink-strong',
          selectSize === 'md' ? 'text-sm' : 'text-xs',
          fullWidth && 'w-full',
          className,
        )}
      >
        <span className="truncate">{selectedOption?.label ?? '—'}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150',
            open && 'rotate-180 text-ink-strong',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            'absolute top-full z-40 mt-1.5 max-h-72 w-max min-w-full max-w-[min(18rem,calc(100vw-2.5rem))] overflow-y-auto rounded-md border-[1.5px] border-ink bg-card p-1 shadow-[3px_3px_0_var(--color-shadow)]',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {groupedSections.map((section, sectionIdx) => (
            <fieldset
              key={section.group ?? `section-${section.items[0]?.opt.value ?? 'default'}`}
              aria-label={section.group}
              className={cn(sectionIdx > 0 && 'mt-1 border-t border-dashed border-rule pt-1')}
            >
              {section.group && (
                <div className="px-2.5 pt-1 pb-1 text-[11px] font-bold text-ink-muted">
                  {section.group}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map(({ opt, idx }) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onKeyDown={handleKeyDown}
                      onClick={() => commitValue(opt.value)}
                      className={cn(
                        'flex min-h-9 w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors',
                        isSelected
                          ? 'bg-sage-tint font-semibold text-sage'
                          : isHighlighted
                            ? 'bg-desk font-medium text-ink-strong'
                            : 'font-medium text-ink-strong hover:bg-desk',
                      )}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
