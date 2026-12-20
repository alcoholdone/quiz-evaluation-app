import type { WordEntry } from '@/content/schemas';
import type { Question, UserAnswer } from '@/engine';

export const STORAGE_PREFIX = 'quiz_v2_';

export const STORAGE_KEYS = {
  STATE: `${STORAGE_PREFIX}state`,
} as const;

export interface QuizHistoryEntry {
  id: string;
  unitOrExamId: string;
  mode: 'mixed' | 'qa' | 'exam';
  score: number;
  correctCount: number;
  total: number;
  durationSec: number;
  starsEarned: number;
  isFinalTest: boolean;
  dateLabel: string;
  timestamp: number;
}

export interface DictationHistoryEntry {
  id: string;
  roundId: string;
  unitId: string;
  score: number;
  total: number;
  dateLabel: string;
  timestamp: number;
}

export interface RedeemLogEntry {
  id: string;
  stars: number;
  baht: number;
  rate: number;
  item: string;
  paid: boolean;
  dateLabel: string;
  timestamp: number;
}

export interface SpecialScoreEntry {
  activity: 1 | 2 | 3 | 4;
  score: number;
  total: number;
  timestamp: number;
}

export interface ReviewSnapshot {
  unitOrExamId: string;
  questions: Question[];
  answers: UserAnswer[];
  timestamp: number;
}

export interface PersistedAppState {
  activeUnitId: string;
  totalStars: number;
  exchangeRate: number;
  weakWords: string[];
  historyByTarget: Record<string, QuizHistoryEntry[]>;
  customVocabByUnit: Record<string, WordEntry[]>;
  dictationHistory: DictationHistoryEntry[];
  redeemLog: RedeemLogEntry[];
  specialScores: Record<string, SpecialScoreEntry>;
}

export const DEFAULT_PERSISTED_STATE: PersistedAppState = {
  activeUnitId: 'unit_6',
  totalStars: 0,
  exchangeRate: 1,
  weakWords: [],
  historyByTarget: {},
  customVocabByUnit: {},
  dictationHistory: [],
  redeemLog: [],
  specialScores: {},
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizePersistedState(raw: unknown): PersistedAppState {
  if (!isRecord(raw)) return DEFAULT_PERSISTED_STATE;
  return {
    activeUnitId:
      typeof raw.activeUnitId === 'string' && raw.activeUnitId.length > 0
        ? raw.activeUnitId
        : DEFAULT_PERSISTED_STATE.activeUnitId,
    totalStars:
      typeof raw.totalStars === 'number' && Number.isFinite(raw.totalStars) && raw.totalStars >= 0
        ? raw.totalStars
        : 0,
    exchangeRate:
      typeof raw.exchangeRate === 'number' &&
      Number.isFinite(raw.exchangeRate) &&
      raw.exchangeRate > 0
        ? raw.exchangeRate
        : 1,
    weakWords: Array.isArray(raw.weakWords)
      ? raw.weakWords.filter((w): w is string => typeof w === 'string')
      : [],
    historyByTarget: isRecord(raw.historyByTarget)
      ? (raw.historyByTarget as Record<string, QuizHistoryEntry[]>)
      : {},
    customVocabByUnit: isRecord(raw.customVocabByUnit)
      ? (raw.customVocabByUnit as Record<string, WordEntry[]>)
      : {},
    dictationHistory: Array.isArray(raw.dictationHistory)
      ? (raw.dictationHistory as DictationHistoryEntry[])
      : [],
    redeemLog: Array.isArray(raw.redeemLog) ? (raw.redeemLog as RedeemLogEntry[]) : [],
    specialScores: isRecord(raw.specialScores)
      ? (raw.specialScores as Record<string, SpecialScoreEntry>)
      : {},
  };
}

export function loadPersistedState(): PersistedAppState {
  if (typeof window === 'undefined') return DEFAULT_PERSISTED_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.STATE);
    if (!raw) return DEFAULT_PERSISTED_STATE;
    return sanitizePersistedState(JSON.parse(raw) as unknown);
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

export function savePersistedState(data: PersistedAppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode failures cleanly.
  }
}

function reviewKey(targetId: string): string {
  return `${STORAGE_PREFIX}review_${targetId}`;
}

export function saveReviewSnapshot(snapshot: ReviewSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(reviewKey(snapshot.unitOrExamId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota failures.
  }
}

export function loadReviewSnapshot(targetId: string): ReviewSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(reviewKey(targetId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReviewSnapshot>;
    if (
      parsed &&
      Array.isArray(parsed.questions) &&
      Array.isArray(parsed.answers) &&
      typeof parsed.unitOrExamId === 'string'
    ) {
      return parsed as ReviewSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export function removeReviewSnapshot(targetId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(reviewKey(targetId));
  } catch {
    // Ignore storage errors.
  }
}

export function formatThaiShortDate(timestamp = Date.now()): string {
  return new Date(timestamp).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
  });
}
