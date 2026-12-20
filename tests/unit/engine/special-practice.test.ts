import { describe, expect, it } from 'vitest';
import { checkQuestionAnswer, createRng, generateSpecialPractice } from '@/engine';
import { loadTestContent } from './_load-content';

describe('special practice engine (Unit 3)', () => {
  it('generates 7, 7, 8, and 6 valid questions for Activities 1–4', async () => {
    const { ctx, specialByUnit } = await loadTestContent();
    const unit3 = ctx.units.unit_3;
    const sp = specialByUnit.unit_3;
    expect(unit3).toBeDefined();
    expect(sp).toBeDefined();
    if (!unit3 || !sp) return;

    const expectedCounts = [
      [1, 7],
      [2, 7],
      [3, 8],
      [4, 6],
    ] as const;

    for (const [activity, expected] of expectedCounts) {
      const qs = generateSpecialPractice({
        activity,
        specialData: sp,
        unitSlug: unit3.meta.slug,
        rng: createRng(`sp-${activity}`),
      });
      expect(qs).toHaveLength(expected);
      for (const q of qs) {
        const correct = q.options.filter((o) => o.isCorrect);
        expect(correct).toHaveLength(1);
        expect(checkQuestionAnswer(q, { kind: 'choice', optionId: correct[0]?.id ?? '' })).toBe(
          true,
        );
      }
    }
  });
});
