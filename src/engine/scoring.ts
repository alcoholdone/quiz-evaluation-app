import { checkQuestionAnswer } from './question-types/registry';
import type { Question, UserAnswer } from './types';

export interface SkillScore {
  total: number;
  correct: number;
}

export interface QuestionResult {
  questionId: number;
  skill: string;
  word: string;
  status: 'correct' | 'wrong' | 'skipped';
}

export interface QuizAttemptScore {
  correctCount: number;
  skippedCount: number;
  wrongCount: number;
  total: number;
  scaledScore: number;
  baseStars: number;
  bonusStars: number;
  totalStars: number;
  skills: Record<string, SkillScore>;
  updatedWeakWords: string[];
  results: QuestionResult[];
}

export function calculateStarsEarned(correctCount: number, totalQuestions: number): number {
  if (!totalQuestions || totalQuestions <= 0) return 0;
  const ratio = correctCount / totalQuestions;
  if (ratio >= 1) return 3;
  if (ratio >= 0.8) return 2;
  if (ratio >= 0.5) return 1;
  return 0;
}

export interface ScoreQuizAttemptInput {
  questions: readonly Question[];
  answers: readonly UserAnswer[];
  bonusStars?: number;
  existingWeakWords?: readonly string[];
}

const DEFAULT_SKILLS = [
  'Listening',
  'Word Recognition',
  'Visual Matching',
  'Spelling & Phonics',
  'Sentence Q&A',
] as const;

export function scoreQuizAttempt({
  questions,
  answers,
  bonusStars = 0,
  existingWeakWords = [],
}: ScoreQuizAttemptInput): QuizAttemptScore {
  const skills: Record<string, SkillScore> = {};
  for (const name of DEFAULT_SKILLS) {
    skills[name] = { total: 0, correct: 0 };
  }

  const weakWords = new Set(existingWeakWords);
  const results: QuestionResult[] = [];

  let correctCount = 0;
  let skippedCount = 0;
  let wrongCount = 0;

  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    if (!q) continue;
    const ans = answers[i] ?? null;
    const wordText = q.targetWord.word;

    const skillBucket = skills[q.skill] ?? { total: 0, correct: 0 };
    skillBucket.total += 1;
    skills[q.skill] = skillBucket;

    if (ans === null) {
      skippedCount += 1;
      weakWords.add(wordText);
      results.push({ questionId: q.id, skill: q.skill, word: wordText, status: 'skipped' });
    } else if (checkQuestionAnswer(q, ans)) {
      correctCount += 1;
      skillBucket.correct += 1;
      weakWords.delete(wordText);
      results.push({ questionId: q.id, skill: q.skill, word: wordText, status: 'correct' });
    } else {
      wrongCount += 1;
      weakWords.add(wordText);
      results.push({ questionId: q.id, skill: q.skill, word: wordText, status: 'wrong' });
    }
  }

  const total = questions.length;
  const scaledScore = total > 0 ? Math.round((correctCount / total) * 500) : 0;
  const baseStars = calculateStarsEarned(correctCount, total);

  return {
    correctCount,
    skippedCount,
    wrongCount,
    total,
    scaledScore,
    baseStars,
    bonusStars,
    totalStars: baseStars + bonusStars,
    skills,
    updatedWeakWords: [...weakWords],
    results,
  };
}
