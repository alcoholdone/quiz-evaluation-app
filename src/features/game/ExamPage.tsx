import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import {
  getUnitMeta,
  listExams,
  loadPrepositionScenarios,
  loadUnitWords,
} from '@/content/registry';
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
  const blueprint = listExams().find((e) => e.id === examId);
  const [seedTick, setSeedTick] = useState(0);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const loadExam = useCallback(async () => {
    if (!blueprint) return;
    setLoading(true);
    try {
      const unitIds = new Set<string>();
      for (const section of blueprint.sections) {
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
        blueprint,
        { units, prepositionScenarios: prepFile.scenarios },
        createDefaultRng(),
      );
      setQuestions(generated);
    } finally {
      setLoading(false);
    }
  }, [blueprint]);

  useEffect(() => {
    void seedTick;
    void loadExam();
  }, [loadExam, seedTick]);

  if (!blueprint) {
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

  if (loading && questions.length === 0) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังจัดชุดข้อสอบ {blueprint.title}...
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
          to="/"
          className="wb-btn inline-flex min-h-8 items-center rounded-md bg-card px-2.5 py-1 text-xs font-semibold text-ink"
        >
          ← สารบัญ
        </Link>
      }
    />
  );
}
