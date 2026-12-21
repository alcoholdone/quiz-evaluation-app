import { BookOpen, MessageSquareText, Volume2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitGrammar, loadUnitSentences, loadUnitWords } from '@/content/registry';
import type { GrammarFile, SentencesFile, WordEntry } from '@/content/schemas';
import { getSentenceQA } from '@/engine';
import { speakSentenceEN, stopAllSpeech } from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { ACCENT_STYLES } from '@/shared/ui/unit-accent';
import { WorkbookSelect } from '@/shared/ui/WorkbookSelect';
import { SpellingPracticeDialog } from './SpellingPracticeDialog';
import { VocabCard } from './VocabCard';

type LearnTab = 'vocab' | 'grammar';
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

interface DisplayLine {
  en: string;
  th?: string;
  role: 'Q' | 'A' | null;
}

const EN_LINE_SPLIT_RE = /(?<=[.!?])\s+|\s+[—/]\s+/;
const TH_LINE_SPLIT_RE = /(?<=[?!])\s+|\s+[—/]\s+/;

function splitDisplayLines(en: string, th: string): { lines: DisplayLine[]; sharedTh?: string } {
  const enParts = en
    .split(EN_LINE_SPLIT_RE)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const thParts = th
    .split(TH_LINE_SPLIT_RE)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const pairTh = thParts.length === enParts.length && enParts.length > 0;
  let prevWasQ = false;
  const lines: DisplayLine[] = enParts.map((part, i) => {
    const isQ = part.endsWith('?');
    const role: 'Q' | 'A' | null = isQ ? 'Q' : prevWasQ ? 'A' : null;
    prevWasQ = isQ;
    return {
      en: part,
      th: pairTh ? thParts[i] : undefined,
      role,
    };
  });

  return {
    lines,
    sharedTh: pairTh ? undefined : th,
  };
}

function DialogueLines({ en, th, compact = false }: { en: string; th: string; compact?: boolean }) {
  const { lines, sharedTh } = splitDisplayLines(en, th);
  return (
    <div className="space-y-1.5">
      {lines.map((line) => (
        <div key={`${line.role ?? 'L'}-${line.en}`} className="space-y-0.5">
          <div
            lang="en"
            className={cn(
              'font-display font-semibold text-ink-strong',
              compact ? 'text-sm leading-snug' : 'text-base leading-snug',
            )}
          >
            {line.role && (
              <span
                className={cn(
                  'mr-1.5 font-sans text-xs font-bold',
                  line.role === 'Q' ? 'text-sage' : 'text-cobalt',
                )}
              >
                {line.role}:
              </span>
            )}
            {line.en}
          </div>
          {line.th && (
            <div className={cn(compact ? 'text-xs text-ink-muted' : 'text-sm text-sage')}>
              {line.th}
            </div>
          )}
        </div>
      ))}
      {sharedTh && (
        <div className={cn(compact ? 'text-xs text-ink-muted' : 'text-sm text-sage')}>
          {sharedTh}
        </div>
      )}
    </div>
  );
}

export function LearnPage() {
  const units = listUnits();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const setActiveUnit = useAppStore((s) => s.setActiveUnit);
  const weakWords = useAppStore((s) => s.weakWords);
  const customVocabByUnit = useAppStore((s) => s.customVocabByUnit);

  const [learnTab, setLearnTab] = useState<LearnTab>('vocab');
  const [baseWords, setBaseWords] = useState<WordEntry[]>([]);
  const [grammarData, setGrammarData] = useState<GrammarFile | null>(null);
  const [sentencesData, setSentencesData] = useState<SentencesFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('all');
  const [practiceWord, setPracticeWord] = useState<WordEntry | null>(null);
  const unitSelectId = useId();

  const unitMeta = units.find((u) => u.id === activeUnitId) ?? units[0];
  const unitSlug = unitMeta?.slug ?? '';

  useEffect(() => {
    let active = true;
    stopAllSpeech();
    setLoading(true);
    setCategory('all');
    Promise.all([
      loadUnitWords(activeUnitId),
      loadUnitGrammar(activeUnitId),
      loadUnitSentences(activeUnitId),
    ])
      .then(([wordsFile, grammarFile, sentencesFile]) => {
        if (!active) return;
        setBaseWords(wordsFile.words);
        setGrammarData(grammarFile);
        setSentencesData(sentencesFile);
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

  const previewQAs = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{
      key: string;
      question: string;
      answer: string;
      thaiAnswer: string;
      meaning: string;
      word: string;
    }> = [];
    for (const w of baseWords) {
      if (w.type === 'command') continue;
      const qa = getSentenceQA(w);
      const dedupeKey = `${qa.question}::${qa.answer}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      items.push({
        key: w.id,
        question: qa.question,
        answer: qa.answer,
        thaiAnswer: qa.thaiAnswer,
        meaning: w.meaning,
        word: w.word,
      });
      if (items.length >= 8) break;
    }
    return items;
  }, [baseWords]);

  const hasCustomTextbookContent =
    (grammarData !== null && grammarData.patterns.length > 0) ||
    (sentencesData !== null && sentencesData.sentences.length > 0);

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
            <span className="text-xs text-ink-muted">
              {learnTab === 'vocab'
                ? 'กดที่รูปหรือตัวอักษรเพื่อฟังเสียงสะกดทีละตัว'
                : 'ฝึกอ่านและฟังประโยคที่ใช้จริงในบทนี้'}
            </span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-ink-strong">
            <span lang="en">{unitMeta?.titleEn}</span> · {unitMeta?.titleTh}
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <label htmlFor={unitSelectId}>เปลี่ยนบท:</label>
          <WorkbookSelect
            id={unitSelectId}
            align="right"
            value={activeUnitId}
            onChange={(val) => setActiveUnit(val)}
            options={units.map((u) => ({
              value: u.id,
              label: `${u.code}: ${u.titleEn}`,
            }))}
          />
        </div>
      </div>

      {/* 2-Tab switcher: Vocab vs Grammar/Sentences */}
      <fieldset aria-label="ส่วนของบทเรียน" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={learnTab === 'vocab'}
          onClick={() => {
            stopAllSpeech();
            setLearnTab('vocab');
          }}
          className={cn(
            'inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] px-3.5 py-1.5 text-xs font-semibold transition-colors',
            learnTab === 'vocab'
              ? 'border-ink bg-ink text-paper'
              : 'border-rule bg-card text-[#5C4F45] hover:border-ink',
          )}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          คำศัพท์ &amp; สะกดคำ ({allWords.length})
        </button>
        <button
          type="button"
          aria-pressed={learnTab === 'grammar'}
          onClick={() => {
            stopAllSpeech();
            setLearnTab('grammar');
          }}
          className={cn(
            'inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] px-3.5 py-1.5 text-xs font-semibold transition-colors',
            learnTab === 'grammar'
              ? 'border-ink bg-ink text-paper'
              : 'border-rule bg-card text-[#5C4F45] hover:border-ink',
          )}
        >
          <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
          ประโยค &amp; Grammar
        </button>
      </fieldset>

      {learnTab === 'vocab' ? (
        <>
          <fieldset aria-label="กรองหมวดหมู่คำศัพท์" className="flex flex-wrap gap-1.5">
            {CATEGORY_DEFS.filter((def) => def.key === 'all' || counts[def.key] > 0).map((def) => {
              const active = category === def.key;
              return (
                <button
                  key={def.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(def.key)}
                  className={cn(
                    'inline-flex min-h-10 items-center gap-1 rounded border px-3 py-1.5 text-xs font-medium transition-colors',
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
                  'inline-flex min-h-10 items-center gap-1 rounded border px-3 py-1.5 text-xs font-semibold transition-colors',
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
        </>
      ) : loading ? (
        <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
          กำลังโหลดเนื้อหาประโยคและ Grammar...
        </div>
      ) : (
        <div className="space-y-5">
          {!hasCustomTextbookContent && (
            <div className="rounded-md border border-dashed border-marigold bg-marigold-tint px-4 py-3 text-xs text-[#7A5616]">
              ตัวอย่างประโยคและไวยากรณ์ตามหนังสือเรียนของบทนี้พร้อมเติมเพิ่มได้ทันที — ด้านล่างคือชุด Q&amp;A
              ตัวอย่างจากคำศัพท์ในบทเพื่อให้ลองฟังและฝึกอ่านก่อนครับ
            </div>
          )}

          {grammarData && grammarData.patterns.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-ink-strong">โครงสร้างไวยากรณ์ (Grammar)</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {grammarData.patterns.map((pat) => (
                  <article key={pat.id} className="wb-card space-y-2.5 rounded-lg p-4">
                    <div>
                      <h3 lang="en" className="font-display text-lg font-bold text-ink-strong">
                        {pat.pattern}
                      </h3>
                      <p className="text-xs font-medium text-sage">{pat.meaningTh}</p>
                    </div>
                    <ul className="space-y-2 border-t border-dashed border-[#D5C9B4] pt-2.5">
                      {pat.examples.map((ex) => (
                        <li
                          key={`${pat.id}-${ex.en}-${ex.th}`}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <DialogueLines en={ex.en} th={ex.th} compact />
                          </div>
                          <button
                            type="button"
                            onClick={() => speakSentenceEN(ex.en)}
                            aria-label={`ฟังประโยค ${ex.en}`}
                            className="wb-btn inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded bg-desk text-ink-strong"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {pat.notes && (
                      <p className="rounded bg-desk px-2.5 py-1.5 text-xs text-ink-muted">
                        {pat.notes}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {sentencesData && sentencesData.sentences.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-ink-strong">ประโยคตัวอย่างในบทเรียน</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {sentencesData.sentences.map((s) => (
                  <article
                    key={s.id}
                    className="wb-card flex flex-col justify-between gap-3 rounded-lg p-4"
                  >
                    <div className="space-y-1.5">
                      {s.prompt && <p className="text-xs font-medium text-ink-muted">{s.prompt}</p>}
                      <DialogueLines en={s.en} th={s.th} />
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSentenceEN(s.en)}
                      className="wb-btn inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded bg-sage px-3 py-1.5 text-xs font-semibold text-paper"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ฟังประโยค
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}

          {!hasCustomTextbookContent && previewQAs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-ink-strong">
                ตัวอย่างประโยคถาม-ตอบ (Q&amp;A) ประจำบท
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {previewQAs.map((qa) => (
                  <article
                    key={qa.key}
                    className="wb-card flex flex-col justify-between gap-3 rounded-lg p-4"
                  >
                    <div className="ruled-line space-y-0.5 text-sm text-ink">
                      <div>
                        <span className="font-bold text-sage">Q:</span>{' '}
                        <span lang="en" className="font-display font-semibold text-ink-strong">
                          {qa.question}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-sage">A:</span>{' '}
                        <span lang="en" className="font-display font-semibold text-ink-strong">
                          {qa.answer}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted">{qa.thaiAnswer}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSentenceEN(`${qa.question} ${qa.answer}`)}
                      className="wb-btn inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded bg-sage px-3 py-1.5 text-xs font-semibold text-paper"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ฟัง Q&amp;A
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
