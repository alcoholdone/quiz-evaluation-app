import { Link } from '@tanstack/react-router';
import { ArrowRight, Delete, RotateCcw, SkipForward, Star, Turtle, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/app/store';
import {
  checkQuestionAnswer,
  type Question,
  type QuizAttemptScore,
  scoreQuizAttempt,
  type UserAnswer,
} from '@/engine';
import { makeUtterance, playFeedbackSounds, speakEN, stopAllSpeech } from '@/services/speech';
import { cn } from '@/shared/lib/cn';
import { QuestionVisualView } from '@/shared/ui/QuestionVisualView';
import { WordMediaView } from '@/shared/ui/WordMediaView';

export interface QuizArenaProps {
  title: string;
  subtitle?: string;
  unitOrExamId: string;
  mode: 'mixed' | 'qa' | 'exam';
  questions: Question[];
  bonusStars?: number;
  onRestart: () => void;
  toolbar?: React.ReactNode;
}

const THAI_KEYS = ['ก', 'ข', 'ค', 'ง'] as const;

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuizArena({
  title,
  subtitle,
  unitOrExamId,
  mode,
  questions,
  bonusStars = 0,
  onRestart,
  toolbar,
}: QuizArenaProps) {
  const recordQuizAttempt = useAppStore((s) => s.recordQuizAttempt);
  const weakWords = useAppStore((s) => s.weakWords);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<UserAnswer[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [feedback, setFeedback] = useState<{
    status: 'correct' | 'wrong' | 'skipped';
    message: string;
  } | null>(null);
  const [result, setResult] = useState<QuizAttemptScore | null>(null);

  // Spelling question state
  const [spellPickedIndices, setSpellPickedIndices] = useState<number[]>([]);

  const currentQuestion = questions[currentIndex];

  // Reset internal state whenever a fresh question set arrives.
  useEffect(() => {
    setCurrentIndex(0);
    setAnswers(Array.from({ length: questions.length }, () => null));
    setElapsedSec(0);
    setFeedback(null);
    setResult(null);
    setSpellPickedIndices([]);
    stopAllSpeech();
  }, [questions]);

  useEffect(() => {
    if (result || questions.length === 0) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [result, questions.length]);

  useEffect(() => {
    return () => stopAllSpeech();
  }, []);

  // Auto-read prompt for audio / phonics questions
  useEffect(() => {
    if (!currentQuestion || feedback || result) return;
    const id = setTimeout(() => {
      if (currentQuestion.type === 'audio') {
        speakEN(currentQuestion.targetWord.word, 0.8);
      } else if (currentQuestion.type === 'phonics_midterm' && currentQuestion.phonicsLetter) {
        speakEN(currentQuestion.phonicsLetter, 0.75);
      } else if (currentQuestion.promptEn && currentQuestion.type !== 'fill_blank') {
        speakEN(currentQuestion.promptEn, 0.85);
      }
    }, 320);
    return () => clearTimeout(id);
  }, [currentQuestion, feedback, result]);

  const finishAttempt = useCallback(
    (finalAnswers: UserAnswer[]) => {
      stopAllSpeech();
      const computed = scoreQuizAttempt({
        questions,
        answers: finalAnswers,
        bonusStars,
        existingWeakWords: weakWords,
      });
      setResult(computed);
      recordQuizAttempt({
        unitOrExamId,
        mode,
        durationSec: elapsedSec,
        score: computed,
        questions,
        answers: finalAnswers,
      });
      playFeedbackSounds([
        makeUtterance(
          computed.baseStars >= 2 ? 'เก่งมากเลย ทำแบบฝึกหัดจบแล้วจ้า' : 'ทำจบแล้ว ลองทบทวนคำที่ยังไม่แม่นนะจ๊ะ',
          'th-TH',
          1,
        ),
      ]);
    },
    [questions, bonusStars, weakWords, recordQuizAttempt, unitOrExamId, mode, elapsedSec],
  );

  const commitAnswer = (answer: UserAnswer) => {
    if (!currentQuestion || feedback) return;
    const nextAnswers = [...answers];
    nextAnswers[currentIndex] = answer;
    setAnswers(nextAnswers);

    if (answer === null) {
      setFeedback({
        status: 'skipped',
        message: `ข้ามข้อนี้ — คำตอบคือ "${currentQuestion.targetWord.word}" (${currentQuestion.targetWord.meaning})`,
      });
      return;
    }

    const ok = checkQuestionAnswer(currentQuestion, answer);
    const correctOpt = currentQuestion.options.find((o) => o.isCorrect);
    const correctText =
      currentQuestion.type === 'spelling_scrambled'
        ? (currentQuestion.expectedSpelling ?? currentQuestion.targetWord.word)
        : (correctOpt?.text ?? currentQuestion.targetWord.word);

    const detail = currentQuestion.targetWord.explanation
      ? currentQuestion.targetWord.explanation
      : ok
        ? `"${correctText}" (${currentQuestion.targetWord.meaning})`
        : `คำตอบที่ถูกคือ "${correctText}" (${currentQuestion.targetWord.meaning})`;

    setFeedback({
      status: ok ? 'correct' : 'wrong',
      message: detail,
    });

    stopAllSpeech();
    if (ok) {
      playFeedbackSounds([
        makeUtterance(currentQuestion.targetWord.word, 'en-US', 0.85),
        makeUtterance('เก่งมากจ้า', 'th-TH', 1),
      ]);
    } else {
      playFeedbackSounds([
        makeUtterance('ลองดูเฉลยนะจ๊ะ', 'th-TH', 1),
        makeUtterance(currentQuestion.targetWord.word, 'en-US', 0.8),
      ]);
    }
  };

  const handleNext = () => {
    stopAllSpeech();
    setSpellPickedIndices([]);
    setFeedback(null);
    if (currentIndex + 1 >= questions.length) {
      finishAttempt(answers);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const assembledSpelling = useMemo(() => {
    if (!currentQuestion?.scrambledLetters) return '';
    return spellPickedIndices.map((idx) => currentQuestion.scrambledLetters?.[idx] ?? '').join('');
  }, [currentQuestion, spellPickedIndices]);

  if (questions.length === 0) {
    return (
      <div className="wb-card-flat rounded-md p-8 text-center text-sm text-ink-muted">
        กำลังเตรียมแบบฝึกหัด...
      </div>
    );
  }

  if (result) {
    const skillRows = Object.entries(result.skills).filter(([, s]) => s.total > 0);
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="wb-card space-y-5 rounded-lg p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-[#D5C9B4] pb-4">
            <div>
              <p className="text-xs font-semibold text-sage">สรุปผล · {title}</p>
              <h1 className="mt-0.5 text-2xl font-bold text-ink-strong">
                ทำได้ {result.correctCount} / {result.total} ข้อ
              </h1>
              <p className="mt-1 text-xs text-ink-muted">
                ใช้เวลา {formatTimer(elapsedSec)} · ข้าม {result.skippedCount} ข้อ
              </p>
            </div>
            <div className="rounded-md border-[1.5px] border-ink bg-desk px-4 py-2 text-center">
              <div className="font-display text-3xl font-bold text-ink-strong tabular-nums">
                {result.scaledScore}
              </div>
              <div className="text-xs text-ink-muted">คะแนนเต็ม 500</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-md border border-marigold bg-marigold-tint px-4 py-3 text-sm font-semibold text-[#7A5616]">
            <Star className="h-5 w-5 fill-marigold text-marigold" aria-hidden="true" />
            <span>ได้รับดาว +{result.baseStars} ดาว</span>
            {result.bonusStars > 0 && (
              <span className="rounded border border-marigold bg-card px-2 py-0.5 text-xs">
                โบนัสสอบ +{result.bonusStars} ดาว
              </span>
            )}
            <span className="ml-auto font-bold tabular-nums">รวม +{result.totalStars} ดาว</span>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-ink-strong">แยกตามทักษะ</h2>
            <ul className="space-y-2">
              {skillRows.map(([skillName, s]) => {
                const pct = Math.round((s.correct / s.total) * 100);
                return (
                  <li key={skillName} className="space-y-1 text-xs">
                    <div className="flex justify-between font-medium">
                      <span>{skillName}</span>
                      <span className="tabular-nums text-ink-muted">
                        {s.correct}/{s.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full border border-ink bg-tab">
                      <div className="h-full bg-sage" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2.5 border-t border-dashed border-[#D5C9B4] pt-4">
            <button
              type="button"
              onClick={onRestart}
              className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-sage px-4 py-2 text-sm font-semibold text-paper"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              ทำชุดใหม่อีกครั้ง
            </button>
            <Link
              to="/dashboard"
              className="wb-btn inline-flex min-h-11 items-center rounded-md bg-card px-4 py-2 text-sm font-semibold text-ink-strong"
            >
              ดูรายงานผล
            </Link>
            <Link
              to="/"
              className="wb-btn inline-flex min-h-11 items-center rounded-md bg-desk px-4 py-2 text-sm font-semibold text-ink-strong"
            >
              กลับสารบัญ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) return null;

  const progressPct = Math.round(((currentIndex + (feedback ? 1 : 0)) / questions.length) * 100);
  const currentAnswer = answers[currentIndex] ?? null;
  const isPictureOptions =
    currentQuestion.type === 'audio' || currentQuestion.type === 'thai_image';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <h1 className="text-lg font-bold text-ink-strong sm:text-xl">{title}</h1>
          {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {toolbar}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[#5C4F45]">
          <span className="font-bold text-ink-strong">
            ข้อที่ {currentIndex + 1} จาก {questions.length} ·{' '}
            <span className="font-medium text-sage">{currentQuestion.skill}</span>
          </span>
          <span className="tabular-nums">เวลา {formatTimer(elapsedSec)}</span>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full border border-ink bg-tab"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="ความคืบหน้าแบบฝึกหัด"
        >
          <div
            className="h-full bg-sage transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="wb-card space-y-5 rounded-lg p-4 sm:p-6">
        {/* Question Prompt Block */}
        <div className="space-y-3 border-b border-dashed border-[#D5C9B4] pb-4 text-center">
          {currentQuestion.type === 'audio' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-sage">ฟังเสียงแล้วเลือกรูปที่ตรงกับคำศัพท์</p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => speakEN(currentQuestion.targetWord.word, 0.8)}
                  className="wb-btn inline-flex min-h-12 items-center gap-2 rounded-md bg-sage px-5 py-2.5 text-sm font-semibold text-paper"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ฟังเสียงคำศัพท์
                </button>
                <button
                  type="button"
                  onClick={() => speakEN(currentQuestion.targetWord.word, 0.45)}
                  className="wb-btn inline-flex min-h-12 items-center gap-1.5 rounded-md bg-desk px-3.5 py-2.5 text-sm font-semibold text-ink-strong"
                >
                  <Turtle className="h-4 w-4" aria-hidden="true" />
                  ช้าๆ
                </button>
              </div>
            </div>
          )}

          {currentQuestion.type === 'thai_image' && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-sage">เลือกรูปภาพที่ตรงกับความหมาย</p>
              <p className="text-3xl font-bold text-ink-strong">
                {currentQuestion.targetWord.meaning}
              </p>
            </div>
          )}

          {currentQuestion.type === 'visual_word' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-sage">ดูรูปภาพแล้วเลือกคำศัพท์ภาษาอังกฤษ</p>
              <QuestionVisualView
                visual={currentQuestion.visual}
                alt={currentQuestion.targetWord.meaning}
                size="lg"
              />
            </div>
          )}

          {currentQuestion.type === 'phonics_midterm' && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-sage">Phonics · คำไหนขึ้นต้นด้วยเสียงตัวอักษรนี้?</p>
              <div className="flex items-center justify-center gap-3">
                <span
                  lang="en"
                  className="font-display inline-flex h-16 w-16 items-center justify-center rounded-md border-2 border-ink bg-marigold-tint text-4xl font-bold text-ink-strong"
                >
                  {currentQuestion.phonicsLetter}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakEN(currentQuestion.phonicsLetter ?? currentQuestion.targetWord.word, 0.7)
                  }
                  className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-card px-3.5 py-2 text-xs font-semibold text-ink-strong"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ฟังเสียง
                </button>
              </div>
            </div>
          )}

          {currentQuestion.type === 'spelling_scrambled' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-sage">เรียงตัวอักษรให้เป็นคำศัพท์ที่ถูกต้อง</p>
              <QuestionVisualView
                visual={currentQuestion.visual}
                alt={currentQuestion.targetWord.meaning}
                size="md"
              />
              <p className="text-lg font-bold text-ink-strong">
                {currentQuestion.targetWord.meaning}
              </p>
              <button
                type="button"
                onClick={() => speakEN(currentQuestion.targetWord.word, 0.75)}
                className="wb-btn inline-flex min-h-9 items-center gap-1.5 rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink-strong"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ฟังเสียงคำใบ้
              </button>
            </div>
          )}

          {(currentQuestion.type === 'sentence_qa' ||
            currentQuestion.type === 'grammar_an' ||
            currentQuestion.type === 'grammar_midterm' ||
            currentQuestion.type === 'fill_blank') && (
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-sage">
                  {currentQuestion.type === 'grammar_an'
                    ? 'เลือกประโยค It’s a / an ที่ถูกต้อง'
                    : currentQuestion.type === 'fill_blank'
                      ? 'เติมคำในช่องว่างให้ถูกต้อง'
                      : 'อ่านคำถาม ดูรูป แล้วเลือกคำตอบ'}
                </p>
                {currentQuestion.promptEn && (
                  <p
                    lang="en"
                    className="font-display whitespace-pre-line text-xl font-semibold text-ink-strong sm:text-2xl"
                  >
                    {currentQuestion.promptEn}
                  </p>
                )}
                {currentQuestion.promptTh && (
                  <p className="text-sm text-ink-muted">{currentQuestion.promptTh}</p>
                )}
              </div>

              <QuestionVisualView
                visual={currentQuestion.visual}
                alt={currentQuestion.targetWord.meaning}
                size="md"
              />

              {currentQuestion.promptEn && currentQuestion.type !== 'fill_blank' && (
                <button
                  type="button"
                  onClick={() => speakEN(currentQuestion.promptEn ?? '', 0.85)}
                  className="wb-btn inline-flex min-h-9 items-center gap-1.5 rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink-strong"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ฟังคำถาม
                </button>
              )}
            </div>
          )}
        </div>

        {/* Answer Area */}
        {currentQuestion.type === 'spelling_scrambled' && currentQuestion.scrambledLetters ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-1.5" lang="en">
              {currentQuestion.scrambledLetters
                .map((_, slotPos) => ({ slotPos, key: `q${currentQuestion.id}-slot-${slotPos}` }))
                .map(({ slotPos, key }) => {
                  const pickedTileIdx = spellPickedIndices[slotPos];
                  const ch =
                    pickedTileIdx !== undefined
                      ? currentQuestion.scrambledLetters?.[pickedTileIdx]
                      : undefined;
                  return (
                    <div
                      key={key}
                      className={cn(
                        'font-display flex h-12 w-10 items-center justify-center rounded-md border-[1.5px] text-xl font-bold',
                        ch
                          ? 'border-ink bg-card text-ink-strong'
                          : 'border-dashed border-ink-muted bg-[#F7F3EA]',
                      )}
                    >
                      {ch ?? ''}
                    </div>
                  );
                })}
            </div>

            <div className="flex flex-wrap justify-center gap-2" lang="en">
              {currentQuestion.scrambledLetters
                .map((letter, tilePos) => ({
                  letter,
                  tilePos,
                  key: `q${currentQuestion.id}-tile-${tilePos}-${letter}`,
                }))
                .map(({ letter, tilePos, key }) => {
                  const used = spellPickedIndices.includes(tilePos);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={used || feedback !== null}
                      onClick={() => {
                        speakEN(letter.toLowerCase(), 0.7);
                        setSpellPickedIndices((prev) => [...prev, tilePos]);
                      }}
                      className="wb-btn font-display flex h-12 min-w-11 items-center justify-center rounded-md bg-card px-3 text-xl font-bold text-ink-strong"
                    >
                      {letter}
                    </button>
                  );
                })}
            </div>

            {!feedback && (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={spellPickedIndices.length === 0}
                  onClick={() => setSpellPickedIndices((prev) => prev.slice(0, -1))}
                  className="wb-btn inline-flex min-h-10 items-center gap-1 rounded-md bg-card px-3 py-2 text-xs font-semibold text-ink-strong"
                >
                  <Delete className="h-3.5 w-3.5" aria-hidden="true" />
                  ลบตัวล่าสุด
                </button>
                <button
                  type="button"
                  disabled={spellPickedIndices.length !== currentQuestion.scrambledLetters.length}
                  onClick={() => commitAnswer({ kind: 'spelling', text: assembledSpelling })}
                  className="wb-btn inline-flex min-h-10 items-center rounded-md bg-sage px-5 py-2 text-xs font-semibold text-paper"
                >
                  ตรวจคำตอบ
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            className={cn(
              'grid gap-2.5',
              isPictureOptions ? 'grid-cols-2 sm:gap-3' : 'grid-cols-1 sm:grid-cols-2',
            )}
          >
            {currentQuestion.options.map((opt, idx) => {
              const isSelected =
                currentAnswer?.kind === 'choice' && currentAnswer.optionId === opt.id;
              const showCorrect = feedback !== null && opt.isCorrect;
              const showWrong = feedback !== null && isSelected && !opt.isCorrect;
              const isPictureCard = isPictureOptions && Boolean(opt.media);

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={feedback !== null}
                  onClick={() => commitAnswer({ kind: 'choice', optionId: opt.id })}
                  className={cn(
                    'wb-btn flex rounded-md transition-colors',
                    isPictureCard
                      ? 'relative min-h-36 flex-col items-center justify-center gap-2 px-3 pt-9 pb-3 text-center sm:min-h-40'
                      : 'min-h-14 items-center gap-3 px-3.5 py-3 text-left',
                    showCorrect
                      ? 'border-stamp-ok bg-stamp-ok-bg text-stamp-ok opacity-100'
                      : showWrong
                        ? 'border-stamp-err bg-stamp-err-bg text-stamp-err opacity-100'
                        : 'bg-card text-ink-strong',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded border-[1.5px] border-current bg-paper text-xs font-bold',
                      isPictureCard && 'absolute top-2.5 left-2.5',
                    )}
                  >
                    {THAI_KEYS[idx] ?? idx + 1}
                  </span>

                  {isPictureCard && opt.media ? (
                    <div className="flex w-full min-w-0 flex-col items-center gap-1.5">
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-md border border-[#D5C9B4] bg-[#F7F3EA] p-2 sm:h-24 sm:w-24">
                        <WordMediaView
                          media={opt.media}
                          unitSlug={opt.unitSlug}
                          emojiClassName="text-4xl sm:text-5xl"
                        />
                      </div>
                      {feedback && (
                        <div className="w-full min-w-0 break-words text-xs leading-snug">
                          <div className="font-bold">{opt.word ?? opt.text}</div>
                          {opt.sublabel && <div className="opacity-80">{opt.sublabel}</div>}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <div lang="en" className="font-display text-base font-semibold leading-snug">
                        {opt.text}
                      </div>
                      {feedback && opt.sublabel && (
                        <div className="text-xs opacity-80">{opt.sublabel}</div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Rubber Stamp Feedback */}
        {feedback && (
          <div
            role="status"
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3 text-sm font-semibold',
              feedback.status === 'correct' ? 'rubber-stamp-ok' : 'rubber-stamp-err',
            )}
          >
            <span className="min-w-0 flex-1">{feedback.message}</span>
            <span className="shrink-0 rounded border border-current px-2 py-0.5 text-xs font-bold">
              {feedback.status === 'correct'
                ? 'ผ่าน'
                : feedback.status === 'skipped'
                  ? 'ข้าม'
                  : 'ลองใหม่'}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-dashed border-[#D5C9B4] pt-3">
          {!feedback ? (
            <button
              type="button"
              onClick={() => commitAnswer(null)}
              className="wb-btn inline-flex min-h-10 items-center gap-1.5 rounded-md bg-desk px-3.5 py-2 text-xs font-semibold text-ink"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              ข้ามข้อนี้
            </button>
          ) : (
            <span />
          )}

          {feedback && (
            <button
              type="button"
              onClick={handleNext}
              className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-sage px-5 py-2 text-sm font-semibold text-paper"
            >
              {currentIndex + 1 >= questions.length ? 'สรุปคะแนน' : 'ข้อถัดไป'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
