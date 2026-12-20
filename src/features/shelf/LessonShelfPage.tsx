import { Link, useNavigate } from '@tanstack/react-router';
import { BookOpen, ClipboardCheck, GraduationCap, PencilLine, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitExams } from '@/content/registry';
import type { ExamBlueprint } from '@/content/schemas';
import { cn } from '@/shared/lib/cn';
import { ACCENT_STYLES } from '@/shared/ui/unit-accent';

type TermFilter = 'all' | '1' | '2';

export function LessonShelfPage() {
  const [term, setTerm] = useState<TermFilter>('all');
  const [unitExams, setUnitExams] = useState<readonly ExamBlueprint[]>([]);
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const historyByTarget = useAppStore((s) => s.historyByTarget);
  const setActiveUnit = useAppStore((s) => s.setActiveUnit);
  const navigate = useNavigate();

  const units = listUnits();
  const visibleUnits = term === 'all' ? units : units.filter((u) => String(u.term) === term);

  const unitExamByUnitId = useMemo(() => {
    const map = new Map<string, ExamBlueprint>();
    for (const exam of unitExams) {
      if (exam.unitId) map.set(exam.unitId, exam);
    }
    return map;
  }, [unitExams]);

  useEffect(() => {
    let active = true;
    void loadUnitExams().then((uExams) => {
      if (active) setUnitExams(uExams);
    });
    return () => {
      active = false;
    };
  }, []);

  const openUnit = (unitId: string, destination: '/learn' | '/game' | '/special') => {
    setActiveUnit(unitId);
    void navigate({ to: destination });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <p className="text-xs text-ink-muted">สารบัญ · Table of Contents</p>
          <h1 className="mt-0.5 text-xl font-bold text-ink-strong sm:text-2xl">เลือกบทที่จะฝึกวันนี้</h1>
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

      <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleUnits.map((unit) => {
          const accent = ACCENT_STYLES[unit.accent];
          const isCurrent = unit.id === activeUnitId;
          const unitExam = unitExamByUnitId.get(unit.id);
          const examHistory = unitExam ? historyByTarget[unitExam.id] : undefined;
          const bestExamScore =
            examHistory && examHistory.length > 0
              ? examHistory.reduce((max, item) => Math.max(max, item.score), 0)
              : null;

          return (
            <li
              key={unit.id}
              className={cn(
                'wb-card flex overflow-hidden rounded-md',
                isCurrent && 'ring-2 ring-sage ring-offset-2 ring-offset-paper',
              )}
            >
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
                      {unit.code}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {isCurrent ? 'กำลังเรียน' : `เทอม ${unit.term}`}
                    </span>
                  </div>

                  <div>
                    <h2
                      lang="en"
                      className="font-display text-base font-semibold leading-snug text-ink-strong"
                    >
                      {unit.titleEn}
                    </h2>
                    <p className="text-xs text-ink-muted">{unit.titleTh}</p>
                    {(bestExamScore !== null || unit.hasSpecial) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {bestExamScore !== null && (
                          <span className="rounded border border-rule bg-desk px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                            สอบท้ายบทสูงสุด {bestExamScore}/500
                          </span>
                        )}
                        {unit.hasSpecial && (
                          <span className="inline-flex items-center gap-1 rounded border border-plum bg-plum-tint px-1.5 py-0.5 text-[11px] font-semibold text-plum">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            มีแบบฝึกพิเศษ
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 border-t border-dashed border-[#E2D8C7] pt-2.5">
                  <button
                    type="button"
                    onClick={() => openUnit(unit.id, '/learn')}
                    className="wb-btn inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    บัตรคำ
                  </button>
                  <button
                    type="button"
                    onClick={() => openUnit(unit.id, '/game')}
                    className="wb-btn inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded bg-desk px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
                  >
                    <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                    ฝึก / สอบ
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="wb-card-flat flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3.5">
        <div>
          <h2 className="text-sm font-bold text-ink-strong">พร้อมวัดผลแล้วหรือยัง?</h2>
          <p className="text-xs text-ink-muted">
            สอบท้ายบท Unit 1–6 (Q&amp;A · Grammar) และติวสอบกลางภาค / ปลายภาค
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/tests"
            search={{ tab: 'unit' }}
            className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md border-marigold bg-marigold-tint px-3.5 py-2 text-xs font-semibold text-[#7A5616]"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            สอบท้ายบท
          </Link>
          <Link
            to="/tests"
            search={{ tab: 'term' }}
            className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-3.5 py-2 text-xs font-semibold text-paper"
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            ติวกลางภาค / ปลายภาค
          </Link>
        </div>
      </section>
    </div>
  );
}
