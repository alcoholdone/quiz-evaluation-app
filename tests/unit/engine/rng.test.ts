import { describe, expect, it } from 'vitest';
import { createRng } from '@/engine';

describe('rng', () => {
  it('produces identical sequences for the same seed', () => {
    const a = createRng('seed-123');
    const b = createRng('seed-123');
    expect(a.shuffle([1, 2, 3, 4, 5, 6])).toEqual(b.shuffle([1, 2, 3, 4, 5, 6]));
    expect(a.int(1, 100)).toBe(b.int(1, 100));
    expect(a.next()).toBe(b.next());
  });

  it('does not mutate input array in shuffle', () => {
    const source = ['a', 'b', 'c', 'd'];
    const copy = [...source];
    const rng = createRng(42);
    const shuffled = rng.shuffle(source);
    expect(source).toEqual(copy);
    expect([...shuffled].sort()).toEqual([...source].sort());
  });

  it('respects int bounds and pick selection', () => {
    const rng = createRng(7);
    for (let i = 0; i < 50; i += 1) {
      const value = rng.int(3, 7);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(7);
    }
    const items = ['x', 'y', 'z'] as const;
    expect(items).toContain(rng.pick(items));
    expect(() => rng.pick([])).toThrow(RangeError);
  });
});
