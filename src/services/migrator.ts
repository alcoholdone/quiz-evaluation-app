import type { WordEntry, WordLabel } from '@/content/schemas';
import {
  type DictationHistoryEntry,
  formatThaiShortDate,
  type MultiProfilePersistedState,
  type ProfileProgressData,
  type QuizHistoryEntry,
  type RedeemLogEntry,
  type SpecialScoreEntry,
} from '@/services/storage';

export const LEGACY_PREFIX = 'aura_kids_';
export const LEGACY_BACKUP_KEY = 'quiz_v2_legacy_backup_v1';
export const LEGACY_MIGRATED_KEY = 'quiz_v2_migrated_legacy_v1';

const LEGACY_META_KEYS = new Set(['aura_kids_client_id', 'aura_kids_last_sync_ms']);

export interface LegacyMigrationPayload {
  totalStars: number;
  exchangeRate: number;
  weakWords: string[];
  historyByTarget: Record<string, QuizHistoryEntry[]>;
  customVocabByUnit: Record<string, WordEntry[]>;
  dictationHistory: DictationHistoryEntry[];
  redeemLog: RedeemLogEntry[];
  specialScores: Record<string, SpecialScoreEntry>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeParseJson(raw: string | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function sanitizeLegacyMedia(rawImage: unknown): WordEntry['media'] {
  if (typeof rawImage !== 'string') {
    return { kind: 'emoji', value: '📘' };
  }
  const trimmed = rawImage.trim();
  // Never persist raw inline HTML/SVG from legacy custom vocab (XSS hardening)
  if (!trimmed || trimmed.includes('<') || trimmed.includes('>') || trimmed.length > 16) {
    return { kind: 'emoji', value: '📘' };
  }
  return { kind: 'emoji', value: trimmed };
}

function sanitizeLabel(rawLabel: unknown): WordLabel {
  if (
    rawLabel === 'n' ||
    rawLabel === 'v' ||
    rawLabel === 'v.i' ||
    rawLabel === 'v.t' ||
    rawLabel === 'adj' ||
    rawLabel === 'phrase' ||
    rawLabel === 'prep'
  ) {
    return rawLabel;
  }
  return 'n';
}

export function parseLegacyKeyValueMap(
  kv: Readonly<Record<string, string>>,
): LegacyMigrationPayload {
  const payload: LegacyMigrationPayload = {
    totalStars: 0,
    exchangeRate: 1,
    weakWords: [],
    historyByTarget: {},
    customVocabByUnit: {},
    dictationHistory: [],
    redeemLog: [],
    specialScores: {},
  };

  // Total stars
  const rawStars = Number.parseInt(kv.aura_kids_total_stars_v1 ?? '', 10);
  if (Number.isFinite(rawStars) && rawStars > 0) {
    payload.totalStars = rawStars;
  }

  // Exchange rate
  const rawRate = Number.parseFloat(kv.aura_kids_exchange_rate_v1 ?? '');
  if (Number.isFinite(rawRate) && rawRate > 0) {
    payload.exchangeRate = rawRate;
  }

  // Weak words
  const parsedWeak = safeParseJson(kv.aura_kids_trouble_words_v1);
  if (Array.isArray(parsedWeak)) {
    payload.weakWords = [
      ...new Set(
        parsedWeak.filter((w): w is string => typeof w === 'string' && w.trim().length > 0),
      ),
    ];
  }

  // Dictation history
  const parsedDict = safeParseJson(kv.aura_kids_dictation_history_v1);
  if (Array.isArray(parsedDict)) {
    payload.dictationHistory = parsedDict.filter(isRecord).map((item, idx) => {
      const ts = typeof item.timestamp === 'number' ? item.timestamp : Date.now() - idx;
      const score = typeof item.score === 'number' && item.score >= 0 ? Math.round(item.score) : 0;
      const total = typeof item.total === 'number' && item.total > 0 ? Math.round(item.total) : 5;
      return {
        id: `legacy_dict_${ts}_${idx}`,
        roundId: typeof item.round === 'string' ? item.round : 'r1',
        unitId: typeof item.unitId === 'string' ? item.unitId : 'unit_1',
        score,
        total,
        dateLabel: typeof item.date === 'string' ? item.date : formatThaiShortDate(ts),
        timestamp: ts,
      };
    });
  }

  // Redeem log
  const parsedRedeem = safeParseJson(kv.aura_kids_redeem_log_v1);
  if (Array.isArray(parsedRedeem)) {
    payload.redeemLog = parsedRedeem.filter(isRecord).map((item, idx) => {
      const ts = typeof item.timestamp === 'number' ? item.timestamp : Date.now() - idx;
      const stars = typeof item.stars === 'number' && item.stars > 0 ? Math.round(item.stars) : 1;
      const rate =
        typeof item.rate === 'number' && item.rate > 0 ? item.rate : payload.exchangeRate;
      const baht =
        typeof item.baht === 'number' && item.baht >= 0
          ? item.baht
          : typeof item.amount === 'number' && item.amount >= 0
            ? item.amount
            : stars * rate;
      return {
        id: `legacy_redeem_${ts}_${idx}`,
        stars,
        baht,
        rate,
        item: typeof item.item === 'string' && item.item.trim() ? item.item.trim() : 'แลกเงินรางวัล',
        paid: Boolean(item.paid),
        dateLabel: typeof item.date === 'string' ? item.date : formatThaiShortDate(ts),
        timestamp: ts,
      };
    });
  }

  // Special practice scores
  const parsedSpecial = safeParseJson(kv.aura_kids_special_practice_v1);
  if (isRecord(parsedSpecial)) {
    for (const [k, val] of Object.entries(parsedSpecial)) {
      const actNum = Number.parseInt(k, 10);
      if (actNum >= 1 && actNum <= 4 && isRecord(val)) {
        const score = typeof val.score === 'number' && val.score >= 0 ? Math.round(val.score) : 0;
        const total = typeof val.total === 'number' && val.total > 0 ? Math.round(val.total) : 1;
        const ts = typeof val.timestamp === 'number' ? val.timestamp : Date.now();
        payload.specialScores[String(actNum)] = {
          activity: actNum as 1 | 2 | 3 | 4,
          score,
          total,
          timestamp: ts,
        };
      }
    }
  }

  // Per-unit history and custom vocab
  const historyPrefix = 'aura_kids_vocab_history_v1_';
  const customPrefix = 'aura_kids_custom_vocab_v1_';

  for (const [key, raw] of Object.entries(kv)) {
    if (key.startsWith(historyPrefix)) {
      const targetId = key.slice(historyPrefix.length);
      if (!targetId) continue;
      const parsed = safeParseJson(raw);
      if (!Array.isArray(parsed)) continue;
      payload.historyByTarget[targetId] = parsed.filter(isRecord).map((item, idx) => {
        const ts = typeof item.timestamp === 'number' ? item.timestamp : Date.now() - idx;
        const total =
          typeof item.questionsCount === 'number' && item.questionsCount > 0
            ? Math.round(item.questionsCount)
            : 10;
        const score =
          typeof item.score === 'number' && item.score >= 0 ? Math.round(item.score) : 0;
        const correctCount = Math.round((score / 500) * total);
        return {
          id: `legacy_quiz_${targetId}_${ts}_${idx}`,
          unitOrExamId: targetId,
          mode: targetId.includes('exam') || targetId.includes('prep') ? 'exam' : 'mixed',
          score,
          correctCount: Math.max(0, Math.min(total, correctCount)),
          total,
          durationSec: typeof item.duration === 'number' && item.duration >= 0 ? item.duration : 0,
          starsEarned: 0,
          isFinalTest: Boolean(item.isFinalTest),
          dateLabel: typeof item.date === 'string' ? item.date : formatThaiShortDate(ts),
          timestamp: ts,
        };
      });
    } else if (key.startsWith(customPrefix)) {
      const unitId = key.slice(customPrefix.length);
      if (!unitId) continue;
      const parsed = safeParseJson(raw);
      if (!Array.isArray(parsed)) continue;
      payload.customVocabByUnit[unitId] = parsed
        .filter(
          (item): item is Record<string, unknown> =>
            isRecord(item) && typeof item.word === 'string',
        )
        .map((item, idx) => {
          const word = String(item.word).trim();
          const slug =
            word
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || `item-${idx}`;
          const meaning =
            typeof item.meaning === 'string' && item.meaning.trim() ? item.meaning.trim() : word;
          const explanation =
            typeof item.explanation === 'string' && item.explanation.trim()
              ? item.explanation.trim()
              : undefined;
          return {
            id: `legacy-custom-${slug}-${idx}`,
            word,
            meaning,
            label: sanitizeLabel(item.label),
            media: sanitizeLegacyMedia(item.image),
            ...(explanation ? { explanation } : {}),
          };
        });
    }
  }

  return payload;
}

export function mergeLegacyIntoProfile(
  existing: ProfileProgressData,
  legacy: LegacyMigrationPayload,
): ProfileProgressData {
  // History deduplicated by timestamp
  const historyByTarget: Record<string, QuizHistoryEntry[]> = { ...existing.historyByTarget };
  for (const [targetId, incoming] of Object.entries(legacy.historyByTarget)) {
    const current = historyByTarget[targetId] ?? [];
    const seen = new Set(current.map((e) => e.timestamp));
    const merged = [...current];
    for (const item of incoming) {
      if (!seen.has(item.timestamp)) {
        seen.add(item.timestamp);
        merged.push(item);
      }
    }
    historyByTarget[targetId] = merged.sort((a, b) => a.timestamp - b.timestamp);
  }

  // Dictation history deduplicated by timestamp
  const seenDictTs = new Set(existing.dictationHistory.map((d) => d.timestamp));
  const dictationHistory = [...existing.dictationHistory];
  for (const item of legacy.dictationHistory) {
    if (!seenDictTs.has(item.timestamp)) {
      seenDictTs.add(item.timestamp);
      dictationHistory.push(item);
    }
  }
  dictationHistory.sort((a, b) => b.timestamp - a.timestamp);

  // Redeem log deduplicated by timestamp
  const seenRedeemTs = new Set(existing.redeemLog.map((r) => r.timestamp));
  const redeemLog = [...existing.redeemLog];
  for (const item of legacy.redeemLog) {
    if (!seenRedeemTs.has(item.timestamp)) {
      seenRedeemTs.add(item.timestamp);
      redeemLog.push(item);
    }
  }
  redeemLog.sort((a, b) => b.timestamp - a.timestamp);

  // Custom vocab deduplicated by lowercase word per unit
  const customVocabByUnit: Record<string, WordEntry[]> = { ...existing.customVocabByUnit };
  for (const [unitId, incoming] of Object.entries(legacy.customVocabByUnit)) {
    const current = customVocabByUnit[unitId] ?? [];
    const seenWords = new Set(current.map((w) => w.word.toLowerCase()));
    const merged = [...current];
    for (const item of incoming) {
      if (!seenWords.has(item.word.toLowerCase())) {
        seenWords.add(item.word.toLowerCase());
        merged.push(item);
      }
    }
    customVocabByUnit[unitId] = merged;
  }

  // Special scores: keep latest timestamp per activity
  const specialScores: Record<string, SpecialScoreEntry> = { ...existing.specialScores };
  for (const [k, incoming] of Object.entries(legacy.specialScores)) {
    const curr = specialScores[k];
    if (!curr || incoming.timestamp > curr.timestamp) {
      specialScores[k] = incoming;
    }
  }

  // Weak words union
  const weakWords = [...new Set([...existing.weakWords, ...legacy.weakWords])];

  return {
    ...existing,
    totalStars: Math.max(existing.totalStars, legacy.totalStars),
    exchangeRate: existing.exchangeRate !== 1 ? existing.exchangeRate : legacy.exchangeRate,
    weakWords,
    historyByTarget,
    customVocabByUnit,
    dictationHistory,
    redeemLog,
    specialScores,
  };
}

export interface MigrationResult {
  state: MultiProfilePersistedState;
  migrated: boolean;
  summary?: {
    stars: number;
    historyCount: number;
    dictationCount: number;
  };
}

export function migrateLegacyLocalStorageIfNeeded(
  currentState: MultiProfilePersistedState,
): MigrationResult {
  if (typeof window === 'undefined') {
    return { state: currentState, migrated: false };
  }

  try {
    if (window.localStorage.getItem(LEGACY_MIGRATED_KEY) === '1') {
      return { state: currentState, migrated: false };
    }

    const legacyKv: Record<string, string> = {};
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(LEGACY_PREFIX) && !LEGACY_META_KEYS.has(k)) {
        const val = window.localStorage.getItem(k);
        if (val !== null) {
          legacyKv[k] = val;
        }
      }
    }

    if (Object.keys(legacyKv).length === 0) {
      return { state: currentState, migrated: false };
    }

    // Write verbatim backup BEFORE migrating — never remove original aura_kids_* keys.
    window.localStorage.setItem(
      LEGACY_BACKUP_KEY,
      JSON.stringify({ backedUpAt: Date.now(), data: legacyKv }),
    );

    const payload = parseLegacyKeyValueMap(legacyKv);
    const defaultProfile = currentState.profiles.default;
    if (!defaultProfile) {
      return { state: currentState, migrated: false };
    }

    const mergedData = mergeLegacyIntoProfile(defaultProfile.data, payload);
    const updated: MultiProfilePersistedState = {
      ...currentState,
      legacyMigratedAt: Date.now(),
      profiles: {
        ...currentState.profiles,
        default: {
          ...defaultProfile,
          data: mergedData,
        },
      },
    };

    window.localStorage.setItem(LEGACY_MIGRATED_KEY, '1');

    const historyCount = Object.values(payload.historyByTarget).reduce(
      (sum, arr) => sum + arr.length,
      0,
    );

    return {
      state: updated,
      migrated: true,
      summary: {
        stars: payload.totalStars,
        historyCount,
        dictationCount: payload.dictationHistory.length,
      },
    };
  } catch {
    return { state: currentState, migrated: false };
  }
}
