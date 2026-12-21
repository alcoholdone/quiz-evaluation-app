import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '@/app/store';
import { createDefaultMultiProfileState, DEFAULT_PERSISTED_STATE } from '@/services/storage';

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

describe('multi-profile store isolation', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: new MemoryStorage() },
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

  it('keeps stars, history, and weak words completely isolated per child profile', () => {
    useAppStore.getState().recordQuizAttempt({
      unitOrExamId: 'unit_6',
      mode: 'mixed',
      durationSec: 30,
      questions: [],
      answers: [],
      score: {
        correctCount: 10,
        skippedCount: 0,
        wrongCount: 0,
        total: 10,
        scaledScore: 500,
        baseStars: 3,
        bonusStars: 0,
        totalStars: 3,
        skills: {},
        updatedWeakWords: ['Cloud'],
        results: [],
      },
    });
    expect(useAppStore.getState().totalStars).toBe(3);

    const secondId = useAppStore.getState().createProfile({
      name: 'น้องมินิ',
      avatar: '🦊',
      grade: 'อ.3',
    });
    expect(useAppStore.getState().activeProfileId).toBe(secondId);
    expect(useAppStore.getState().totalStars).toBe(0);
    expect(useAppStore.getState().weakWords).toEqual([]);
    expect(useAppStore.getState().historyByTarget.unit_6).toBeUndefined();

    useAppStore.getState().renameProfile(secondId, {
      name: 'น้องมินิ 2',
      avatar: '🐱',
      grade: 'ป.1',
    });
    expect(useAppStore.getState().profiles[secondId]?.name).toBe('น้องมินิ 2');

    // Switch back to default: stars & history intact
    useAppStore.getState().switchProfile('default');
    expect(useAppStore.getState().totalStars).toBe(3);
    expect(useAppStore.getState().weakWords).toEqual(['Cloud']);

    // Cannot delete default profile
    expect(useAppStore.getState().deleteProfile('default')).toBe(false);
    // Can delete second profile
    expect(useAppStore.getState().deleteProfile(secondId)).toBe(true);
    expect(useAppStore.getState().profiles[secondId]).toBeUndefined();
  });
});
