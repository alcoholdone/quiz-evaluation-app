import {
  ArrowRight,
  BookOpen,
  Delete,
  Eye,
  HelpCircle,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Turtle,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitDictation, loadUnitWords } from '@/content/registry';
import type { WordEntry } from '@/content/schemas';
import {
  type CrossUnitDictationWord,
  checkDictationAnswer,
  createCrossUnitDictationSession,
  createDefaultRng,
  type DictationCheckResult,
  type DictationItem,
  isSeparatorChar,
} from '@/engine';
import {
  IDLE_SPEECH_STATE,
  makeUtterance,
  playFeedbackSounds,
  type SpeechHighlightState,
  speakEN,
  spellAndSpeak,
  stopAllSpeech,
} from '@/services/speech';
import type { CustomDictationSet, CustomDictationWordRef } from '@/services/storage';
import { cn } from '@/shared/lib/cn';
import { ParentalLockDialog } from '@/shared/ui/ParentalLockDialog';
import { WordMediaView } from '@/shared/ui/WordMediaView';
import {
  CustomDictationBuilderDialog,
  type SelectableDictationWord,
} from './CustomDictationBuilderDialog';

interface BuiltinRoundRecord {
  id: string;
  term: 1 | 2;
  label: string;
  unitId: string;
  unitSlug: string;
  unitCode: string;
  unitOrder: number;
  entries: CrossUnitDictationWord[];
}

interface UnifiedRound {
  id: string;
  kind: 'builtin' | 'custom';
  label: string;
  subtitle: string;
  entries: CrossUnitDictationWord[];
  unitOrScopeId: string;
  customSet?: CustomDictationSet;
}

interface SessionResultRow {
  word: WordEntry;
  unitSlug: string;
  input: string;
  check: DictationCheckResult;
  usedSpellHelper: boolean;
}

interface Tile {
  id: string;
  char: string;
  used: boolean;
}

type LockAction =
  | { kind: 'create' }
  | { kind: 'edit'; set: CustomDictationSet }
  | { kind: 'delete'; set: CustomDictationSet };

function makeTiles(wordText: string, seedKey: string): Tile[] {
  const letters = wordText
    .split('')
    .filter((ch) => !isSeparatorChar(ch))
    .map((ch) => ch.toUpperCase());
  const rng = createDefaultRng();
  const shuffled = rng.shuffle(letters);
  if (letters.length > 2 && shuffled.join('') === letters.join('')) {
    shuffled.push(shuffled.shift() as string);
  }
  return shuffled.map((char, idx) => ({ id: `${seedKey}-${idx}-${char}`, char, used: false }));
}

function StudyWordCard({ word, unitSlug }: { word: WordEntry; unitSlug: string }) {
  const [speechState, setSpeechState] = useState<SpeechHighlightState>(IDLE_SPEECH_STATE);
  const chars = word.word.split('');

  return (
    <article className="wb-card flex flex-col gap-3 rounded-lg p-3.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => spellAndSpeak(word, { rate: 0.8, onStateChange: setSpeechState })}
          aria-label={`ฟังและสะกดคำว่า ${word.word}`}
          className="wb-btn flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-[#F7F3EA] p-1.5"
        >
          <WordMediaView
            media={word.media}
            unitSlug={unitSlug}
            alt={word.meaning}
            emojiClassName="text-3xl"
          />
        </button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-0.5" lang="en">
            {chars
              .map((ch, idx) => ({ ch, pos: idx, key: `${word.id}-d-${idx}-${ch}` }))
              .map(({ ch, pos, key }) => {
                if (ch === ' ') return <span key={key} className="inline-block w-1.5" />;
                if (ch === '-')
                  return (
                    <span key={key} className="font-display text-lg text-ink-muted">
                      -
                    </span>
                  );
                const active = speechState.activeLetterIndex === pos;
                const done = speechState.doneLetterIndices.includes(pos);
                return (
                  <span
                    key={key}
                    className={cn(
                      'font-display inline-flex min-w-5 items-center justify-center rounded px-0.5 text-xl font-bold',
                      active
                        ? 'bg-sage text-paper'
                        : done
                          ? 'bg-sage-tint text-sage'
                          : 'text-ink-strong',
                    )}
                  >
                    {ch}
                  </span>
                );
              })}
          </div>
          <p className="text-sm font-semibold text-sage">{word.meaning}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => spellAndSpeak(word, { rate: 0.8, onStateChange: setSpeechState })}
          className="wb-btn inline-flex min-h-10 items-center justify-center gap-1 rounded bg-sage px-2 py-1.5 text-xs font-semibold text-paper"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          ฟัง+สะกด
        </button>
        <button
          type="button"
          onClick={() => spellAndSpeak(word, { rate: 0.4, onStateChange: setSpeechState })}
          className="wb-btn inline-flex min-h-10 items-center justify-center gap-1 rounded bg-desk px-2 py-1.5 text-xs font-semibold text-ink-strong"
        >
          <Turtle className="h-3.5 w-3.5" aria-hidden="true" />
          ช้าๆ
        </button>
      </div>
    </article>
  );
}

export function DictationPage() {
  const recordDictation = useAppStore((s) => s.recordDictation);
  const customVocabByUnit = useAppStore((s) => s.customVocabByUnit);
  const weakWords = useAppStore((s) => s.weakWords);
  const customDictationSets = useAppStore((s) => s.customDictationSets);
  const saveCustomDictationSet = useAppStore((s) => s.saveCustomDictationSet);
  const deleteCustomDictationSet = useAppStore((s) => s.deleteCustomDictationSet);
  const pushToast = useAppStore((s) => s.pushToast);

  const [builtinRounds, setBuiltinRounds] = useState<BuiltinRoundRecord[]>([]);
  const [baseUnitWords, setBaseUnitWords] = useState<
    Record<string, { slug: string; code: string; words: WordEntry[] }>
  >({});
  const [loading, setLoading] = useState(true);

  const [termFilter, setTermFilter] = useState<'all' | '1' | '2'>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [sessionLimit, setSessionLimit] = useState<'all' | 10>('all');
  const [mode, setMode] = useState<'study' | 'test' | 'result'>('study');

  // Parental lock & custom builder modal state
  const [pendingLock, setPendingLock] = useState<LockAction | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<CustomDictationSet | null>(null);

  // Test session state
  const [items, setItems] = useState<DictationItem[]>([]);
  const [activeSessionMeta, setActiveSessionMeta] = useState<UnifiedRound | null>(null);
  const [index, setIndex] = useState(0);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [typedInput, setTypedInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [usedSpellHelper, setUsedSpellHelper] = useState(false);
  const [currentCheck, setCurrentCheck] = useState<DictationCheckResult | null>(null);
  const [results, setResults] = useState<SessionResultRow[]>([]);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      const units = listUnits();
      const unitResults = await Promise.all(
        units.map(async (unit) => {
          const [dict, wordsFile] = await Promise.all([
            loadUnitDictation(unit.id),
            loadUnitWords(unit.id),
          ]);
          return { unit, dict, wordsFile };
        }),
      );

      const collected: BuiltinRoundRecord[] = [];
      const wordsMapByUnit: Record<string, { slug: string; code: string; words: WordEntry[] }> = {};

      for (const { unit, dict, wordsFile } of unitResults) {
        wordsMapByUnit[unit.id] = {
          slug: unit.slug,
          code: unit.code,
          words: wordsFile.words,
        };
        if (!dict) continue;
        const byWordLower = new Map(wordsFile.words.map((w) => [w.word.trim().toLowerCase(), w]));
        for (const round of dict.rounds) {
          const entries: CrossUnitDictationWord[] = [];
          for (const name of round.words) {
            const found = byWordLower.get(name.trim().toLowerCase());
            if (found) entries.push({ word: found, unitSlug: unit.slug });
          }
          collected.push({
            id: round.id,
            term: round.term,
            label: round.label,
            unitId: unit.id,
            unitSlug: unit.slug,
            unitCode: unit.code,
            unitOrder: unit.order,
            entries,
          });
        }
      }

      collected.sort((a, b) => {
        if (a.unitOrder !== b.unitOrder) return a.unitOrder - b.unitOrder;
        const numA = Number.parseInt(a.id.slice(1), 10);
        const numB = Number.parseInt(b.id.slice(1), 10);
        return numA - numB;
      });

      if (active) {
        setBaseUnitWords(wordsMapByUnit);
        setBuiltinRounds(collected);
        setSelectedId(collected.at(-1)?.id ?? '');
        setLoading(false);
      }
    }
    void loadAll();
    return () => {
      active = false;
      stopAllSpeech();
    };
  }, []);

  const allSelectableWords = useMemo<SelectableDictationWord[]>(() => {
    const out: SelectableDictationWord[] = [];
    for (const unit of listUnits()) {
      const base = baseUnitWords[unit.id];
      const baseList = base?.words ?? [];
      const customList = customVocabByUnit[unit.id] ?? [];
      for (const word of [...baseList, ...customList]) {
        out.push({
          unitId: unit.id,
          unitCode: unit.code,
          unitSlug: unit.slug,
          word,
        });
      }
    }
    return out;
  }, [baseUnitWords, customVocabByUnit]);

  const wordLookupById = useMemo(() => {
    const map = new Map<string, CrossUnitDictationWord>();
    for (const item of allSelectableWords) {
      map.set(`${item.unitId}::${item.word.id}`, { word: item.word, unitSlug: item.unitSlug });
    }
    return map;
  }, [allSelectableWords]);

  // One unified list: built-in teacher rounds (filtered by term) + parent custom rounds
  const unifiedRounds = useMemo<UnifiedRound[]>(() => {
    const filteredBuiltins =
      termFilter === 'all'
        ? builtinRounds
        : builtinRounds.filter((r) => String(r.term) === termFilter);

    const builtinItems: UnifiedRound[] = filteredBuiltins.map((r) => ({
      id: r.id,
      kind: 'builtin',
      label: r.label,
      subtitle: `${r.unitCode} · ทบทวนคำศัพท์ ${r.entries.length} คำก่อนเริ่มทดสอบ`,
      entries: r.entries,
      unitOrScopeId: r.unitId,
    }));

    const customItems: UnifiedRound[] = customDictationSets.map((setItem) => {
      const entries: CrossUnitDictationWord[] = [];
      for (const ref of setItem.wordRefs) {
        const found = wordLookupById.get(`${ref.unitId}::${ref.wordId}`);
        if (found) entries.push(found);
      }
      return {
        id: setItem.id,
        kind: 'custom',
        label: setItem.name,
        subtitle: `ชุดจากผู้ปกครอง · ${entries.length} คำ`,
        entries,
        unitOrScopeId: 'custom_dictation',
        customSet: setItem,
      };
    });

    return [...builtinItems, ...customItems];
  }, [builtinRounds, termFilter, customDictationSets, wordLookupById]);

  const selectedRound = useMemo(
    () => unifiedRounds.find((r) => r.id === selectedId) ?? unifiedRounds[0],
    [unifiedRounds, selectedId],
  );

  const currentItem = items[index];

  const setupQuestion = useCallback((item: DictationItem | undefined, stepIndex: number) => {
    setPickedIds([]);
    setTypedInput('');
    setShowHint(false);
    setUsedSpellHelper(false);
    setCurrentCheck(null);
    if (item) {
      setTiles(makeTiles(item.word.word, `d-${stepIndex}-${item.word.id}`));
      setTimeout(() => speakEN(item.word.word, 0.75), 320);
    }
  }, []);

  const startTest = () => {
    const meta = selectedRound;
    if (!meta || meta.entries.length === 0) return;
    stopAllSpeech();
    const limit = sessionLimit === 10 && meta.entries.length > 10 ? 10 : undefined;
    const session = createCrossUnitDictationSession({
      entries: meta.entries,
      limit,
      rng: createDefaultRng(),
    });
    setActiveSessionMeta(meta);
    setItems(session);
    setResults([]);
    setIndex(0);
    setMode('test');
    setupQuestion(session[0], 0);
  };

  const assembledFromTiles = useMemo(() => {
    if (!currentItem) return '';
    let letterCursor = 0;
    return currentItem.slots
      .map((slot) => {
        if (slot.isSeparator) return slot.expected;
        const id = pickedIds[letterCursor];
        letterCursor += 1;
        return id ? (tiles.find((t) => t.id === id)?.char ?? '') : '';
      })
      .join('');
  }, [currentItem, pickedIds, tiles]);

  const effectiveInput = typedInput.trim().length > 0 ? typedInput : assembledFromTiles;

  const handleCheck = () => {
    if (!currentItem || currentCheck) return;
    const check = checkDictationAnswer(currentItem.word.word, effectiveInput);
    setCurrentCheck(check);
    setResults((prev) => [
      ...prev,
      {
        word: currentItem.word,
        unitSlug: currentItem.unitSlug,
        input: effectiveInput,
        check,
        usedSpellHelper,
      },
    ]);
    stopAllSpeech();
    if (check.isCorrect) {
      playFeedbackSounds([
        makeUtterance(currentItem.word.word, 'en-US', 0.8),
        makeUtterance('เก่งมากจ้า เขียนถูกต้อง', 'th-TH', 1),
      ]);
    } else {
      playFeedbackSounds([
        makeUtterance('ลองดูตัวสะกดอีกครั้งนะจ๊ะ', 'th-TH', 1),
        makeUtterance(currentItem.word.word, 'en-US', 0.75),
      ]);
    }
  };

  const handleNext = () => {
    stopAllSpeech();
    if (index + 1 >= items.length) {
      const totalScore = results.filter((r) => r.check.isCorrect).length;
      if (activeSessionMeta) {
        recordDictation(
          activeSessionMeta.id,
          activeSessionMeta.unitOrScopeId,
          totalScore,
          items.length,
        );
      }
      setMode('result');
    } else {
      const nextIdx = index + 1;
      setIndex(nextIdx);
      setupQuestion(items[nextIdx], nextIdx);
    }
  };

  const handleLockApproved = () => {
    if (!pendingLock) return;
    const action = pendingLock;
    setPendingLock(null);
    if (action.kind === 'create') {
      setEditingSet(null);
      setBuilderOpen(true);
    } else if (action.kind === 'edit') {
      setEditingSet(action.set);
      setBuilderOpen(true);
    } else {
      deleteCustomDictationSet(action.set.id);
      pushToast(`ลบรอบ "${action.set.name}" เรียบร้อยแล้ว`, 'info');
      if (selectedId === action.set.id) {
        setSelectedId(builtinRounds.at(-1)?.id ?? '');
      }
    }
  };

  const handleSaveCustomSet = (input: {
    id?: string;
    name: string;
    wordRefs: CustomDictationWordRef[];
  }) => {
    const savedId = saveCustomDictationSet(input);
    if (savedId) {
      setSelectedId(savedId);
      setSessionLimit('all');
      setMode('study');
      pushToast(input.id ? `อัปเดตรอบ "${input.name}" แล้ว` : `เพิ่มรอบ "${input.name}" แล้ว`, 'ok');
    }
  };

  const totalLettersCount = currentItem
    ? currentItem.slots.filter((s) => !s.isSeparator).length
    : 0;

  if (loading) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังโหลดชุดเขียนตามคำบอก...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <p className="text-xs text-ink-muted">
            เขียนตามคำบอก · Dictation ({unifiedRounds.length} รอบ)
          </p>
          <h1 className="mt-0.5 text-xl font-bold text-ink-strong">
            {selectedRound ? selectedRound.label : 'เลือกชุดเขียนตามคำบอก'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-md border border-ink bg-card p-0.5 font-medium">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['1', 'เทอม 1'],
                ['2', 'เทอม 2'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={termFilter === k}
                onClick={() => {
                  setTermFilter(k);
                  setMode('study');
                }}
                className={cn(
                  'inline-flex min-h-10 items-center rounded px-3 py-1.5',
                  termFilter === k ? 'bg-ink text-paper' : 'text-[#6A5C51]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPendingLock({ kind: 'create' })}
            className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-3 py-1.5 text-xs font-semibold text-paper"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            เพิ่มรอบใหม่
          </button>
        </div>
      </div>

      {/* Unified round chips: built-in rounds + parent custom rounds */}
      <fieldset aria-label="เลือกรอบเขียนตามคำบอก" className="flex flex-wrap gap-1.5">
        {unifiedRounds.map((round) => {
          const active = round.id === selectedRound?.id;
          return (
            <button
              key={round.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                stopAllSpeech();
                setSelectedId(round.id);
                setSessionLimit('all');
                setMode('study');
              }}
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors',
                active
                  ? 'border-ink bg-sage text-paper'
                  : 'border-[#C6B89E] bg-card text-[#5C4F45] hover:border-ink',
              )}
            >
              <span>{round.label}</span>
              <span className="opacity-75">({round.entries.length})</span>
              {round.kind === 'custom' && (
                <span
                  className={cn(
                    'rounded px-1 py-0.5 text-[10px] font-semibold',
                    active ? 'bg-paper/20 text-paper' : 'bg-marigold-tint text-[#7A5616]',
                  )}
                >
                  เพิ่มเอง
                </span>
              )}
            </button>
          );
        })}
      </fieldset>

      {mode === 'study' && selectedRound && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rule bg-desk px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-ink">
              <BookOpen className="h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
              <span>{selectedRound.subtitle}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedRound.kind === 'custom' && selectedRound.customSet && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingLock({
                        kind: 'edit',
                        set: selectedRound.customSet as CustomDictationSet,
                      })
                    }
                    className="wb-btn inline-flex min-h-10 items-center gap-1 rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink-strong"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingLock({
                        kind: 'delete',
                        set: selectedRound.customSet as CustomDictationSet,
                      })
                    }
                    className="wb-btn inline-flex min-h-10 items-center gap-1 rounded-md border-stamp-err bg-stamp-err-bg px-3 py-1.5 text-xs font-semibold text-stamp-err"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ลบ
                  </button>
                </>
              )}

              {selectedRound.entries.length > 10 && (
                <div className="inline-flex rounded-md border border-ink bg-card p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    aria-pressed={sessionLimit === 'all'}
                    onClick={() => setSessionLimit('all')}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded px-2.5 py-1',
                      sessionLimit === 'all' ? 'bg-ink text-paper' : 'text-[#6A5C51]',
                    )}
                  >
                    ทั้งหมด ({selectedRound.entries.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={sessionLimit === 10}
                    onClick={() => setSessionLimit(10)}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded px-2.5 py-1',
                      sessionLimit === 10 ? 'bg-ink text-paper' : 'text-[#6A5C51]',
                    )}
                  >
                    สุ่ม 10 คำ
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={selectedRound.entries.length === 0}
                onClick={startTest}
                className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                เริ่มทดสอบเขียนตามคำบอก
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {selectedRound.entries.map(({ word, unitSlug }) => (
              <StudyWordCard key={`${unitSlug}-${word.id}`} word={word} unitSlug={unitSlug} />
            ))}
          </div>
        </div>
      )}

      {mode === 'test' && currentItem && (
        <div className="mx-auto max-w-xl space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-ink-strong">
              <span>
                คำที่ {index + 1} / {items.length}
              </span>
              <span className="text-sage">
                ถูก {results.filter((r) => r.check.isCorrect).length} คำ
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full border border-ink bg-tab">
              <div
                className="h-full bg-sage transition-all"
                style={{
                  width: `${Math.round(((index + (currentCheck ? 1 : 0)) / items.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="wb-card space-y-4 rounded-lg p-5">
            <div className="space-y-3 border-b border-dashed border-[#D5C9B4] pb-4 text-center">
              <p className="text-xs font-semibold text-sage">
                ฟังเสียงแล้วสะกดคำศัพท์ (กดตัวอักษรหรือพิมพ์ก็ได้)
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => speakEN(currentItem.word.word, 0.75)}
                  className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-sage px-4 py-2 text-sm font-semibold text-paper"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ฟังคำศัพท์
                </button>
                <button
                  type="button"
                  onClick={() => speakEN(currentItem.word.word, 0.42)}
                  className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-desk px-3.5 py-2 text-sm font-semibold text-ink-strong"
                >
                  <Turtle className="h-4 w-4" aria-hidden="true" />
                  ช้าๆ
                </button>
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-card px-3 py-2 text-xs font-semibold text-ink"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {showHint ? 'ซ่อนคำใบ้' : 'ดูความหมาย'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsedSpellHelper(true);
                    spellAndSpeak(currentItem.word, { rate: 0.55 });
                  }}
                  className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md border-marigold bg-marigold-tint px-3 py-2 text-xs font-semibold text-[#7A5616]"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  ช่วยสะกด
                </button>
              </div>
              {usedSpellHelper && (
                <p className="text-xs font-medium text-[#7A5616]">ใช้ตัวช่วยสะกดในคำนี้แล้ว</p>
              )}
              {showHint && (
                <div className="mx-auto flex max-w-xs items-center justify-center gap-3 rounded-md border border-rule bg-[#F7F3EA] px-3 py-2">
                  <div className="flex h-12 w-12 items-center justify-center">
                    <WordMediaView
                      media={currentItem.word.media}
                      unitSlug={currentItem.unitSlug}
                      emojiClassName="text-3xl"
                    />
                  </div>
                  <span className="text-base font-bold text-sage">{currentItem.word.meaning}</span>
                </div>
              )}
            </div>

            {/* Letter slots */}
            <div className="flex flex-wrap items-center justify-center gap-1.5" lang="en">
              {currentItem.slots
                .map((slot) => ({ ...slot, key: `slot-${slot.index}` }))
                .reduce<
                  Array<{
                    index: number;
                    expected: string;
                    isSeparator: boolean;
                    key: string;
                    letterPos: number;
                  }>
                >((acc, slot) => {
                  const prevLetters = acc.filter((x) => !x.isSeparator).length;
                  acc.push({ ...slot, letterPos: slot.isSeparator ? -1 : prevLetters });
                  return acc;
                }, [])
                .map((slot) => {
                  if (slot.isSeparator) {
                    return (
                      <span
                        key={slot.key}
                        className="inline-flex h-11 w-4 items-center justify-center font-display text-xl text-ink-muted"
                      >
                        {slot.expected === '-' ? '-' : ''}
                      </span>
                    );
                  }
                  const tileId = pickedIds[slot.letterPos];
                  const charFromTile = tileId
                    ? tiles.find((t) => t.id === tileId)?.char
                    : undefined;
                  const charFromTyping =
                    typedInput.trim().length > 0
                      ? typedInput.replace(/[\s-]/g, '').toUpperCase()[slot.letterPos]
                      : undefined;
                  const displayChar = charFromTyping ?? charFromTile ?? '';
                  return (
                    <div
                      key={slot.key}
                      className={cn(
                        'font-display flex h-12 w-10 items-center justify-center rounded-md border-[1.5px] text-xl font-bold',
                        displayChar
                          ? 'border-ink bg-card text-ink-strong'
                          : 'border-dashed border-ink-muted bg-[#F7F3EA]',
                      )}
                    >
                      {displayChar}
                    </div>
                  );
                })}
            </div>

            {/* Scrambled tiles */}
            <div className="flex flex-wrap justify-center gap-2" lang="en">
              {tiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  disabled={tile.used || currentCheck !== null || typedInput.length > 0}
                  onClick={() => {
                    speakEN(tile.char.toLowerCase(), 0.7);
                    setPickedIds((prev) => [...prev, tile.id]);
                    setTiles((prev) =>
                      prev.map((t) => (t.id === tile.id ? { ...t, used: true } : t)),
                    );
                  }}
                  className="wb-btn font-display flex h-11 min-w-10 items-center justify-center rounded-md bg-card px-2.5 text-lg font-bold text-ink-strong"
                >
                  {tile.char}
                </button>
              ))}
            </div>

            {/* Optional direct typing */}
            <div className="space-y-1">
              <label htmlFor="dictation-type-input" className="block text-xs text-ink-muted">
                หรือพิมพ์คำตอบด้วยคีย์บอร์ด
              </label>
              <input
                id="dictation-type-input"
                type="text"
                lang="en"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={currentCheck !== null}
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 font-display text-base text-ink-strong"
              />
            </div>

            {/* Feedback with per-letter status */}
            {currentCheck && (
              <div
                role="status"
                className={cn(
                  'space-y-2 rounded-md px-4 py-3 text-sm font-semibold',
                  currentCheck.isCorrect ? 'rubber-stamp-ok' : 'rubber-stamp-err',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span lang="en">
                    {currentItem.word.word} ({currentItem.word.meaning})
                  </span>
                  <span className="rounded border border-current px-2 py-0.5 text-xs">
                    {currentCheck.isCorrect ? 'ผ่าน' : 'ลองใหม่'}
                  </span>
                </div>
                {!currentCheck.isCorrect && (
                  <div className="flex flex-wrap gap-1 pt-1" lang="en">
                    {currentCheck.letterFeedback
                      .map((fb, i) => ({ ...fb, key: `fb-${i}-${fb.expected}` }))
                      .map((fb) => (
                        <span
                          key={fb.key}
                          className={cn(
                            'rounded px-1.5 py-0.5 font-display text-xs font-bold',
                            fb.status === 'separator'
                              ? 'text-ink-muted'
                              : fb.status === 'correct'
                                ? 'bg-stamp-ok-bg text-stamp-ok'
                                : 'bg-card text-stamp-err underline',
                          )}
                        >
                          {fb.status === 'separator' ? '·' : fb.expected.toUpperCase()}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#D5C9B4] pt-3">
              {!currentCheck ? (
                <>
                  <button
                    type="button"
                    disabled={pickedIds.length === 0 && typedInput.length === 0}
                    onClick={() => {
                      if (typedInput.length > 0) {
                        setTypedInput((v) => v.slice(0, -1));
                      } else {
                        const last = pickedIds[pickedIds.length - 1];
                        setPickedIds((prev) => prev.slice(0, -1));
                        setTiles((prev) =>
                          prev.map((t) => (t.id === last ? { ...t, used: false } : t)),
                        );
                      }
                    }}
                    className="wb-btn inline-flex min-h-10 items-center gap-1 rounded-md bg-card px-3 py-2 text-xs font-semibold text-ink-strong"
                  >
                    <Delete className="h-3.5 w-3.5" aria-hidden="true" />
                    ลบตัวล่าสุด
                  </button>
                  <button
                    type="button"
                    disabled={
                      typedInput.trim().length === 0 && pickedIds.length < totalLettersCount
                    }
                    onClick={handleCheck}
                    className="wb-btn inline-flex min-h-10 items-center rounded-md bg-sage px-5 py-2 text-xs font-semibold text-paper"
                  >
                    ตรวจคำตอบ
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setMode('study')}
                    className="wb-btn inline-flex min-h-10 items-center rounded-md bg-desk px-3 py-2 text-xs font-semibold text-ink"
                  >
                    กลับไปทบทวน
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-5 py-2 text-xs font-semibold text-paper"
                  >
                    {index + 1 >= items.length ? 'ดูสรุปคะแนน' : 'คำถัดไป'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {mode === 'result' &&
        (() => {
          const helperUsedCount = results.filter((r) => r.usedSpellHelper).length;
          const correctCount = results.filter((r) => r.check.isCorrect).length;
          return (
            <div className="wb-card mx-auto max-w-xl space-y-4 rounded-lg p-5 sm:p-6">
              <div className="flex items-center justify-between border-b border-dashed border-[#D5C9B4] pb-4">
                <div>
                  <p className="text-xs font-semibold text-sage">ผลสอบเขียนตามคำบอก</p>
                  <h2 className="text-2xl font-bold text-ink-strong">
                    {correctCount} / {results.length} คำ
                  </h2>
                </div>
                <div
                  role="img"
                  className="flex gap-0.5"
                  aria-label={`ได้คะแนน ${correctCount} จาก ${results.length}`}
                >
                  {results.map((r) => (
                    <Star
                      key={`${r.unitSlug}-${r.word.id}`}
                      className={cn(
                        'h-5 w-5',
                        r.check.isCorrect ? 'fill-marigold text-marigold' : 'text-rule',
                      )}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </div>

              {helperUsedCount > 0 ? (
                <div
                  role="status"
                  className="rounded-md border border-marigold bg-marigold-tint px-3.5 py-2.5 text-xs font-semibold text-[#7A5616]"
                >
                  รอบนี้ใช้ตัวช่วยสะกด {helperUsedCount} คำ — ลองสอบใหม่อีกรอบแบบไม่กดช่วยสะกดนะ!
                </div>
              ) : (
                results.length > 0 &&
                correctCount === results.length && (
                  <div
                    role="status"
                    className="rounded-md border border-stamp-ok bg-stamp-ok-bg px-3.5 py-2.5 text-xs font-semibold text-stamp-ok"
                  >
                    เยี่ยมมาก! สะกดถูกครบทุกคำโดยไม่ใช้ตัวช่วยเลย
                  </div>
                )
              )}

              <ul className="divide-y divide-dashed divide-[#D5C9B4] text-sm">
                {results.map((r) => (
                  <li
                    key={`${r.unitSlug}-${r.word.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <span lang="en" className="font-display font-bold text-ink-strong">
                        {r.word.word}
                      </span>{' '}
                      <span className="text-xs text-ink-muted">({r.word.meaning})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {r.usedSpellHelper && (
                        <span className="rounded border border-marigold bg-marigold-tint px-2 py-0.5 text-xs font-semibold text-[#7A5616]">
                          ช่วยสะกด
                        </span>
                      )}
                      <span
                        className={cn(
                          'rounded border px-2 py-0.5 text-xs font-semibold',
                          r.check.isCorrect
                            ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                            : 'border-stamp-err bg-stamp-err-bg text-stamp-err',
                        )}
                      >
                        {r.check.isCorrect ? 'ถูก' : `ตอบ: ${r.input || '-'}`}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2 border-t border-dashed border-[#D5C9B4] pt-3">
                <button
                  type="button"
                  onClick={startTest}
                  className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {helperUsedCount > 0 ? 'สอบใหม่แบบไม่ใช้ตัวช่วย' : 'สอบรอบนี้อีกครั้ง'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('study')}
                  className="wb-btn inline-flex min-h-10 items-center rounded-md bg-desk px-4 py-2 text-xs font-semibold text-ink-strong"
                >
                  กลับหน้าทบทวน
                </button>
              </div>
            </div>
          );
        })()}

      <ParentalLockDialog
        open={pendingLock !== null}
        reason={
          pendingLock?.kind === 'create'
            ? 'เพิ่มรอบเขียนตามคำบอกใหม่'
            : pendingLock?.kind === 'edit'
              ? `แก้ไขรอบเขียนตามคำบอก “${pendingLock.set.name}”`
              : pendingLock?.kind === 'delete'
                ? `ลบรอบเขียนตามคำบอก “${pendingLock.set.name}”`
                : ''
        }
        onApproved={handleLockApproved}
        onClose={() => setPendingLock(null)}
      />

      <CustomDictationBuilderDialog
        open={builderOpen}
        initialSet={editingSet}
        allWords={allSelectableWords}
        weakWords={weakWords}
        onSave={handleSaveCustomSet}
        onClose={() => {
          setBuilderOpen(false);
          setEditingSet(null);
        }}
      />
    </div>
  );
}
