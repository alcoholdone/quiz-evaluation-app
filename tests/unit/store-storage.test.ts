import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '@/app/store';
import {
  createDefaultMultiProfileState,
  DEFAULT_PERSISTED_STATE,
  loadPersistedState,
  STORAGE_KEYS,
} from '@/services/storage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('storage sanitizer & app store', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
    });
    const fresh = createDefaultMultiProfileState();
    useAppStore.setState({
      ...DEFAULT_PERSISTED_STATE,
      activeProfileId: fresh.activeProfileId,
      profiles: fresh.profiles,
      authUser: null,
      syncStatus: 'offline',
      toasts: [],
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  it('recovers safely from corrupt localStorage JSON', () => {
    window.localStorage.setItem(STORAGE_KEYS.STATE, '{invalid-json');
    expect(loadPersistedState()).toEqual(DEFAULT_PERSISTED_STATE);

    window.localStorage.setItem(
      STORAGE_KEYS.STATE,
      JSON.stringify({ totalStars: -99, exchangeRate: 0, weakWords: ['Pen', 123] }),
    );
    const loaded = loadPersistedState();
    expect(loaded.totalStars).toBe(0);
    expect(loaded.exchangeRate).toBe(1);
    expect(loaded.weakWords).toEqual(['Pen']);
  });

  it('updates stars, history, redeem log, custom vocab, dictation, and special scores', () => {
    const store = useAppStore.getState();
    store.recordQuizAttempt({
      unitOrExamId: 'unit_6',
      mode: 'mixed',
      durationSec: 45,
      questions: [],
      answers: [],
      score: {
        correctCount: 9,
        skippedCount: 0,
        wrongCount: 1,
        total: 10,
        scaledScore: 450,
        baseStars: 2,
        bonusStars: 20,
        totalStars: 22,
        skills: { Listening: { total: 2, correct: 2 } },
        updatedWeakWords: ['Cloud'],
        results: [],
      },
    });

    expect(useAppStore.getState().totalStars).toBe(22);
    expect(useAppStore.getState().weakWords).toEqual(['Cloud']);
    expect(useAppStore.getState().historyByTarget.unit_6).toHaveLength(1);

    useAppStore.getState().setExchangeRate(2);
    expect(useAppStore.getState().redeemStars(100, 'เกิน')).toBe(false);
    expect(useAppStore.getState().redeemStars(5, 'ไอศกรีม')).toBe(true);
    expect(useAppStore.getState().totalStars).toBe(17);
    expect(useAppStore.getState().redeemLog[0]?.baht).toBe(10);

    const logId = useAppStore.getState().redeemLog[0]?.id ?? '';
    useAppStore.getState().toggleRedeemPaid(logId);
    expect(useAppStore.getState().redeemLog[0]?.paid).toBe(true);

    useAppStore.getState().addCustomWord('unit_6', {
      id: 'custom-cat',
      word: 'Cat',
      meaning: 'แมว',
      label: 'n',
      media: { kind: 'emoji', value: '🐱' },
    });
    expect(useAppStore.getState().customVocabByUnit.unit_6).toHaveLength(1);
    useAppStore.getState().deleteCustomWord('unit_6', 'custom-cat');
    expect(useAppStore.getState().customVocabByUnit.unit_6).toHaveLength(0);

    useAppStore.getState().recordDictation('r7', 'unit_6', 7, 8);
    expect(useAppStore.getState().dictationHistory[0]?.score).toBe(7);

    useAppStore.getState().recordSpecialScore(1, 6, 7);
    expect(useAppStore.getState().specialScores['1']?.score).toBe(6);

    const setId = useAppStore.getState().saveCustomDictationSet({
      name: 'ติวก่อนสอบวันศุกร์',
      wordRefs: [
        { unitId: 'unit_1', wordId: 'bag' },
        { unitId: 'unit_6', wordId: 'sunny' },
        { unitId: 'unit_1', wordId: 'bag' }, // duplicate should be deduped
      ],
    });
    expect(setId).toBeTruthy();
    expect(useAppStore.getState().customDictationSets).toHaveLength(1);
    expect(useAppStore.getState().customDictationSets[0]?.wordRefs).toHaveLength(2);

    useAppStore.getState().saveCustomDictationSet({
      id: setId,
      name: 'ติวก่อนสอบ (แก้แล้ว)',
      wordRefs: [{ unitId: 'unit_6', wordId: 'weather' }],
    });
    expect(useAppStore.getState().customDictationSets[0]?.name).toBe('ติวก่อนสอบ (แก้แล้ว)');
    expect(useAppStore.getState().customDictationSets[0]?.wordRefs).toHaveLength(1);

    useAppStore.getState().deleteCustomDictationSet(setId);
    expect(useAppStore.getState().customDictationSets).toHaveLength(0);
  });

  it('sanitizes invalid customDictationSets entries from localStorage', () => {
    window.localStorage.setItem(
      STORAGE_KEYS.STATE,
      JSON.stringify({
        customDictationSets: [
          { id: '', name: 'missing-id', wordRefs: [{ unitId: 'unit_1', wordId: 'bag' }] },
          { id: 'empty-words', name: 'No Words', wordRefs: [] },
          {
            id: 'ok-1',
            name: 'Valid Set',
            wordRefs: [
              { unitId: 'unit_1', wordId: 'bag' },
              { unitId: 123, wordId: 'bad' },
            ],
            createdAt: 100,
            updatedAt: 200,
          },
        ],
      }),
    );
    const loaded = loadPersistedState();
    expect(loaded.customDictationSets).toHaveLength(1);
    expect(loaded.customDictationSets[0]?.id).toBe('ok-1');
    expect(loaded.customDictationSets[0]?.wordRefs).toEqual([{ unitId: 'unit_1', wordId: 'bag' }]);
  });
});
