import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadPrepositionScenarios, loadUnitWords } from '@/content/registry';
import { createDefaultRng, generateUnitQuiz, type Question, type UnitQuizMode } from '@/engine';
import { cn } from '@/shared/lib/cn';
import { QuizArena } from './QuizArena';

export function GamePage() {
  const units = listUnits();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const setActiveUnit = useAppStore((s) => s.setActiveUnit);
  const weakWords = useAppStore((s) => s.weakWords);
  const customVocabByUnit = useAppStore((s) => s.customVocabByUnit);

  const [mode, setMode] = useState<UnitQuizMode>('mixed');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [seedTick, setSeedTick] = useState(0);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const unitMeta = units.find((u) => u.id === activeUnitId) ?? units[0];

  const loadQuiz = useCallback(async () => {
    if (!unitMeta) return;
    setLoading(true);
    try {
      const [wordsFile, prepFile] = await Promise.all([
        loadUnitWords(unitMeta.id),
        loadPrepositionScenarios(),
      ]);
      const customWords = customVocabByUnit[unitMeta.id] ?? [];
      const generated = generateUnitQuiz({
        unit: { meta: unitMeta, words: wordsFile.words },
        mode,
        questionCount,
        customWords,
        weakWordNames: weakWords,
        prepositionScenarios: prepFile.scenarios,
        rng: createDefaultRng(),
      });
      setQuestions(generated);
    } finally {
      setLoading(false);
    }
  }, [unitMeta, mode, questionCount, customVocabByUnit, weakWords]);

  useEffect(() => {
    void seedTick;
    void loadQuiz();
  }, [loadQuiz, seedTick]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <select
        aria-label="เลือกบทเรียน"
        value={activeUnitId}
        onChange={(e) => setActiveUnit(e.target.value)}
        className="min-h-10 rounded-md border border-ink bg-card px-2.5 py-1.5 font-semibold text-ink-strong"
      >
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.code}: {u.titleEn}
          </option>
        ))}
      </select>

      <div className="inline-flex rounded-md border border-ink bg-card p-0.5 font-medium">
        {(
          [
            ['mixed', 'ผสม'],
            ['qa', 'Q&A'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              'inline-flex min-h-10 items-center rounded px-3 py-1.5',
              mode === m ? 'bg-ink text-paper' : 'text-[#6A5C51]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <select
        aria-label="จำนวนข้อ"
        value={questionCount}
        onChange={(e) => setQuestionCount(Number(e.target.value))}
        className="min-h-10 rounded-md border border-ink bg-card px-2.5 py-1.5 font-semibold text-ink-strong"
      >
        <option value={10}>10 ข้อ</option>
        <option value={15}>15 ข้อ</option>
        <option value={20}>20 ข้อ</option>
      </select>
    </div>
  );

  if (loading && questions.length === 0) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังสร้างแบบฝึกหัด...
      </div>
    );
  }

  return (
    <QuizArena
      title={`แบบฝึกหัด ${unitMeta?.code ?? ''}: ${unitMeta?.titleEn ?? ''}`}
      subtitle={unitMeta?.titleTh}
      unitOrExamId={activeUnitId}
      mode={mode}
      questions={questions}
      onRestart={() => setSeedTick((n) => n + 1)}
      toolbar={toolbar}
    />
  );
}
