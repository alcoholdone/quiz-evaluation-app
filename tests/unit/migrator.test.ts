import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LEGACY_BACKUP_KEY,
  LEGACY_MIGRATED_KEY,
  migrateLegacyLocalStorageIfNeeded,
  parseLegacyKeyValueMap,
} from '@/services/migrator';
import { createDefaultMultiProfileState } from '@/services/storage';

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

describe('legacy data migrator', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  it('parses all legacy keys safely and strips unsafe custom HTML/SVG images', () => {
    const payload = parseLegacyKeyValueMap({
      aura_kids_total_stars_v1: '42',
      aura_kids_exchange_rate_v1: '5',
      aura_kids_trouble_words_v1: JSON.stringify(['Cloud', 'Cloud', 'Puddle', 123]),
      aura_kids_vocab_history_v1_unit_6: JSON.stringify([
        { score: 450, date: '1 ธ.ค.', duration: 60, timestamp: 1000, questionsCount: 10 },
      ]),
      aura_kids_custom_vocab_v1_unit_6: JSON.stringify([
        { word: 'Cat', meaning: 'แมว', image: '🐱' },
        { word: 'Bad', meaning: 'อันตราย', image: '<svg><script>alert(1)</script></svg>' },
      ]),
      aura_kids_dictation_history_v1: JSON.stringify([
        { round: 'r7', unitId: 'unit_6', score: 7, total: 8, date: '2 ธ.ค.', timestamp: 2000 },
      ]),
      aura_kids_redeem_log_v1: JSON.stringify([
        {
          stars: 10,
          rate: 5,
          baht: 50,
          item: 'ของเล่น',
          paid: true,
          date: '3 ธ.ค.',
          timestamp: 3000,
        },
      ]),
      aura_kids_special_practice_v1: JSON.stringify({
        '1': { score: 6, total: 7, timestamp: 4000 },
      }),
    });

    expect(payload.totalStars).toBe(42);
    expect(payload.exchangeRate).toBe(5);
    expect(payload.weakWords).toEqual(['Cloud', 'Puddle']);
    expect(payload.historyByTarget.unit_6).toHaveLength(1);
    expect(payload.historyByTarget.unit_6?.[0]?.score).toBe(450);
    expect(payload.customVocabByUnit.unit_6?.[0]?.media).toEqual({ kind: 'emoji', value: '🐱' });
    expect(payload.customVocabByUnit.unit_6?.[1]?.media).toEqual({ kind: 'emoji', value: '📘' });
    expect(payload.dictationHistory).toHaveLength(1);
    expect(payload.redeemLog[0]?.paid).toBe(true);
    expect(payload.specialScores['1']?.score).toBe(6);
  });

  it('migrates localStorage idempotently without losing or doubling stars or deleting legacy keys', () => {
    window.localStorage.setItem('aura_kids_total_stars_v1', '88');
    window.localStorage.setItem(
      'aura_kids_vocab_history_v1_unit_5',
      JSON.stringify([{ score: 400, timestamp: 5000, questionsCount: 10 }]),
    );
    window.localStorage.setItem(
      'aura_kids_dictation_history_v1',
      JSON.stringify([{ round: 'r6', unitId: 'unit_5', score: 8, total: 8, timestamp: 6000 }]),
    );
    // Meta keys should be ignored
    window.localStorage.setItem('aura_kids_client_id', 'c_abc');

    const base = createDefaultMultiProfileState();
    const first = migrateLegacyLocalStorageIfNeeded(base);
    expect(first.migrated).toBe(true);
    expect(first.summary).toEqual({ stars: 88, historyCount: 1, dictationCount: 1 });
    expect(first.state.profiles.default?.data.totalStars).toBe(88);
    expect(window.localStorage.getItem(LEGACY_MIGRATED_KEY)).toBe('1');
    expect(window.localStorage.getItem(LEGACY_BACKUP_KEY)).not.toBeNull();
    // Original legacy keys preserved verbatim
    expect(window.localStorage.getItem('aura_kids_total_stars_v1')).toBe('88');

    // Second run MUST be a no-op (zero doubling)
    const second = migrateLegacyLocalStorageIfNeeded(first.state);
    expect(second.migrated).toBe(false);
    expect(second.state.profiles.default?.data.totalStars).toBe(88);
    expect(second.state.profiles.default?.data.historyByTarget.unit_5).toHaveLength(1);
    expect(second.state.profiles.default?.data.dictationHistory).toHaveLength(1);
  });
});
