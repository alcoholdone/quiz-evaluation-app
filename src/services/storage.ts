import type { WordEntry } from '@/content/schemas';
import type { Question, UserAnswer } from '@/engine';

export const STORAGE_PREFIX = 'quiz_v2_';

export const STORAGE_KEYS = {
  STATE: `${STORAGE_PREFIX}state`,
  AUTH_HINT: `${STORAGE_PREFIX}auth_hint`,
  AUTH_USER: `${STORAGE_PREFIX}auth_user`,
} as const;

export interface CachedAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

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

export interface CustomDictationWordRef {
  unitId: string;
  wordId: string;
}

export interface CustomDictationSet {
  id: string;
  name: string;
  wordRefs: CustomDictationWordRef[];
  createdAt: number;
  updatedAt: number;
}

export interface ReviewSnapshot {
  unitOrExamId: string;
  questions: Question[];
  answers: UserAnswer[];
  timestamp: number;
}

export interface ProfileProgressData {
  activeUnitId: string;
  totalStars: number;
  exchangeRate: number;
  weakWords: string[];
  historyByTarget: Record<string, QuizHistoryEntry[]>;
  customVocabByUnit: Record<string, WordEntry[]>;
  dictationHistory: DictationHistoryEntry[];
  redeemLog: RedeemLogEntry[];
  specialScores: Record<string, SpecialScoreEntry>;
  customDictationSets: CustomDictationSet[];
}

export interface ChildProfile {
  id: string;
  name: string;
  avatar: string;
  grade: string;
  createdAt: number;
  data: ProfileProgressData;
}

export interface MultiProfilePersistedState {
  schemaVersion: 2;
  activeProfileId: string;
  profiles: Record<string, ChildProfile>;
  legacyMigratedAt?: number;
}

/** @deprecated Kept for Phase 3 test compatibility */
export type PersistedAppState = ProfileProgressData;

export const DEFAULT_PERSISTED_STATE: ProfileProgressData = {
  activeUnitId: 'unit_6',
  totalStars: 0,
  exchangeRate: 1,
  weakWords: [],
  historyByTarget: {},
  customVocabByUnit: {},
  dictationHistory: [],
  redeemLog: [],
  specialScores: {},
  customDictationSets: [],
};

export function createDefaultProfile(overrides?: Partial<ChildProfile>): ChildProfile {
  return {
    id: 'default',
    name: 'น้องนักเรียน',
    avatar: '🎒',
    grade: 'ป.1',
    createdAt: Date.now(),
    data: { ...DEFAULT_PERSISTED_STATE },
    ...overrides,
  };
}

export function createDefaultMultiProfileState(): MultiProfilePersistedState {
  return {
    schemaVersion: 2,
    activeProfileId: 'default',
    profiles: {
      default: createDefaultProfile({ createdAt: 0 }),
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeCustomDictationSets(raw: unknown): CustomDictationSet[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomDictationSet[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim().length > 0 ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 60) : '';
    if (!id || !name) continue;
    const wordRefs: CustomDictationWordRef[] = [];
    if (Array.isArray(item.wordRefs)) {
      for (const ref of item.wordRefs) {
        if (!isRecord(ref)) continue;
        const unitId =
          typeof ref.unitId === 'string' && ref.unitId.trim().length > 0 ? ref.unitId.trim() : '';
        const wordId =
          typeof ref.wordId === 'string' && ref.wordId.trim().length > 0 ? ref.wordId.trim() : '';
        if (unitId && wordId) {
          wordRefs.push({ unitId, wordId });
        }
        if (wordRefs.length >= 100) break;
      }
    }
    if (wordRefs.length === 0) continue;
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt >= 0
        ? item.createdAt
        : 0;
    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt >= 0
        ? item.updatedAt
        : createdAt;
    result.push({ id, name, wordRefs, createdAt, updatedAt });
    if (result.length >= 50) break;
  }
  return result;
}

export function sanitizeProfileData(raw: unknown): ProfileProgressData {
  if (!isRecord(raw)) return { ...DEFAULT_PERSISTED_STATE };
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
    customDictationSets: sanitizeCustomDictationSets(raw.customDictationSets),
  };
}

export function loadPersistedState(): ProfileProgressData {
  if (typeof window === 'undefined') return { ...DEFAULT_PERSISTED_STATE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.STATE);
    if (!raw) return { ...DEFAULT_PERSISTED_STATE };
    const parsed = JSON.parse(raw) as unknown;
    if (isRecord(parsed) && parsed.schemaVersion === 2 && isRecord(parsed.profiles)) {
      const activeId =
        typeof parsed.activeProfileId === 'string' ? parsed.activeProfileId : 'default';
      const active = parsed.profiles[activeId];
      if (isRecord(active) && active.data) {
        return sanitizeProfileData(active.data);
      }
    }
    return sanitizeProfileData(parsed);
  } catch {
    return { ...DEFAULT_PERSISTED_STATE };
  }
}

export function loadMultiProfileState(): MultiProfilePersistedState {
  if (typeof window === 'undefined') return createDefaultMultiProfileState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.STATE);
    if (!raw) return createDefaultMultiProfileState();
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return createDefaultMultiProfileState();

    // Schema v2 multi-profile payload
    if (parsed.schemaVersion === 2 && isRecord(parsed.profiles)) {
      const profiles: Record<string, ChildProfile> = {};
      for (const [id, value] of Object.entries(parsed.profiles)) {
        if (!isRecord(value)) continue;
        profiles[id] = {
          id,
          name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : 'นักเรียน',
          avatar:
            typeof value.avatar === 'string' && value.avatar.trim() ? value.avatar.trim() : '🎒',
          grade: typeof value.grade === 'string' ? value.grade.trim() : 'ป.1',
          createdAt: typeof value.createdAt === 'number' ? value.createdAt : 0,
          data: sanitizeProfileData(value.data),
        };
      }
      if (!profiles.default) {
        profiles.default = createDefaultProfile({ createdAt: 0 });
      }
      const requestedActive =
        typeof parsed.activeProfileId === 'string' ? parsed.activeProfileId : 'default';
      const activeProfileId = profiles[requestedActive] ? requestedActive : 'default';
      return {
        schemaVersion: 2,
        activeProfileId,
        profiles,
        ...(typeof parsed.legacyMigratedAt === 'number'
          ? { legacyMigratedAt: parsed.legacyMigratedAt }
          : {}),
      };
    }

    // Upgrade Phase 3 single-profile state transparently into profiles.default
    return {
      schemaVersion: 2,
      activeProfileId: 'default',
      profiles: {
        default: createDefaultProfile({
          createdAt: 0,
          data: sanitizeProfileData(parsed),
        }),
      },
    };
  } catch {
    return createDefaultMultiProfileState();
  }
}

export function saveMultiProfileState(data: MultiProfilePersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode failures cleanly.
  }
}

function reviewKey(targetId: string, profileId?: string): string {
  if (!profileId || profileId === 'default') {
    return `${STORAGE_PREFIX}review_${targetId}`;
  }
  return `${STORAGE_PREFIX}review_${profileId}_${targetId}`;
}

export function saveReviewSnapshot(snapshot: ReviewSnapshot, profileId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      reviewKey(snapshot.unitOrExamId, profileId),
      JSON.stringify(snapshot),
    );
  } catch {
    // Ignore storage quota failures.
  }
}

export function loadReviewSnapshot(targetId: string, profileId?: string): ReviewSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(reviewKey(targetId, profileId));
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

export function removeReviewSnapshot(targetId: string, profileId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(reviewKey(targetId, profileId));
  } catch {
    // Ignore storage errors.
  }
}

export function removeAllReviewSnapshots(profileId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const isDefault = !profileId || profileId === 'default';
    const basePrefix = `${STORAGE_PREFIX}review_`;
    const profilePrefix = `${basePrefix}${profileId}_`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (isDefault) {
        if (k.startsWith(basePrefix) && !k.startsWith(`${basePrefix}child_`)) {
          keysToRemove.push(k);
        }
      } else if (k.startsWith(profilePrefix)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function exportBackupJson(state: MultiProfilePersistedState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'quiz-evaluation-app-v2',
      state,
    },
    null,
    2,
  );
}

export function formatThaiShortDate(timestamp = Date.now()): string {
  return new Date(timestamp).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
  });
}

export function loadCachedAuthUser(): CachedAuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AUTH_USER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthUser>;
    if (typeof parsed.uid !== 'string' || parsed.uid.length === 0) return null;
    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : null,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : null,
    };
  } catch {
    return null;
  }
}

export function saveCachedAuthUser(user: CachedAuthUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    }
  } catch {
    // Ignore storage errors.
  }
}
