import { Link } from '@tanstack/react-router';
import type { Chart } from 'chart.js';
import { Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadTermExams, loadUnitExams } from '@/content/registry';
import type { ExamBlueprint } from '@/content/schemas';
import { checkQuestionAnswer, type SkillScore, scoreQuizAttempt } from '@/engine';
import { renderScoreTrendChart, renderSkillBarChart } from '@/services/charts';
import { loadReviewSnapshot } from '@/services/storage';
import { cn } from '@/shared/lib/cn';
import { ParentalLockDialog } from '@/shared/ui/ParentalLockDialog';
import { ParentSubNav } from '@/shared/ui/ParentSubNav';
import { QuestionVisualView } from '@/shared/ui/QuestionVisualView';
import { WorkbookSelect } from '@/shared/ui/WorkbookSelect';

type SubTab = 'overview' | 'review' | 'dictation';

function calcPct(skill?: SkillScore): number | null {
  if (!skill || skill.total === 0) return null;
  return Math.round((skill.correct / skill.total) * 100);
}

function buildRecommendations(skills: Readonly<Record<string, SkillScore>>): string[] {
  const tips: string[] = [];
  const listen = calcPct(skills.Listening);
  const word = calcPct(skills['Word Recognition']);
  const match = calcPct(skills['Visual Matching']);
  const spelling = calcPct(skills['Spelling & Phonics']);
  const qa = calcPct(skills['Sentence Q&A']);

  if (listen !== null && listen < 75) {
    tips.push(`เสริมทักษะการฟัง (${listen}%): ชวนน้องฟังเสียงในหน้าบัตรคำแล้วชี้สิ่งของจริงรอบบ้าน`);
  }
  if (word !== null && word < 75) {
    tips.push(`ฝึกจำรูปคำ (${word}%): ให้ลองอ่านออกเสียงตามทีละพยางค์ก่อนเลือกคำตอบ`);
  }
  if (match !== null && match < 75) {
    tips.push(`จับคู่ความหมาย (${match}%): ทบทวนคำแปลไทยคู่กับภาพการ์ดในหมวดคำที่ต้องทบทวน`);
  }
  if (spelling !== null && spelling < 75) {
    tips.push(`ฝึกสะกดคำ (${spelling}%): ใช้ปุ่ม "ฟัง+สะกด" และหน้าต่างฝึกเรียงตัวอักษรในแต่ละคำ`);
  }
  if (qa !== null && qa < 75) {
    tips.push(`ฝึกถาม-ตอบประโยค (${qa}%): ลองสลับบทบาทถามคำถาม What's this? / Where's the ball?`);
  }
  return tips;
}

export function DashboardPage() {
  const units = listUnits();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const historyByTarget = useAppStore((s) => s.historyByTarget);
  const weakWords = useAppStore((s) => s.weakWords);
  const dictationHistory = useAppStore((s) => s.dictationHistory);
  const customDictationSets = useAppStore((s) => s.customDictationSets);
  const clearTargetHistory = useAppStore((s) => s.clearTargetHistory);
  const clearAllReports = useAppStore((s) => s.clearAllReports);
  const pushToast = useAppStore((s) => s.pushToast);

  const [unitExams, setUnitExams] = useState<readonly ExamBlueprint[]>([]);
  const [termExams, setTermExams] = useState<readonly ExamBlueprint[]>([]);
  const [targetId, setTargetId] = useState(() => {
    let bestId = activeUnitId;
    let bestTs = 0;
    for (const [id, list] of Object.entries(historyByTarget)) {
      const lastTs = list.at(-1)?.timestamp ?? 0;
      if (lastTs > bestTs) {
        bestTs = lastTs;
        bestId = id;
      }
    }
    return bestId;
  });
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [lockOpen, setLockOpen] = useState(false);
  const [clearMode, setClearMode] = useState<'target' | 'all'>('target');

  const trendCanvasRef = useRef<HTMLCanvasElement>(null);
  const skillCanvasRef = useRef<HTMLCanvasElement>(null);

  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const customSetById = useMemo(
    () => new Map(customDictationSets.map((s) => [s.id, s])),
    [customDictationSets],
  );
  const termExamsWithHistory = useMemo(
    () => termExams.filter((ex) => (historyByTarget[ex.id]?.length ?? 0) > 0),
    [termExams, historyByTarget],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([loadUnitExams(), loadTermExams()]).then(([uExams, tExams]) => {
      if (!active) return;
      setUnitExams(uExams);
      setTermExams(tExams);
    });
    return () => {
      active = false;
    };
  }, []);

  const entries = useMemo(() => historyByTarget[targetId] ?? [], [historyByTarget, targetId]);
  const latestTimestamp = entries.at(-1)?.timestamp ?? 0;
  const snapshot = useMemo(() => {
    void entries.length;
    void latestTimestamp;
    return loadReviewSnapshot(targetId, activeProfileId);
  }, [targetId, activeProfileId, entries.length, latestTimestamp]);
  const latestScore = useMemo(() => {
    if (!snapshot) return null;
    return scoreQuizAttempt({
      questions: snapshot.questions,
      answers: snapshot.answers,
    });
  }, [snapshot]);

  const recommendations = useMemo(
    () => (latestScore ? buildRecommendations(latestScore.skills) : []),
    [latestScore],
  );

  // Lazy-load Chart.js only when Overview tab renders canvases
  useEffect(() => {
    if (subTab !== 'overview' || entries.length === 0 || !trendCanvasRef.current) return;
    let cancelled = false;
    let chart: Chart | null = null;
    void renderScoreTrendChart(trendCanvasRef.current, entries).then((instance) => {
      if (cancelled) instance.destroy();
      else chart = instance;
    });
    return () => {
      cancelled = true;
      chart?.destroy();
    };
  }, [subTab, entries]);

  useEffect(() => {
    if (subTab !== 'overview' || !latestScore || !skillCanvasRef.current) return;
    const hasData = Object.values(latestScore.skills).some((s) => s.total > 0);
    if (!hasData) return;
    let cancelled = false;
    let chart: Chart | null = null;
    void renderSkillBarChart(skillCanvasRef.current, latestScore.skills).then((instance) => {
      if (cancelled) instance.destroy();
      else chart = instance;
    });
    return () => {
      cancelled = true;
      chart?.destroy();
    };
  }, [subTab, latestScore]);

  const latest = entries.at(-1);
  const highest = entries.length > 0 ? Math.max(...entries.map((e) => e.score)) : 0;
  const avgSec =
    entries.length > 0
      ? Math.round(entries.reduce((sum, e) => sum + e.durationSec, 0) / entries.length)
      : 0;

  const hasAnyReports =
    Object.values(historyByTarget).some((list) => list.length > 0) ||
    dictationHistory.length > 0 ||
    weakWords.length > 0;

  return (
    <div className="space-y-5">
      <ParentSubNav active="dashboard" />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <p className="text-xs text-ink-muted">สมุดพกคะแนน · Parent Dashboard</p>
          <h1 className="mt-0.5 text-xl font-bold text-ink-strong">รายงานผลพัฒนาการ</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <WorkbookSelect
            aria-label="เลือกบทหรือชุดสอบที่ต้องการดูรายงาน"
            align="right"
            value={targetId}
            onChange={(val) => setTargetId(val)}
            options={[
              ...units.map((u) => {
                const count = historyByTarget[u.id]?.length ?? 0;
                return {
                  group: 'ฝึกผสมรายบท',
                  value: u.id,
                  label: `${u.code}: ${u.titleEn}${count > 0 ? ` (${count} ครั้ง)` : ''}`,
                };
              }),
              ...unitExams.map((ex) => {
                const count = historyByTarget[ex.id]?.length ?? 0;
                return {
                  group: 'สอบท้ายบท',
                  value: ex.id,
                  label: `${ex.title}${count > 0 ? ` (${count} ครั้ง)` : ''}`,
                };
              }),
              ...termExamsWithHistory.map((ex) => {
                const count = historyByTarget[ex.id]?.length ?? 0;
                return {
                  group: 'ข้อสอบรวมเดิม (มีประวัติ)',
                  value: ex.id,
                  label: `${ex.title} (${count} ครั้ง)`,
                };
              }),
            ]}
          />
          <button
            type="button"
            disabled={!hasAnyReports}
            onClick={() => {
              setClearMode('all');
              setLockOpen(true);
            }}
            className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md border-stamp-err bg-stamp-err-bg px-3 py-1.5 text-xs font-semibold text-stamp-err disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            ล้างรายงานทั้งหมด
          </button>
        </div>
      </div>

      <fieldset aria-label="หัวข้อรายงาน" className="flex flex-wrap gap-1.5">
        {(
          [
            ['overview', 'ภาพรวม & กราฟ'],
            ['review', 'เฉลยรายข้อ'],
            ['dictation', `ประวัติเขียนตามคำบอก (${dictationHistory.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={subTab === key}
            onClick={() => setSubTab(key)}
            className={cn(
              'min-h-10 rounded-md border px-3 py-1.5 text-xs font-semibold',
              subTab === key
                ? 'border-ink bg-ink text-paper'
                : 'border-[#C6B89E] bg-card text-[#5C4F45]',
            )}
          >
            {label}
          </button>
        ))}
      </fieldset>

      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="wb-card rounded-md p-3.5">
              <div className="text-xs text-ink-muted">จำนวนครั้งที่ทำ</div>
              <div className="font-display mt-1 text-2xl font-bold text-ink-strong tabular-nums">
                {entries.length}
              </div>
            </div>
            <div className="wb-card rounded-md p-3.5">
              <div className="text-xs text-ink-muted">คะแนนล่าสุด</div>
              <div className="font-display mt-1 text-2xl font-bold text-sage tabular-nums">
                {latest ? latest.score : '-'}
              </div>
            </div>
            <div className="wb-card rounded-md p-3.5">
              <div className="text-xs text-ink-muted">คะแนนสูงสุด</div>
              <div className="font-display mt-1 text-2xl font-bold text-ink-strong tabular-nums">
                {entries.length > 0 ? highest : '-'}
              </div>
            </div>
            <div className="wb-card rounded-md p-3.5">
              <div className="text-xs text-ink-muted">เวลาเฉลี่ย</div>
              <div className="font-display mt-1 text-2xl font-bold text-ink-strong tabular-nums">
                {entries.length > 0 ? `${avgSec} วิ` : '-'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <figure className="wb-card space-y-2 rounded-lg p-4">
              <figcaption className="text-sm font-bold text-ink-strong">
                แนวโน้มคะแนน (เต็ม 500)
              </figcaption>
              {entries.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-muted">
                  ยังไม่มีประวัติการทำแบบฝึกหัดในบทนี้
                </p>
              ) : (
                <div className="h-56 w-full">
                  <canvas ref={trendCanvasRef} aria-label="กราฟเส้นแสดงแนวโน้มคะแนน" />
                </div>
              )}
            </figure>

            <figure className="wb-card space-y-2 rounded-lg p-4">
              <figcaption className="text-sm font-bold text-ink-strong">
                ความแม่นยำแยกตามทักษะ (ครั้งล่าสุด)
              </figcaption>
              {!latestScore ? (
                <p className="py-10 text-center text-xs text-ink-muted">
                  ทำแบบฝึกหัดอย่างน้อย 1 ครั้งเพื่อดูการวิเคราะห์ทักษะ
                </p>
              ) : (
                <div className="h-56 w-full">
                  <canvas ref={skillCanvasRef} aria-label="กราฟแท่งแสดงความแม่นยำแต่ละทักษะ" />
                </div>
              )}
            </figure>
          </div>

          <section className="wb-card space-y-2 rounded-lg p-4">
            <h2 className="text-sm font-bold text-ink-strong">คำแนะนำสำหรับผู้ปกครอง</h2>
            {!latestScore ? (
              <p className="text-xs text-ink-muted">รอข้อมูลจากการทำแบบฝึกหัดครั้งล่าสุด</p>
            ) : recommendations.length === 0 ? (
              <p className="text-sm font-semibold text-stamp-ok">
                ยอดเยี่ยมมาก! ทุกทักษะทำได้ถึงเกณฑ์ 75% ขึ้นไป สามารถข้ามไปทบทวนบทถัดไปได้เลย
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink">
                {recommendations.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-[#CBBFA9] bg-desk px-4 py-3">
            <div className="text-xs">
              <span className="font-bold text-ink-strong">
                คำที่ต้องทบทวนตอนนี้: {weakWords.length} คำ
              </span>
              {weakWords.length > 0 && (
                <span className="ml-2 text-ink-muted">
                  ({weakWords.slice(0, 6).join(', ')}
                  {weakWords.length > 6 ? '…' : ''})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/learn"
                className="wb-btn inline-flex min-h-9 items-center rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink-strong"
              >
                ไปทบทวนบัตรคำ
              </Link>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setClearMode('target');
                    setLockOpen(true);
                  }}
                  className="wb-btn inline-flex min-h-9 items-center gap-1 rounded-md border-stamp-err bg-stamp-err-bg px-3 py-1.5 text-xs font-semibold text-stamp-err"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ล้างประวัติ
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'review' && (
        <div className="space-y-3">
          {!snapshot ? (
            <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
              ยังไม่มีเฉลยรายข้อสำหรับบทนี้
            </div>
          ) : (
            snapshot.questions.map((q, idx) => {
              const ans = snapshot.answers[idx] ?? null;
              const ok = ans !== null && checkQuestionAnswer(q, ans);
              const correctOpt = q.options.find((o) => o.isCorrect);
              const correctLabel =
                q.type === 'spelling_scrambled'
                  ? (q.expectedSpelling ?? q.targetWord.word)
                  : (correctOpt?.text ?? q.targetWord.word);
              const userLabel =
                ans === null
                  ? 'ข้ามข้อนี้'
                  : ans.kind === 'spelling'
                    ? ans.text
                    : (q.options.find((o) => o.id === ans.optionId)?.text ?? '-');

              return (
                <article
                  key={q.id}
                  className="wb-card flex flex-wrap items-start gap-4 rounded-lg p-4"
                >
                  <QuestionVisualView visual={q.visual} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink-strong">
                        ข้อที่ {idx + 1} · {q.skill}
                      </span>
                      <span
                        className={cn(
                          'rounded border px-2 py-0.5 font-semibold',
                          ans === null
                            ? 'border-rule bg-desk text-ink-muted'
                            : ok
                              ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok'
                              : 'border-stamp-err bg-stamp-err-bg text-stamp-err',
                        )}
                      >
                        {ans === null ? 'ข้าม' : ok ? 'ถูก' : 'ผิด'}
                      </span>
                    </div>
                    {q.promptEn && (
                      <div lang="en" className="font-display text-sm font-semibold text-ink-strong">
                        {q.promptEn}
                      </div>
                    )}
                    {q.promptTh && <div className="text-ink-muted">{q.promptTh}</div>}
                    <div>
                      คำตอบของน้อง: <strong lang="en">{userLabel}</strong> · เฉลย:{' '}
                      <strong lang="en" className="text-stamp-ok">
                        {correctLabel}
                      </strong>
                    </div>
                    {q.targetWord.explanation && (
                      <p className="text-ink-muted">{q.targetWord.explanation}</p>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {subTab === 'dictation' && (
        <section className="wb-card-flat overflow-x-auto rounded-lg">
          <table className="w-full min-w-[440px] border-collapse text-left text-xs">
            <caption className="border-b border-dashed border-[#D5C9B4] px-4 py-3 text-left text-sm font-bold text-ink-strong">
              ประวัติเขียนตามคำบอก
            </caption>
            <thead className="bg-desk text-[#5C4F45]">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  วันที่
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  รอบ
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  บท
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  คะแนน
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dashed divide-[#D5C9B4]">
              {dictationHistory.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                    ยังไม่มีประวัติเขียนตามคำบอก
                  </td>
                </tr>
              ) : (
                dictationHistory.map((h) => {
                  const customName = customSetById.get(h.roundId)?.name;
                  const unitLabel =
                    unitById.get(h.unitId)?.code ??
                    (h.unitId === 'custom_dictation' ? 'ชุดเพิ่มเอง' : h.unitId);
                  return (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5 tabular-nums">{h.dateLabel}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        {customName ?? h.roundId.toUpperCase()}
                      </td>
                      <td className="px-4 py-2.5">{unitLabel}</td>
                      <td className="px-4 py-2.5 font-bold text-sage tabular-nums">
                        {h.score} / {h.total}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      )}

      <ParentalLockDialog
        open={lockOpen}
        reason={
          clearMode === 'all'
            ? 'ล้างรายงานผลทั้งหมดของโปรไฟล์นี้ (ประวัติฝึกผสม, สอบท้ายบท, เขียนตามคำบอก และคำที่ต้องทบทวน) — ดาวและประวัติแลกรางวัลจะยังอยู่ครบ'
            : 'ยืนยันการล้างประวัติคะแนนของบทเรียนนี้ (กู้คืนไม่ได้)'
        }
        onApproved={() => {
          if (clearMode === 'all') {
            clearAllReports();
            pushToast('ล้างรายงานผลทั้งหมดเรียบร้อยแล้ว', 'ok');
          } else {
            clearTargetHistory(targetId);
            pushToast('ล้างประวัติเรียบร้อยแล้ว', 'ok');
          }
        }}
        onClose={() => setLockOpen(false)}
      />
    </div>
  );
}
