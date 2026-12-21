import { Link } from '@tanstack/react-router';
import { ClipboardCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitExams } from '@/content/registry';
import type { ExamBlueprint } from '@/content/schemas';
import type { QuizHistoryEntry } from '@/services/storage';
import { cn } from '@/shared/lib/cn';
import { TestsSubNav } from '@/shared/ui/TestsSubNav';
import { ACCENT_STYLES } from '@/shared/ui/unit-accent';

type TermFilter = 'all' | '1' | '2';

function summarizeHistory(entries: readonly QuizHistoryEntry[] | undefined): string {
  if (!entries || entries.length === 0) return 'ยังไม่เคยสอบ';
  const best = entries.reduce((max, item) => Math.max(max, item.score), 0);
  return `เคยสอบ ${entries.length} ครั้ง · สูงสุด ${best}/500`;
}

export function TestsHubPage() {
  const [term, setTerm] = useState<TermFilter>('all');
  const [unitExams, setUnitExams] = useState<readonly ExamBlueprint[]>([]);
  const [loading, setLoading] = useState(true);

  const historyByTarget = useAppStore((s) => s.historyByTarget);
  const setActiveUnit = useAppStore((s) => s.setActiveUnit);

  const units = listUnits();
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadUnitExams()
      .then((uExams) => {
        if (active) setUnitExams(uExams);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleUnitExams = useMemo(
    () => (term === 'all' ? unitExams : unitExams.filter((e) => String(e.term) === term)),
    [unitExams, term],
  );

  return (
    <div className="space-y-5">
      <TestsSubNav active="unit-exams" />

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <p className="text-xs text-ink-muted">Unit Assessment</p>
          <h1 className="mt-0.5 text-xl font-bold text-ink-strong">
            สอบท้ายบท (Q&amp;A · Grammar · Sentence)
          </h1>
        </div>

        <fieldset
          aria-label="กรองตามเทอม"
          className="inline-flex rounded-md border border-ink bg-card p-0.5 text-xs font-medium"
        >
          {(
            [
              ['all', 'ทั้งหมด'],
              ['1', 'เทอม 1'],
              ['2', 'เทอม 2'],
            ] as const
          ).map(([key, label]) => {
            const active = term === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setTerm(key)}
                className={cn(
                  'inline-flex min-h-10 items-center rounded px-3 py-1.5 transition-colors',
                  active ? 'bg-ink text-paper' : 'text-[#6A5C51] hover:text-ink-strong',
                )}
              >
                {label}
              </button>
            );
          })}
        </fieldset>
      </div>

      {loading ? (
        <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
          กำลังโหลดข้อสอบท้ายบท...
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleUnitExams.map((exam) => {
            const unit = exam.unitId ? unitById.get(exam.unitId) : undefined;
            const accent = unit ? ACCENT_STYLES[unit.accent] : ACCENT_STYLES.sage;
            const summary = summarizeHistory(historyByTarget[exam.id]);

            return (
              <li key={exam.id} className="wb-card flex overflow-hidden rounded-md">
                <div className={cn('w-1.5 shrink-0', accent.spineClass)} aria-hidden="true" />
                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold',
                          accent.badgeClass,
                        )}
                      >
                        {unit?.code ?? `เทอม ${exam.term}`}
                      </span>
                      <span className="rounded border border-marigold bg-marigold-tint px-2 py-0.5 text-xs font-semibold text-[#7A5616]">
                        +{exam.bonusStars} ดาว
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base font-bold leading-snug text-ink-strong">
                        {exam.title}
                      </h2>
                      <p className="text-xs text-ink-muted">
                        {exam.subtitle} · {exam.questionCount} ข้อ
                      </p>
                    </div>

                    <p className="text-xs font-medium text-ink-muted">{summary}</p>
                  </div>

                  <Link
                    to="/exam/$examId"
                    params={{ examId: exam.id }}
                    onClick={() => {
                      if (unit) setActiveUnit(unit.id);
                    }}
                    className="wb-btn inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded bg-sage px-3 py-2 text-xs font-semibold text-paper"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    เริ่มสอบท้ายบท
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
