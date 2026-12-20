import { create } from 'zustand';
import type { WordEntry } from '@/content/schemas';
import type { Question, QuizAttemptScore, UserAnswer } from '@/engine';
import {
  formatThaiShortDate,
  loadPersistedState,
  type PersistedAppState,
  removeReviewSnapshot,
  savePersistedState,
  saveReviewSnapshot,
} from '@/services/storage';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'ok' | 'warn';
}

export interface RecordQuizAttemptInput {
  unitOrExamId: string;
  mode: 'mixed' | 'qa' | 'exam';
  durationSec: number;
  score: QuizAttemptScore;
  questions: Question[];
  answers: UserAnswer[];
}

export interface AppStore extends PersistedAppState {
  toasts: ToastMessage[];
  setActiveUnit: (unitId: string) => void;
  recordQuizAttempt: (input: RecordQuizAttemptInput) => void;
  addCustomWord: (unitId: string, entry: WordEntry) => void;
  deleteCustomWord: (unitId: string, wordId: string) => void;
  recordDictation: (roundId: string, unitId: string, score: number, total: number) => void;
  recordSpecialScore: (activity: 1 | 2 | 3 | 4, score: number, total: number) => void;
  setExchangeRate: (rate: number) => void;
  redeemStars: (stars: number, item: string) => boolean;
  toggleRedeemPaid: (id: string) => void;
  clearTargetHistory: (targetId: string) => void;
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function extractPersisted(state: AppStore): PersistedAppState {
  return {
    activeUnitId: state.activeUnitId,
    totalStars: state.totalStars,
    exchangeRate: state.exchangeRate,
    weakWords: state.weakWords,
    historyByTarget: state.historyByTarget,
    customVocabByUnit: state.customVocabByUnit,
    dictationHistory: state.dictationHistory,
    redeemLog: state.redeemLog,
    specialScores: state.specialScores,
  };
}

const initial = loadPersistedState();

export const useAppStore = create<AppStore>((set, get) => {
  const persistAfter = (updater: (s: AppStore) => Partial<AppStore>) => {
    set((prev) => {
      const next = { ...prev, ...updater(prev) };
      savePersistedState(extractPersisted(next));
      return next;
    });
  };

  return {
    ...initial,
    toasts: [],

    setActiveUnit: (unitId) => {
      persistAfter(() => ({ activeUnitId: unitId }));
    },

    recordQuizAttempt: ({ unitOrExamId, mode, durationSec, score, questions, answers }) => {
      const timestamp = Date.now();
      const entry = {
        id: makeId('quiz'),
        unitOrExamId,
        mode,
        score: score.scaledScore,
        correctCount: score.correctCount,
        total: score.total,
        durationSec,
        starsEarned: score.totalStars,
        isFinalTest: mode === 'exam' || score.total > 10,
        dateLabel: formatThaiShortDate(timestamp),
        timestamp,
      };

      saveReviewSnapshot({ unitOrExamId, questions, answers, timestamp });

      persistAfter((prev) => {
        const list = prev.historyByTarget[unitOrExamId] ?? [];
        return {
          totalStars: prev.totalStars + score.totalStars,
          weakWords: score.updatedWeakWords,
          historyByTarget: {
            ...prev.historyByTarget,
            [unitOrExamId]: [...list, entry],
          },
        };
      });
    },

    addCustomWord: (unitId, word) => {
      persistAfter((prev) => {
        const existing = prev.customVocabByUnit[unitId] ?? [];
        return {
          customVocabByUnit: {
            ...prev.customVocabByUnit,
            [unitId]: [...existing, word],
          },
        };
      });
    },

    deleteCustomWord: (unitId, wordId) => {
      persistAfter((prev) => {
        const existing = prev.customVocabByUnit[unitId] ?? [];
        return {
          customVocabByUnit: {
            ...prev.customVocabByUnit,
            [unitId]: existing.filter((w) => w.id !== wordId),
          },
        };
      });
    },

    recordDictation: (roundId, unitId, score, total) => {
      const timestamp = Date.now();
      persistAfter((prev) => ({
        dictationHistory: [
          {
            id: makeId('dict'),
            roundId,
            unitId,
            score,
            total,
            dateLabel: formatThaiShortDate(timestamp),
            timestamp,
          },
          ...prev.dictationHistory,
        ].slice(0, 50),
      }));
    },

    recordSpecialScore: (activity, score, total) => {
      persistAfter((prev) => ({
        specialScores: {
          ...prev.specialScores,
          [String(activity)]: { activity, score, total, timestamp: Date.now() },
        },
      }));
    },

    setExchangeRate: (rate) => {
      persistAfter(() => ({ exchangeRate: rate }));
    },

    redeemStars: (stars, item) => {
      const current = get();
      if (stars <= 0 || stars > current.totalStars) {
        return false;
      }
      const timestamp = Date.now();
      persistAfter((prev) => ({
        totalStars: prev.totalStars - stars,
        redeemLog: [
          {
            id: makeId('redeem'),
            stars,
            baht: stars * prev.exchangeRate,
            rate: prev.exchangeRate,
            item,
            paid: false,
            dateLabel: formatThaiShortDate(timestamp),
            timestamp,
          },
          ...prev.redeemLog,
        ],
      }));
      return true;
    },

    toggleRedeemPaid: (id) => {
      persistAfter((prev) => ({
        redeemLog: prev.redeemLog.map((entry) =>
          entry.id === id ? { ...entry, paid: !entry.paid } : entry,
        ),
      }));
    },

    clearTargetHistory: (targetId) => {
      removeReviewSnapshot(targetId);
      persistAfter((prev) => {
        const nextHistory = { ...prev.historyByTarget };
        delete nextHistory[targetId];
        return { historyByTarget: nextHistory };
      });
    },

    pushToast: (message, tone = 'info') => {
      const id = makeId('toast');
      set((prev) => ({ toasts: [...prev.toasts.slice(-2), { id, message, tone }] }));
      setTimeout(() => {
        set((prev) => ({ toasts: prev.toasts.filter((t) => t.id !== id) }));
      }, 3600);
    },

    dismissToast: (id) => {
      set((prev) => ({ toasts: prev.toasts.filter((t) => t.id !== id) }));
    },
  };
});
