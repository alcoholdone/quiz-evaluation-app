import type { User } from 'firebase/auth';
import { mergeLegacyIntoProfile, parseLegacyKeyValueMap } from '@/services/migrator';
import {
  type ChildProfile,
  type CustomDictationSet,
  createDefaultProfile,
  DEFAULT_PERSISTED_STATE,
  type DictationHistoryEntry,
  type MultiProfilePersistedState,
  type QuizHistoryEntry,
  type RedeemLogEntry,
  STORAGE_KEYS,
  sanitizeCustomDictationSets,
} from '@/services/storage';
import { getFirebaseClient } from './client';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface QuizAttemptPayload extends QuizHistoryEntry {
  kind: 'quiz';
}

export interface DictationAttemptPayload {
  kind: 'dictation';
  id: string;
  unitOrExamId: string;
  roundId: string;
  score: number;
  total: number;
  dateLabel: string;
  timestamp: number;
}

export type CloudAttemptPayload = QuizAttemptPayload | DictationAttemptPayload;

function toCloudUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

function setAuthHint(signedIn: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (signedIn) window.localStorage.setItem(STORAGE_KEYS.AUTH_HINT, '1');
    else window.localStorage.removeItem(STORAGE_KEYS.AUTH_HINT);
  } catch {
    // Ignore storage errors.
  }
}

export async function signInWithGoogle(): Promise<CloudUser> {
  const { auth, authMod } = await getFirebaseClient();
  const provider = new authMod.GoogleAuthProvider();
  const cred = await authMod.signInWithPopup(auth, provider);
  setAuthHint(true);
  return {
    uid: cred.user.uid,
    email: cred.user.email,
    displayName: cred.user.displayName,
  };
}

export async function signOutFromCloud(): Promise<void> {
  const { auth, authMod } = await getFirebaseClient();
  await authMod.signOut(auth);
  setAuthHint(false);
}

export async function subscribeToAuthState(
  callback: (user: CloudUser | null) => void,
): Promise<() => void> {
  const { auth, authMod } = await getFirebaseClient();
  return authMod.onAuthStateChanged(auth, (user) => {
    setAuthHint(Boolean(user));
    callback(toCloudUser(user));
  });
}

function buildProfilePayload(profile: ChildProfile) {
  const now = Date.now();
  return {
    name: profile.name.slice(0, 40),
    avatar: profile.avatar.slice(0, 16),
    grade: profile.grade.slice(0, 20),
    stars: Math.max(0, Math.min(1_000_000, Math.round(profile.data.totalStars))),
    exchangeRate: Math.max(0.01, Math.min(100, profile.data.exchangeRate)),
    weakWords: profile.data.weakWords.slice(0, 500),
    customVocabByUnit: profile.data.customVocabByUnit,
    specialScores: profile.data.specialScores,
    customDictationSets: profile.data.customDictationSets.slice(0, 50),
    activeUnitId: profile.data.activeUnitId.slice(0, 40),
    createdAt: profile.createdAt || now,
    updatedAt: now,
  };
}

export async function pushProfileDoc(uid: string, profile: ChildProfile): Promise<void> {
  const { db, firestoreMod } = await getFirebaseClient();
  const ref = firestoreMod.doc(db, 'families', uid, 'profiles', profile.id);
  await firestoreMod.setDoc(ref, buildProfilePayload(profile));
}

export async function deleteProfileDoc(uid: string, profileId: string): Promise<void> {
  if (profileId === 'default') return;
  const { db, firestoreMod } = await getFirebaseClient();
  const ref = firestoreMod.doc(db, 'families', uid, 'profiles', profileId);
  await firestoreMod.deleteDoc(ref);
}

export async function pushAttemptDoc(
  uid: string,
  profileId: string,
  attempt: CloudAttemptPayload,
): Promise<void> {
  const { db, firestoreMod } = await getFirebaseClient();
  const ref = firestoreMod.doc(db, 'families', uid, 'profiles', profileId, 'attempts', attempt.id);
  if (attempt.kind === 'quiz') {
    await firestoreMod.setDoc(ref, {
      kind: 'quiz',
      unitOrExamId: attempt.unitOrExamId,
      mode: attempt.mode,
      score: Math.max(0, Math.round(attempt.score)),
      correctCount: Math.max(0, Math.round(attempt.correctCount)),
      total: Math.max(1, Math.round(attempt.total)),
      durationSec: Math.max(0, Math.round(attempt.durationSec)),
      starsEarned: Math.max(0, Math.round(attempt.starsEarned)),
      isFinalTest: attempt.isFinalTest,
      dateLabel: attempt.dateLabel,
      timestamp: attempt.timestamp,
    });
  } else {
    await firestoreMod.setDoc(ref, {
      kind: 'dictation',
      unitOrExamId: attempt.unitOrExamId,
      roundId: attempt.roundId,
      score: Math.max(0, Math.round(attempt.score)),
      total: Math.max(1, Math.round(attempt.total)),
      dateLabel: attempt.dateLabel,
      timestamp: attempt.timestamp,
    });
  }
}

export async function pushRedeemDoc(
  uid: string,
  profileId: string,
  entry: RedeemLogEntry,
): Promise<void> {
  const { db, firestoreMod } = await getFirebaseClient();
  const ref = firestoreMod.doc(db, 'families', uid, 'profiles', profileId, 'redeemLog', entry.id);
  await firestoreMod.setDoc(ref, {
    stars: Math.max(1, Math.round(entry.stars)),
    baht: Math.max(0, entry.baht),
    rate: Math.max(0.01, entry.rate),
    item: entry.item.slice(0, 100),
    paid: entry.paid,
    dateLabel: entry.dateLabel,
    timestamp: entry.timestamp,
  });
}

export async function updateRedeemPaidDoc(
  uid: string,
  profileId: string,
  redeemId: string,
  paid: boolean,
): Promise<void> {
  const { db, firestoreMod } = await getFirebaseClient();
  const ref = firestoreMod.doc(db, 'families', uid, 'profiles', profileId, 'redeemLog', redeemId);
  await firestoreMod.updateDoc(ref, { paid });
}

export async function pullAndSyncFamily(
  uid: string,
  localState: MultiProfilePersistedState,
): Promise<MultiProfilePersistedState> {
  const { db, firestoreMod } = await getFirebaseClient();
  const familyRef = firestoreMod.doc(db, 'families', uid);
  const familySnap = await firestoreMod.getDoc(familyRef);
  const now = Date.now();

  if (!familySnap.exists()) {
    // First-time v2 cloud bootstrap: check legacy users/{uid} blob read-only
    let mergedProfiles: Record<string, ChildProfile> = { ...localState.profiles };
    try {
      const legacyRef = firestoreMod.doc(db, 'users', uid);
      const legacySnap = await firestoreMod.getDoc(legacyRef);
      if (legacySnap.exists()) {
        const legacyData = legacySnap.data() as { blob?: Record<string, string> };
        if (legacyData.blob && typeof legacyData.blob === 'object') {
          const parsed = parseLegacyKeyValueMap(legacyData.blob);
          const def = mergedProfiles.default ?? createDefaultProfile({ createdAt: now });
          mergedProfiles = {
            ...mergedProfiles,
            default: {
              ...def,
              data: mergeLegacyIntoProfile(def.data, parsed),
            },
          };
        }
      }
    } catch {
      // Legacy doc may not exist or be empty — proceed with local data.
    }

    await firestoreMod.setDoc(familyRef, {
      ownerUid: uid,
      memberUids: [uid],
      activeProfileId: localState.activeProfileId,
      createdAt: now,
      updatedAt: now,
    });

    for (const profile of Object.values(mergedProfiles)) {
      await pushProfileDoc(uid, profile);
      for (const entries of Object.values(profile.data.historyByTarget)) {
        for (const entry of entries) {
          await pushAttemptDoc(uid, profile.id, { kind: 'quiz', ...entry });
        }
      }
      for (const d of profile.data.dictationHistory) {
        await pushAttemptDoc(uid, profile.id, {
          kind: 'dictation',
          id: d.id,
          unitOrExamId: d.unitId,
          roundId: d.roundId,
          score: d.score,
          total: d.total,
          dateLabel: d.dateLabel,
          timestamp: d.timestamp,
        });
      }
      for (const r of profile.data.redeemLog) {
        await pushRedeemDoc(uid, profile.id, r);
      }
    }

    return {
      ...localState,
      profiles: mergedProfiles,
    };
  }

  // Existing v2 family doc → merge remote profiles, attempts & redeem logs with local state
  const profilesCol = firestoreMod.collection(db, 'families', uid, 'profiles');
  const profilesSnap = await firestoreMod.getDocs(profilesCol);
  const nextProfiles: Record<string, ChildProfile> = { ...localState.profiles };

  for (const pDoc of profilesSnap.docs) {
    const raw = pDoc.data() as Record<string, unknown>;
    const localProfile = nextProfiles[pDoc.id];
    const baseData = localProfile?.data ?? { ...DEFAULT_PERSISTED_STATE };

    const attemptsSnap = await firestoreMod.getDocs(
      firestoreMod.collection(db, 'families', uid, 'profiles', pDoc.id, 'attempts'),
    );
    const historyByTarget: Record<string, QuizHistoryEntry[]> = { ...baseData.historyByTarget };
    const dictationHistory: DictationHistoryEntry[] = [...baseData.dictationHistory];
    const seenDictIds = new Set(dictationHistory.map((d) => d.id));

    for (const aDoc of attemptsSnap.docs) {
      const a = aDoc.data() as Partial<CloudAttemptPayload>;
      if (a.kind === 'quiz' && typeof a.unitOrExamId === 'string') {
        const list = historyByTarget[a.unitOrExamId] ?? [];
        if (!list.some((item) => item.id === aDoc.id)) {
          historyByTarget[a.unitOrExamId] = [
            ...list,
            {
              id: aDoc.id,
              unitOrExamId: a.unitOrExamId,
              mode: a.mode ?? 'mixed',
              score: Number(a.score ?? 0),
              correctCount: Number(a.correctCount ?? 0),
              total: Number(a.total ?? 1),
              durationSec: Number(a.durationSec ?? 0),
              starsEarned: Number(a.starsEarned ?? 0),
              isFinalTest: Boolean(a.isFinalTest),
              dateLabel: String(a.dateLabel ?? ''),
              timestamp: Number(a.timestamp ?? 0),
            },
          ].sort((x, y) => x.timestamp - y.timestamp);
        }
      } else if (a.kind === 'dictation' && !seenDictIds.has(aDoc.id)) {
        seenDictIds.add(aDoc.id);
        dictationHistory.push({
          id: aDoc.id,
          roundId: String(a.roundId ?? 'r1'),
          unitId: String(a.unitOrExamId ?? 'unit_1'),
          score: Number(a.score ?? 0),
          total: Number(a.total ?? 1),
          dateLabel: String(a.dateLabel ?? ''),
          timestamp: Number(a.timestamp ?? 0),
        });
      }
    }
    dictationHistory.sort((x, y) => y.timestamp - x.timestamp);

    const redeemSnap = await firestoreMod.getDocs(
      firestoreMod.collection(db, 'families', uid, 'profiles', pDoc.id, 'redeemLog'),
    );
    const redeemLog: RedeemLogEntry[] = [...baseData.redeemLog];
    const seenRedeemIds = new Set(redeemLog.map((r) => r.id));
    for (const rDoc of redeemSnap.docs) {
      if (seenRedeemIds.has(rDoc.id)) continue;
      const r = rDoc.data() as Partial<RedeemLogEntry>;
      seenRedeemIds.add(rDoc.id);
      redeemLog.push({
        id: rDoc.id,
        stars: Number(r.stars ?? 1),
        baht: Number(r.baht ?? 0),
        rate: Number(r.rate ?? 1),
        item: String(r.item ?? 'แลกเงินรางวัล'),
        paid: Boolean(r.paid),
        dateLabel: String(r.dateLabel ?? ''),
        timestamp: Number(r.timestamp ?? 0),
      });
    }
    redeemLog.sort((x, y) => y.timestamp - x.timestamp);

    const remoteStars = typeof raw.stars === 'number' ? raw.stars : 0;
    const remoteWeak = Array.isArray(raw.weakWords)
      ? raw.weakWords.filter((w): w is string => typeof w === 'string')
      : [];
    const remoteSets = sanitizeCustomDictationSets(raw.customDictationSets);
    const mergedSetsMap = new Map<string, CustomDictationSet>();
    for (const s of baseData.customDictationSets) {
      mergedSetsMap.set(s.id, s);
    }
    for (const s of remoteSets) {
      const existing = mergedSetsMap.get(s.id);
      if (!existing || s.updatedAt > existing.updatedAt) {
        mergedSetsMap.set(s.id, s);
      }
    }
    const mergedDictationSets = [...mergedSetsMap.values()]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 50);

    nextProfiles[pDoc.id] = {
      id: pDoc.id,
      name: typeof raw.name === 'string' && raw.name ? raw.name : (localProfile?.name ?? 'นักเรียน'),
      avatar:
        typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : (localProfile?.avatar ?? '🎒'),
      grade:
        typeof raw.grade === 'string' && raw.grade ? raw.grade : (localProfile?.grade ?? 'ป.1'),
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : (localProfile?.createdAt ?? 0),
      data: {
        ...baseData,
        totalStars: Math.max(baseData.totalStars, remoteStars),
        exchangeRate:
          typeof raw.exchangeRate === 'number' && raw.exchangeRate > 0
            ? raw.exchangeRate
            : baseData.exchangeRate,
        activeUnitId:
          typeof raw.activeUnitId === 'string' && raw.activeUnitId
            ? raw.activeUnitId
            : baseData.activeUnitId,
        weakWords: [...new Set([...baseData.weakWords, ...remoteWeak])],
        historyByTarget,
        dictationHistory,
        redeemLog,
        customDictationSets: mergedDictationSets,
      },
    };
  }

  return {
    ...localState,
    profiles: nextProfiles,
  };
}
