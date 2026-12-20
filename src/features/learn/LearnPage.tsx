import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitWords } from '@/content/registry';
import type { WordEntry } from '@/content/schemas';
import { stopAllSpeech } from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { ACCENT_STYLES } from '@/shared/ui/unit-accent';
import { SpellingPracticeDialog } from './SpellingPracticeDialog';
import { VocabCard } from './VocabCard';

type CategoryKey = 'all' | 'noun' | 'verb' | 'adj' | 'prep' | 'command' | 'other' | 'weak';

const CATEGORY_DEFS: ReadonlyArray<{ key: Exclude<CategoryKey, 'weak'>; label: string }> = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'noun', label: 'คำนาม (n)' },
  { key: 'verb', label: 'คำกริยา (v)' },
  { key: 'adj', label: 'คำคุณศัพท์ (adj)' },
  { key: 'prep', label: 'คำบุพบท (prep)' },
  { key: 'command', label: 'ประโยคคำสั่ง' },
  { key: 'other', label: 'เพิ่มเติม' },
];

function getWordCategory(word: WordEntry): Exclude<CategoryKey, 'all' | 'weak'> {
  if (word.type === 'command' || word.label === 'phrase') return 'command';
  if (word.label === 'n') return 'noun';
  if (word.label?.startsWith('v')) return 'verb';
  if (word.label === 'adj') return 'adj';
  if (word.label === 'prep') return 'prep';
  return 'other';
}

export function LearnPage() {
  const units = listUnits();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const setActiveUnit = useAppStore((s) => s.setActiveUnit);
  const weakWords = useAppStore((s) => s.weakWords);
  const customVocabByUnit = useAppStore((s) => s.customVocabByUnit);

  const [baseWords, setBaseWords] = useState<WordEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('all');
  const [practiceWord, setPracticeWord] = useState<WordEntry | null>(null);

  const unitMeta = units.find((u) => u.id === activeUnitId) ?? units[0];
  const unitSlug = unitMeta?.slug ?? '';

  useEffect(() => {
    let active = true;
    stopAllSpeech();
    setLoading(true);
    setCategory('all');
    loadUnitWords(activeUnitId)
      .then((file) => {
        if (active) setBaseWords(file.words);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopAllSpeech();
    };
  }, [activeUnitId]);

  const allWords = useMemo(() => {
    const custom = customVocabByUnit[activeUnitId] ?? [];
    return [...baseWords, ...custom];
  }, [baseWords, customVocabByUnit, activeUnitId]);

  const weakSet = useMemo(() => new Set(weakWords.map((w) => w.toLowerCase())), [weakWords]);

  const counts = useMemo(() => {
    const map: Record<CategoryKey, number> = {
      all: allWords.length,
      noun: 0,
      verb: 0,
      adj: 0,
      prep: 0,
      command: 0,
      other: 0,
      weak: 0,
    };
    for (const w of allWords) {
      map[getWordCategory(w)] += 1;
      if (weakSet.has(w.word.toLowerCase())) {
        map.weak += 1;
      }
    }
    return map;
  }, [allWords, weakSet]);

  const visibleWords = useMemo(() => {
    if (category === 'all') return allWords;
    if (category === 'weak') {
      return allWords.filter((w) => weakSet.has(w.word.toLowerCase()));
    }
    return allWords.filter((w) => getWordCategory(w) === category);
  }, [allWords, category, weakSet]);

  const accent = unitMeta ? ACCENT_STYLES[unitMeta.accent] : ACCENT_STYLES.sage;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <div className="flex items-center gap-2">
            {unitMeta && (
              <span
                className={cn(
                  'rounded border px-2 py-0.5 text-xs font-semibold',
                  accent.badgeClass,
                )}
              >
                {unitMeta.code}
              </span>
            )}
            <span className="text-xs text-ink-muted">บัตรคำศัพท์ · กดที่รูปหรือตัวอักษรเพื่อฟังเสียง</span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-ink-strong">
            <span lang="en">{unitMeta?.titleEn}</span> · {unitMeta?.titleTh}
          </h1>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <span>เปลี่ยนบท:</span>
          <select
            value={activeUnitId}
            onChange={(e) => setActiveUnit(e.target.value)}
            className="rounded-md border border-ink bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code}: {u.titleEn}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset
        aria-label="กรองหมวดหมู่คำศัพท์"
        className="flex gap-1.5 overflow-x-auto pb-1 whitespace-nowrap"
      >
        {CATEGORY_DEFS.filter((def) => def.key === 'all' || counts[def.key] > 0).map((def) => {
          const active = category === def.key;
          return (
            <button
              key={def.key}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(def.key)}
              className={cn(
                'inline-flex min-h-8 items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-ink bg-ink text-paper'
                  : 'border-[#C6B89E] bg-card text-[#5C4F45] hover:border-ink',
              )}
            >
              <span>{def.label}</span>
              <span className="tabular-nums opacity-80">{counts[def.key]}</span>
            </button>
          );
        })}

        {counts.weak > 0 && (
          <button
            type="button"
            aria-pressed={category === 'weak'}
            onClick={() => setCategory('weak')}
            className={cn(
              'inline-flex min-h-8 items-center gap-1 rounded border px-2.5 py-1 text-xs font-semibold transition-colors',
              category === 'weak'
                ? 'border-stamp-err bg-stamp-err text-paper'
                : 'border-stamp-err bg-stamp-err-bg text-stamp-err',
            )}
          >
            <span>คำที่ต้องทบทวน</span>
            <span className="tabular-nums">{counts.weak}</span>
          </button>
        )}
      </fieldset>

      {loading ? (
        <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
          กำลังเปิดสมุดคำศัพท์...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {visibleWords.map((word) => (
            <VocabCard
              key={word.id}
              word={word}
              unitSlug={unitSlug}
              isWeak={weakSet.has(word.word.toLowerCase())}
              onPracticeSpelling={setPracticeWord}
            />
          ))}
        </div>
      )}

      <SpellingPracticeDialog
        word={practiceWord}
        unitSlug={unitSlug}
        onClose={() => setPracticeWord(null)}
      />
    </div>
  );
}
