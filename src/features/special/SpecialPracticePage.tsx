import { Link } from '@tanstack/react-router';
import { ArrowRight, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '@/app/store';
import { getUnitMeta, loadUnitSpecial } from '@/content/registry';
import type { SpecialPracticeFile } from '@/content/schemas';
import {
  checkQuestionAnswer,
  createDefaultRng,
  generateSpecialPractice,
  type Question,
  type SpecialActivityId,
} from '@/engine';
import {
  makeUtterance,
  playFeedbackSounds,
  speakSentenceEN,
  stopAllSpeech,
} from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { QuestionVisualView } from '@/shared/ui/QuestionVisualView';
import { TestsSubNav } from '@/shared/ui/TestsSubNav';

const ACTIVITIES: ReadonlyArray<{ id: SpecialActivityId; title: string; subtitle: string }> = [
  { id: 1, title: "1. What's this?", subtitle: 'เอกพจน์ 7 ข้อ' },
  { id: 2, title: '2. What are these?', subtitle: 'พหูพจน์ 7 ข้อ' },
  { id: 3, title: '3. How many?', subtitle: 'นับจำนวน 8 ข้อ' },
  { id: 4, title: '4. Fill in the blank', subtitle: 'เติมคำ 6 ข้อ' },
];

export function SpecialPracticePage() {
  const specialScores = useAppStore((s) => s.specialScores);
  const recordSpecialScore = useAppStore((s) => s.recordSpecialScore);

  const [specialData, setSpecialData] = useState<SpecialPracticeFile | null>(null);
  const [activity, setActivity] = useState<SpecialActivityId>(1);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [pickedOptionId, setPickedOptionId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const unitMeta = getUnitMeta('unit_3');
  const unitSlug = unitMeta?.slug ?? 'unit-03-friends';

  useEffect(() => {
    let active = true;
    void loadUnitSpecial('unit_3').then((data) => {
      if (active) setSpecialData(data);
    });
    return () => {
      active = false;
      stopAllSpeech();
    };
  }, []);

  const startActivity = useCallback(
    (actId: SpecialActivityId, data: SpecialPracticeFile) => {
      stopAllSpeech();
      setActivity(actId);
      setQuestions(
        generateSpecialPractice({
          activity: actId,
          specialData: data,
          unitSlug,
          rng: createDefaultRng(),
        }),
      );
      setIndex(0);
      setScore(0);
      setPickedOptionId(null);
      setFinished(false);
    },
    [unitSlug],
  );

  useEffect(() => {
    if (specialData) {
      startActivity(1, specialData);
    }
  }, [specialData, startActivity]);

  const currentQuestion = questions[index];

  useEffect(() => {
    if (!currentQuestion || pickedOptionId || finished || activity === 4) return;
    const id = setTimeout(() => {
      if (currentQuestion.promptEn) speakSentenceEN(currentQuestion.promptEn);
    }, 350);
    return () => clearTimeout(id);
  }, [currentQuestion, pickedOptionId, finished, activity]);

  const handleSelect = (optionId: string) => {
    if (!currentQuestion || pickedOptionId) return;
    setPickedOptionId(optionId);
    const ok = checkQuestionAnswer(currentQuestion, { kind: 'choice', optionId });
    if (ok) {
      setScore((s) => s + 1);
      playFeedbackSounds([makeUtterance('เก่งมากจ้า', 'th-TH', 1)]);
    } else {
      playFeedbackSounds([makeUtterance('ลองดูคำตอบที่ถูกนะจ๊ะ', 'th-TH', 1)]);
    }
  };

  const handleNext = () => {
    stopAllSpeech();
    if (index + 1 >= questions.length) {
      recordSpecialScore(activity, score, questions.length);
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setPickedOptionId(null);
    }
  };

  if (!specialData) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังโหลดแบบฝึกพิเศษ Unit 3...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <TestsSubNav active="practice" />

      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-rule bg-desk px-3.5 py-2 text-xs">
        <Link
          to="/game"
          className="wb-btn inline-flex min-h-9 items-center rounded bg-card px-2.5 py-1 font-semibold text-ink-strong"
        >
          แบบฝึกหัดสุ่ม
        </Link>
        <span className="inline-flex min-h-9 items-center gap-1 rounded border border-plum bg-plum-tint px-2.5 py-1 font-semibold text-plum">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          แบบฝึกพิเศษ (4 กิจกรรม)
        </span>
      </div>

      <div className="border-b border-dashed border-[#CBBFA9] pb-3">
        <p className="text-xs text-plum">แบบฝึกพิเศษ · {unitMeta?.code ?? 'Unit 3'}</p>
        <h1 className="mt-0.5 text-xl font-bold text-ink-strong">
          Friends &amp; Play · ฝึกประโยคและพหูพจน์
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ACTIVITIES.map((act) => {
          const active = act.id === activity;
          const saved = specialScores[String(act.id)];
          return (
            <button
              key={act.id}
              type="button"
              aria-pressed={active}
              onClick={() => startActivity(act.id, specialData)}
              className={cn(
                'wb-btn rounded-md p-3 text-left transition-colors',
                active ? 'border-plum bg-plum-tint text-plum' : 'bg-card text-ink-strong',
              )}
            >
              <div lang="en" className="font-display text-sm font-bold">
                {act.title}
              </div>
              <div className="mt-0.5 text-xs text-ink-muted">{act.subtitle}</div>
              {saved && (
                <div className="mt-1 text-xs font-semibold text-sage">
                  ล่าสุด: {saved.score}/{saved.total}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {finished ? (
        <div className="wb-card mx-auto max-w-lg space-y-4 rounded-lg p-6 text-center">
          <p className="text-xs font-semibold text-plum">จบกิจกรรมที่ {activity}</p>
          <h2 className="text-3xl font-bold text-ink-strong">
            ทำได้ {score} / {questions.length} ข้อ
          </h2>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => startActivity(activity, specialData)}
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-plum px-4 py-2 text-xs font-semibold text-paper"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              ทำกิจกรรมนี้อีกครั้ง
            </button>
            {activity < 4 && (
              <button
                type="button"
                onClick={() => startActivity((activity + 1) as SpecialActivityId, specialData)}
                className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-4 py-2 text-xs font-semibold text-paper"
              >
                กิจกรรมถัดไป
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ) : (
        currentQuestion && (
          <div className="wb-card mx-auto max-w-lg space-y-4 rounded-lg p-5">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>
                  ข้อที่ {index + 1} / {questions.length}
                </span>
                <span className="text-plum">คะแนน {score}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full border border-ink bg-tab">
                <div
                  className="h-full bg-plum transition-all"
                  style={{
                    width: `${Math.round(((index + (pickedOptionId ? 1 : 0)) / questions.length) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-3 border-b border-dashed border-[#D5C9B4] pb-4 text-center">
              {currentQuestion.promptEn && (
                <p
                  lang="en"
                  className="font-display whitespace-pre-line text-xl font-bold text-ink-strong"
                >
                  {currentQuestion.promptEn}
                </p>
              )}
              {currentQuestion.promptTh && (
                <p className="text-xs text-ink-muted">{currentQuestion.promptTh}</p>
              )}
              <QuestionVisualView
                visual={currentQuestion.visual}
                alt={currentQuestion.targetWord.meaning}
                size="md"
              />
              {activity !== 4 && currentQuestion.promptEn && (
                <button
                  type="button"
                  onClick={() => speakSentenceEN(currentQuestion.promptEn ?? '')}
                  className="wb-btn inline-flex min-h-9 items-center gap-1 rounded-md bg-card px-3 py-1 text-xs font-semibold text-ink-strong"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ฟังคำถาม
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {currentQuestion.options.map((opt) => {
                const selected = pickedOptionId === opt.id;
                const showOk = pickedOptionId !== null && opt.isCorrect;
                const showErr = pickedOptionId !== null && selected && !opt.isCorrect;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={pickedOptionId !== null}
                    onClick={() => handleSelect(opt.id)}
                    lang="en"
                    className={cn(
                      'wb-btn font-display min-h-14 rounded-md px-3.5 py-3 text-base font-semibold',
                      showOk
                        ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok opacity-100'
                        : showErr
                          ? 'border-stamp-err bg-stamp-err-bg text-stamp-err opacity-100'
                          : 'bg-card text-ink-strong',
                    )}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>

            {pickedOptionId && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleNext}
                  className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-sage px-5 py-2 text-xs font-semibold text-paper"
                >
                  {index + 1 >= questions.length ? 'สรุปคะแนน' : 'ข้อถัดไป'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
