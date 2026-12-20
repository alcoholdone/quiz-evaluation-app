import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import {
  getUnitMeta,
  loadExamBlueprint,
  loadPrepositionScenarios,
  loadUnitWords,
} from '@/content/registry';
import type { ExamBlueprint } from '@/content/schemas';
import {
  createDefaultRng,
  generateExamFromBlueprint,
  type Question,
  type UnitDataBundle,
} from '@/engine';
import { QuizArena } from './QuizArena';

export interface ExamPageProps {
  examId: string;
}

export function ExamPage({ examId }: ExamPageProps) {
  const [blueprint, setBlueprint] = useState<ExamBlueprint | null | undefined>(undefined);
  const [seedTick, setSeedTick] = useState(0);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const loadExam = useCallback(async () => {
    setLoading(true);
    try {
      const bp = await loadExamBlueprint(examId);
      if (!bp) {
        setBlueprint(null);
        return;
      }
      setBlueprint(bp);
      const unitIds = new Set<string>();
      for (const section of bp.sections) {
        if ('units' in section) {
          for (const id of section.units) unitIds.add(id);
        }
      }
      const [prepFile, ...wordFiles] = await Promise.all([
        loadPrepositionScenarios(),
        ...[...unitIds].map(async (id) => ({ id, file: await loadUnitWords(id) })),
      ]);

      const units: Record<string, UnitDataBundle> = {};
      for (const item of wordFiles) {
        const meta = getUnitMeta(item.id);
        if (meta) {
          units[item.id] = { meta, words: item.file.words };
        }
      }

      const generated = generateExamFromBlueprint(
        bp,
        { units, prepositionScenarios: prepFile.scenarios },
        createDefaultRng(),
      );
      setQuestions(generated);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    void seedTick;
    void loadExam();
  }, [loadExam, seedTick]);

  if (blueprint === null) {
    return (
      <div className="wb-card space-y-3 rounded-lg p-6 text-center">
        <h1 className="text-lg font-bold text-ink-strong">ไม่พบชุดข้อสอบนี้</h1>
        <Link
          to="/"
          className="wb-btn inline-flex min-h-10 items-center rounded-md bg-sage px-4 py-2 text-sm font-semibold text-paper"
        >
          กลับสารบัญ
        </Link>
      </div>
    );
  }

  if (loading || !blueprint || questions.length === 0) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังจัดชุดข้อสอบ {blueprint?.title ?? ''}...
      </div>
    );
  }

  return (
    <QuizArena
      title={blueprint.title}
      subtitle={`${blueprint.subtitle} · โบนัส +${blueprint.bonusStars} ดาว`}
      unitOrExamId={blueprint.id}
      mode="exam"
      questions={questions}
      bonusStars={blueprint.bonusStars}
      onRestart={() => setSeedTick((n) => n + 1)}
      toolbar={
        <Link
          to="/tests"
          search={{ tab: blueprint.scope === 'unit' ? 'unit' : 'term' }}
          className="wb-btn inline-flex min-h-10 items-center rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink"
        >
          ← กลับหน้าแบบทดสอบ
        </Link>
      }
    />
  );
}
