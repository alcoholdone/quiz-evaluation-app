import { create } from 'zustand';
import type { WordEntry } from '@/content/schemas';
import {
  calculateStarsEarned,
  type Question,
  type QuizAttemptScore,
  type UserAnswer,
} from '@/engine';
import { migrateLegacyLocalStorageIfNeeded } from '@/services/migrator';
import {
  type ChildProfile,
  type CustomDictationSet,
  type CustomDictationWordRef,
  createDefaultProfile,
  DEFAULT_PERSISTED_STATE,
  formatThaiShortDate,
  loadCachedAuthUser,
  loadMultiProfileState,
  type MultiProfilePersistedState,
  type ProfileProgressData,
  type QuizHistoryEntry,
  type RedeemLogEntry,
  removeAllReviewSnapshots,
  removeReviewSnapshot,
  saveCachedAuthUser,
  saveMultiProfileState,
  saveReviewSnapshot,
} from '@/services/storage';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'ok' | 'warn';
}

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export type SyncStatus = 'offline' | 'connecting' | 'syncing' | 'synced' | 'error';

export interface RecordQuizAttemptInput {
  unitOrExamId: string;
  mode: 'mixed' | 'qa' | 'exam';
  durationSec: number;
  score: QuizAttemptScore;
  questions: Question[];
  answers: UserAnswer[];
}

export interface AppStore extends ProfileProgressData {
  activeProfileId: string;
  profiles: Record<string, ChildProfile>;
  legacyMigratedAt?: number;
  authUser: AuthUserInfo | null;
  syncStatus: SyncStatus;
  pwaUpdateReady: boolean;
  toasts: ToastMessage[];

  // Progress actions (operating on active profile)
  setActiveUnit: (unitId: string) => void;
  recordQuizAttempt: (input: RecordQuizAttemptInput) => void;
  addCustomWord: (unitId: string, entry: WordEntry) => void;
  deleteCustomWord: (unitId: string, wordId: string) => void;
  recordDictation: (roundId: string, unitId: string, score: number, total: number) => void;
  saveCustomDictationSet: (input: {
    id?: string;
    name: string;
    wordRefs: CustomDictationWordRef[];
  }) => string;
  deleteCustomDictationSet: (setId: string) => void;
  recordSpecialScore: (activity: 1 | 2 | 3 | 4, score: number, total: number) => void;
  setExchangeRate: (rate: number) => void;
  redeemStars: (stars: number, item: string) => boolean;
  toggleRedeemPaid: (id: string) => void;
  clearTargetHistory: (targetId: string) => void;
  clearAllReports: () => void;

  // Multi-profile actions
  switchProfile: (profileId: string) => void;
  createProfile: (input: { name: string; avatar: string; grade: string }) => string;
  renameProfile: (
    profileId: string,
    input: { name: string; avatar: string; grade: string },
  ) => void;
  deleteProfile: (profileId: string) => boolean;

  // Auth & cloud sync actions
  setAuthUser: (user: AuthUserInfo | null) => void;
  setSyncStatus: (status: SyncStatus) => void;
  setPwaUpdateReady: (ready: boolean) => void;
  applyRemoteFamilySnapshot: (snapshot: MultiProfilePersistedState) => void;
  getPersistedSnapshot: () => MultiProfilePersistedState;

  // UI toast actions
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function toPersisted(state: AppStore): MultiProfilePersistedState {
  return {
    schemaVersion: 2,
    activeProfileId: state.activeProfileId,
    profiles: state.profiles,
    ...(state.legacyMigratedAt !== undefined ? { legacyMigratedAt: state.legacyMigratedAt } : {}),
  };
}

function mirrorActiveData(data: ProfileProgressData): ProfileProgressData {
  return {
    activeUnitId: data.activeUnitId,
    totalStars: data.totalStars,
    exchangeRate: data.exchangeRate,
    weakWords: data.weakWords,
    historyByTarget: data.historyByTarget,
    customVocabByUnit: data.customVocabByUnit,
    dictationHistory: data.dictationHistory,
    redeemLog: data.redeemLog,
    specialScores: data.specialScores,
    customDictationSets: data.customDictationSets,
  };
}

function bootInitialState(): MultiProfilePersistedState {
  const loaded = loadMultiProfileState();
  const migration = migrateLegacyLocalStorageIfNeeded(loaded);
  if (migration.migrated) {
    saveMultiProfileState(migration.state);
  }
  return migration.state;
}

function scheduleCloudWrite(
  fn: (syncMod: typeof import('@/services/firebase/sync'), uid: string) => Promise<void>,
  uid: string | undefined,
): void {
  if (!uid) return;
  void import('@/services/firebase/sync')
    .then((mod) => fn(mod, uid))
    .catch(() => {
      // Offline writes are handled inside Firestore persistentLocalCache when initialized.
    });
}

const initialMulti = bootInitialState();
const initialProfileData =
  initialMulti.profiles[initialMulti.activeProfileId]?.data ?? DEFAULT_PERSISTED_STATE;

export const useAppStore = create<AppStore>((set, get) => {
  const updateActiveProfile = (
    updater: (data: ProfileProgressData) => ProfileProgressData,
  ): ChildProfile | null => {
    let updatedProfile: ChildProfile | null = null;
    set((prev) => {
      const currentProfile = prev.profiles[prev.activeProfileId] ?? createDefaultProfile();
      const nextData = updater(currentProfile.data);
      const nextProfile: ChildProfile = { ...currentProfile, data: nextData };
      updatedProfile = nextProfile;
      const nextProfiles = { ...prev.profiles, [nextProfile.id]: nextProfile };
      const nextState: AppStore = {
        ...prev,
        ...mirrorActiveData(nextData),
        profiles: nextProfiles,
      };
      saveMultiProfileState(toPersisted(nextState));
      return nextState;
    });
    return updatedProfile;
  };

  return {
    ...mirrorActiveData(initialProfileData),
    activeProfileId: initialMulti.activeProfileId,
    profiles: initialMulti.profiles,
    ...(initialMulti.legacyMigratedAt !== undefined
      ? { legacyMigratedAt: initialMulti.legacyMigratedAt }
      : {}),
    authUser: loadCachedAuthUser(),
    syncStatus: 'offline',
    pwaUpdateReady: false,
    toasts: [],

    setActiveUnit: (unitId) => {
      const updated = updateActiveProfile((d) => ({ ...d, activeUnitId: unitId }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    recordQuizAttempt: ({ unitOrExamId, mode, durationSec, score, questions, answers }) => {
      const timestamp = Date.now();
      const profileId = get().activeProfileId;
      const entry: QuizHistoryEntry = {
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

      saveReviewSnapshot({ unitOrExamId, questions, answers, timestamp }, profileId);

      const updated = updateActiveProfile((d) => {
        const list = d.historyByTarget[unitOrExamId] ?? [];
        return {
          ...d,
          totalStars: d.totalStars + score.totalStars,
          weakWords: score.updatedWeakWords,
          historyByTarget: {
            ...d.historyByTarget,
            [unitOrExamId]: [...list, entry],
          },
        };
      });

      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite(async (m, u) => {
          await m.pushProfileDoc(u, updated);
          await m.pushAttemptDoc(u, updated.id, { kind: 'quiz', ...entry });
        }, uid);
      }
    },

    addCustomWord: (unitId, word) => {
      const updated = updateActiveProfile((d) => {
        const existing = d.customVocabByUnit[unitId] ?? [];
        return {
          ...d,
          customVocabByUnit: {
            ...d.customVocabByUnit,
            [unitId]: [...existing, word],
          },
        };
      });
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    deleteCustomWord: (unitId, wordId) => {
      const updated = updateActiveProfile((d) => {
        const existing = d.customVocabByUnit[unitId] ?? [];
        return {
          ...d,
          customVocabByUnit: {
            ...d.customVocabByUnit,
            [unitId]: existing.filter((w) => w.id !== wordId),
          },
        };
      });
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    recordDictation: (roundId, unitId, score, total) => {
      const timestamp = Date.now();
      const starsEarned = calculateStarsEarned(score, total);
      const entry = {
        id: makeId('dict'),
        roundId,
        unitId,
        score,
        total,
        dateLabel: formatThaiShortDate(timestamp),
        timestamp,
      };
      const updated = updateActiveProfile((d) => ({
        ...d,
        totalStars: d.totalStars + starsEarned,
        dictationHistory: [entry, ...d.dictationHistory].slice(0, 50),
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite(async (m, u) => {
          await m.pushProfileDoc(u, updated);
          await m.pushAttemptDoc(u, updated.id, {
            kind: 'dictation',
            id: entry.id,
            unitOrExamId: unitId,
            roundId,
            score,
            total,
            dateLabel: entry.dateLabel,
            timestamp,
          });
        }, uid);
      }
    },

    recordSpecialScore: (activity, score, total) => {
      const updated = updateActiveProfile((d) => ({
        ...d,
        specialScores: {
          ...d.specialScores,
          [String(activity)]: { activity, score, total, timestamp: Date.now() },
        },
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    saveCustomDictationSet: ({ id, name, wordRefs }) => {
      const trimmedName = name.trim().slice(0, 60);
      const dedupedRefs: CustomDictationWordRef[] = [];
      const seenKeys = new Set<string>();
      for (const ref of wordRefs) {
        const key = `${ref.unitId}::${ref.wordId}`;
        if (!ref.unitId || !ref.wordId || seenKeys.has(key)) continue;
        seenKeys.add(key);
        dedupedRefs.push({ unitId: ref.unitId, wordId: ref.wordId });
        if (dedupedRefs.length >= 100) break;
      }
      if (!trimmedName || dedupedRefs.length === 0) return '';

      const now = Date.now();
      const targetId = id && id.trim().length > 0 ? id.trim() : makeId('dset');
      const updated = updateActiveProfile((d) => {
        const existingIdx = d.customDictationSets.findIndex((s) => s.id === targetId);
        let nextSets: CustomDictationSet[];
        if (existingIdx >= 0) {
          const prev = d.customDictationSets[existingIdx];
          const nextEntry: CustomDictationSet = {
            id: targetId,
            name: trimmedName,
            wordRefs: dedupedRefs,
            createdAt: prev?.createdAt ?? now,
            updatedAt: now,
          };
          nextSets = d.customDictationSets.map((s) => (s.id === targetId ? nextEntry : s));
        } else {
          const nextEntry: CustomDictationSet = {
            id: targetId,
            name: trimmedName,
            wordRefs: dedupedRefs,
            createdAt: now,
            updatedAt: now,
          };
          nextSets = [nextEntry, ...d.customDictationSets].slice(0, 50);
        }
        return { ...d, customDictationSets: nextSets };
      });
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
      return targetId;
    },

    deleteCustomDictationSet: (setId) => {
      const updated = updateActiveProfile((d) => ({
        ...d,
        customDictationSets: d.customDictationSets.filter((s) => s.id !== setId),
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    setExchangeRate: (rate) => {
      const updated = updateActiveProfile((d) => ({ ...d, exchangeRate: rate }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, updated), uid);
      }
    },

    redeemStars: (stars, item) => {
      const current = get();
      if (stars <= 0 || stars > current.totalStars) {
        return false;
      }
      const timestamp = Date.now();
      const logEntry: RedeemLogEntry = {
        id: makeId('redeem'),
        stars,
        baht: stars * current.exchangeRate,
        rate: current.exchangeRate,
        item,
        paid: false,
        dateLabel: formatThaiShortDate(timestamp),
        timestamp,
      };
      const updated = updateActiveProfile((d) => ({
        ...d,
        totalStars: d.totalStars - stars,
        redeemLog: [logEntry, ...d.redeemLog],
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite(async (m, u) => {
          await m.pushProfileDoc(u, updated);
          await m.pushRedeemDoc(u, updated.id, logEntry);
        }, uid);
      }
      return true;
    },

    toggleRedeemPaid: (id) => {
      let nextPaid = false;
      const updated = updateActiveProfile((d) => ({
        ...d,
        redeemLog: d.redeemLog.map((entry) => {
          if (entry.id !== id) return entry;
          nextPaid = !entry.paid;
          return { ...entry, paid: nextPaid };
        }),
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.updateRedeemPaidDoc(u, updated.id, id, nextPaid), uid);
      }
    },

    clearTargetHistory: (targetId) => {
      const profileId = get().activeProfileId;
      removeReviewSnapshot(targetId, profileId);
      const updated = updateActiveProfile((d) => {
        const nextHistory = { ...d.historyByTarget };
        delete nextHistory[targetId];
        return { ...d, historyByTarget: nextHistory };
      });
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite((m, u) => m.clearTargetAttemptsInCloud(u, updated.id, targetId), uid);
      }
    },

    clearAllReports: () => {
      const profileId = get().activeProfileId;
      removeAllReviewSnapshots(profileId);
      const updated = updateActiveProfile((d) => ({
        ...d,
        historyByTarget: {},
        dictationHistory: [],
        specialScores: {},
        weakWords: [],
      }));
      const uid = get().authUser?.uid;
      if (updated && uid) {
        scheduleCloudWrite(async (m, u) => {
          await m.clearProfileAttemptsInCloud(u, updated.id);
          await m.pushProfileDoc(u, updated);
        }, uid);
      }
    },

    switchProfile: (profileId) => {
      set((prev) => {
        const target = prev.profiles[profileId];
        if (!target) return prev;
        const nextState: AppStore = {
          ...prev,
          activeProfileId: profileId,
          ...mirrorActiveData(target.data),
        };
        saveMultiProfileState(toPersisted(nextState));
        return nextState;
      });
    },

    createProfile: ({ name, avatar, grade }) => {
      const id = makeId('child');
      const profile: ChildProfile = {
        id,
        name: name.trim() || 'น้องนักเรียน',
        avatar: avatar.trim() || '🎒',
        grade: grade.trim() || 'ป.1',
        createdAt: Date.now(),
        data: { ...DEFAULT_PERSISTED_STATE },
      };
      set((prev) => {
        const nextProfiles = { ...prev.profiles, [id]: profile };
        const nextState: AppStore = {
          ...prev,
          activeProfileId: id,
          profiles: nextProfiles,
          ...mirrorActiveData(profile.data),
        };
        saveMultiProfileState(toPersisted(nextState));
        return nextState;
      });
      const uid = get().authUser?.uid;
      if (uid) {
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, profile), uid);
      }
      return id;
    },

    renameProfile: (profileId, { name, avatar, grade }) => {
      let updated: ChildProfile | null = null;
      set((prev) => {
        const existing = prev.profiles[profileId];
        if (!existing) return prev;
        const next: ChildProfile = {
          ...existing,
          name: name.trim() || existing.name,
          avatar: avatar.trim() || existing.avatar,
          grade: grade.trim() || existing.grade,
        };
        updated = next;
        const nextState: AppStore = {
          ...prev,
          profiles: { ...prev.profiles, [profileId]: next },
        };
        saveMultiProfileState(toPersisted(nextState));
        return nextState;
      });
      const uid = get().authUser?.uid;
      if (updated && uid) {
        const p = updated;
        scheduleCloudWrite((m, u) => m.pushProfileDoc(u, p), uid);
      }
    },

    deleteProfile: (profileId) => {
      const prev = get();
      if (
        profileId === 'default' ||
        Object.keys(prev.profiles).length <= 1 ||
        !prev.profiles[profileId]
      ) {
        return false;
      }
      set((state) => {
        const nextProfiles = { ...state.profiles };
        delete nextProfiles[profileId];
        const nextActiveId =
          state.activeProfileId === profileId ? 'default' : state.activeProfileId;
        const activeData = nextProfiles[nextActiveId]?.data ?? DEFAULT_PERSISTED_STATE;
        const nextState: AppStore = {
          ...state,
          activeProfileId: nextActiveId,
          profiles: nextProfiles,
          ...mirrorActiveData(activeData),
        };
        saveMultiProfileState(toPersisted(nextState));
        return nextState;
      });
      const uid = get().authUser?.uid;
      if (uid) {
        scheduleCloudWrite((m, u) => m.deleteProfileDoc(u, profileId), uid);
      }
      return true;
    },

    setAuthUser: (user) => {
      saveCachedAuthUser(user);
      set({ authUser: user });
    },
    setSyncStatus: (status) => set({ syncStatus: status }),
    setPwaUpdateReady: (ready) => set({ pwaUpdateReady: ready }),

    applyRemoteFamilySnapshot: (snapshot) => {
      const activeData =
        snapshot.profiles[snapshot.activeProfileId]?.data ?? DEFAULT_PERSISTED_STATE;
      set((prev) => {
        const nextState: AppStore = {
          ...prev,
          ...mirrorActiveData(activeData),
          activeProfileId: snapshot.activeProfileId,
          profiles: snapshot.profiles,
          ...(snapshot.legacyMigratedAt !== undefined
            ? { legacyMigratedAt: snapshot.legacyMigratedAt }
            : {}),
        };
        saveMultiProfileState(toPersisted(nextState));
        return nextState;
      });
    },

    getPersistedSnapshot: () => toPersisted(get()),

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
