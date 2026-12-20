import { Check, Search, Sparkles, X } from 'lucide-react';
import { type FormEvent, useEffect, useId, useMemo, useState } from 'react';
import type { WordEntry } from '@/content/schemas';
import { isSpellable } from '@/engine';
import type { CustomDictationSet, CustomDictationWordRef } from '@/services/storage';
import { cn } from '@/shared/lib/cn';
import { ModalDialog } from '@/shared/ui/ModalDialog';

export interface SelectableDictationWord {
  unitId: string;
  unitCode: string;
  unitSlug: string;
  word: WordEntry;
}

export interface CustomDictationBuilderDialogProps {
  open: boolean;
  initialSet?: CustomDictationSet | null;
  allWords: readonly SelectableDictationWord[];
  weakWords: readonly string[];
  onSave: (input: { id?: string; name: string; wordRefs: CustomDictationWordRef[] }) => void;
  onClose: () => void;
}

function refKey(unitId: string, wordId: string): string {
  return `${unitId}::${wordId}`;
}

export function CustomDictationBuilderDialog({
  open,
  initialSet,
  allWords,
  weakWords,
  onSave,
  onClose,
}: CustomDictationBuilderDialogProps) {
  const [name, setName] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const nameId = useId();
  const unitFilterId = useId();
  const searchId = useId();

  const spellableWords = useMemo(
    () => allWords.filter((item) => item.word.type !== 'command' && isSpellable(item.word)),
    [allWords],
  );

  const unitOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of spellableWords) {
      if (!map.has(item.unitId)) map.set(item.unitId, item.unitCode);
    }
    return [...map.entries()];
  }, [spellableWords]);

  const weakSet = useMemo(() => new Set(weakWords.map((w) => w.trim().toLowerCase())), [weakWords]);

  const matchingWeakRefs = useMemo(
    () =>
      spellableWords
        .filter((item) => weakSet.has(item.word.word.trim().toLowerCase()))
        .map((item) => refKey(item.unitId, item.word.id)),
    [spellableWords, weakSet],
  );

  useEffect(() => {
    if (!open) return;
    if (initialSet) {
      setName(initialSet.name);
      setSelectedKeys(initialSet.wordRefs.map((r) => refKey(r.unitId, r.wordId)));
    } else {
      setName('');
      setSelectedKeys([]);
    }
    setUnitFilter('all');
    setQuery('');
  }, [open, initialSet]);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return spellableWords.filter((item) => {
      if (unitFilter !== 'all' && item.unitId !== unitFilter) return false;
      if (!q) return true;
      return (
        item.word.word.toLowerCase().includes(q) || item.word.meaning.toLowerCase().includes(q)
      );
    });
  }, [spellableWords, unitFilter, query]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleSelectWeak = () => {
    setSelectedKeys((prev) => [...new Set([...prev, ...matchingWeakRefs])]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || selectedKeys.length === 0) return;

    const wordRefs: CustomDictationWordRef[] = selectedKeys
      .map((key) => {
        const [unitId, ...rest] = key.split('::');
        return { unitId: unitId ?? '', wordId: rest.join('::') };
      })
      .filter((r) => r.unitId && r.wordId);

    onSave({
      ...(initialSet?.id ? { id: initialSet.id } : {}),
      name: trimmed,
      wordRefs,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={initialSet ? 'แก้ไขชุดเขียนตามคำบอก' : 'สร้างชุดเขียนตามคำบอกเอง'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={nameId} className="block text-xs font-semibold text-ink-strong">
            ชื่อชุดคำศัพท์
          </label>
          <input
            id={nameId}
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น ติวก่อนสอบวันศุกร์"
            className="min-h-10 w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm font-medium text-ink-strong"
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={unitFilterId} className="block text-xs font-medium text-ink-muted">
              กรองตามบท
            </label>
            <select
              id={unitFilterId}
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="min-h-10 w-full rounded-md border border-ink bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
            >
              <option value="all">ทุกบทเรียน</option>
              {unitOptions.map(([id, code]) => (
                <option key={id} value={id}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={searchId} className="block text-xs font-medium text-ink-muted">
              ค้นหาคำศัพท์
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="อังกฤษ หรือ คำแปลไทย"
                className="min-h-10 w-full rounded-md border border-ink bg-card py-1.5 pr-2.5 pl-8 text-xs text-ink-strong"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={matchingWeakRefs.length === 0}
            onClick={handleSelectWeak}
            className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md border-stamp-err bg-stamp-err-bg px-3 py-1.5 text-xs font-semibold text-stamp-err"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            เลือกคำที่ต้องทบทวน ({matchingWeakRefs.length})
          </button>
          <button
            type="button"
            disabled={selectedKeys.length === 0}
            onClick={() => setSelectedKeys([])}
            className="wb-btn inline-flex min-h-10 items-center gap-1 rounded-md bg-desk px-3 py-1.5 text-xs font-semibold text-ink-strong"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            ล้างที่เลือก
          </button>
        </div>

        <div className="max-h-60 overflow-y-auto rounded-md border-[1.5px] border-rule bg-paper p-2">
          {filteredWords.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">ไม่พบคำศัพท์ที่ค้นหา</p>
          ) : (
            <ul className="space-y-1">
              {filteredWords.map((item) => {
                const key = refKey(item.unitId, item.word.id);
                const checked = selectedSet.has(key);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleKey(key)}
                      className={cn(
                        'flex min-h-10 w-full items-center gap-2.5 rounded border px-2.5 py-1.5 text-left text-xs transition-colors',
                        checked
                          ? 'border-sage bg-sage-tint text-ink-strong'
                          : 'border-transparent bg-card text-ink hover:border-rule',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded border-[1.5px]',
                          checked ? 'border-sage bg-sage text-paper' : 'border-ink-muted bg-paper',
                        )}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span
                        lang="en"
                        className="font-display text-sm font-semibold text-ink-strong"
                      >
                        {item.word.word}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-ink-muted">
                        {item.word.meaning}
                      </span>
                      <span className="shrink-0 rounded border border-rule bg-desk px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                        {item.unitCode}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-rule pt-3">
          <span className="text-xs font-semibold text-ink-strong tabular-nums">
            เลือกแล้ว {selectedKeys.length} คำ
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="wb-btn min-h-10 rounded-md bg-desk px-4 py-2 text-xs font-semibold text-ink-strong"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!name.trim() || selectedKeys.length === 0}
              className="wb-btn min-h-10 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
            >
              บันทึกชุดคำศัพท์
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
