import { describe, expect, it } from 'vitest';
import {
  calculateStarsEarned,
  checkDictationAnswer,
  createCrossUnitDictationSession,
  createDictationSession,
  createRng,
  scoreQuizAttempt,
} from '@/engine';
import { loadTestContent } from './_load-content';

describe('dictation engine', () => {
  it('builds sessions for real rounds and grades multi-word input accurately', async () => {
    const { ctx, dictationByUnit } = await loadTestContent();
    const u5 = ctx.units.unit_5;
    const d5 = dictationByUnit.unit_5;
    expect(u5 && d5).toBeTruthy();
    if (!u5 || !d5) return;

    const r6 = d5.rounds.find((r) => r.id === 'r6');
    expect(r6).toBeDefined();
    if (!r6) return;

    const session = createDictationSession({
      round: r6,
      unitWords: u5.words,
      unitSlug: u5.meta.slug,
      rng: createRng('d5'),
    });
    expect(session).toHaveLength(8);

    const jumpRope = session.find((i) => i.word.word.toLowerCase() === 'jump rope');
    expect(jumpRope?.slots.some((s) => s.isSeparator)).toBe(true);

    const ok = checkDictationAnswer('Jump rope', '  jump   rope ');
    expect(ok.isCorrect).toBe(true);

    const bad = checkDictationAnswer('Jump rope', 'jump rop');
    expect(bad.isCorrect).toBe(false);
    expect(bad.letterFeedback.at(-1)?.status).toBe('missing');
  });

  it('builds cross-unit dictation sessions preserving unitSlug and optional limit', async () => {
    const { ctx } = await loadTestContent();
    const u1 = ctx.units.unit_1;
    const u6 = ctx.units.unit_6;
    expect(u1 && u6).toBeTruthy();
    if (!u1 || !u6) return;

    const u1Words = u1.words.slice(0, 6).map((word) => ({ word, unitSlug: u1.meta.slug }));
    const u6Words = u6.words.slice(0, 6).map((word) => ({ word, unitSlug: u6.meta.slug }));
    const mixed = [...u1Words, ...u6Words];

    const fullSession = createCrossUnitDictationSession({
      entries: mixed,
      rng: createRng('cross-1'),
    });
    expect(fullSession).toHaveLength(12);
    expect(fullSession.some((i) => i.unitSlug === u1.meta.slug)).toBe(true);
    expect(fullSession.some((i) => i.unitSlug === u6.meta.slug)).toBe(true);

    const limitedSession = createCrossUnitDictationSession({
      entries: mixed,
      limit: 10,
      rng: createRng('cross-2'),
    });
    expect(limitedSession).toHaveLength(10);
  });
});

describe('scoring engine', () => {
  it('calculates star tiers, 500-scale scores, bonus stars, skills, and weak words', () => {
    expect(calculateStarsEarned(10, 10)).toBe(3);
    expect(calculateStarsEarned(8, 10)).toBe(2);
    expect(calculateStarsEarned(5, 10)).toBe(1);
    expect(calculateStarsEarned(4, 10)).toBe(0);
    expect(calculateStarsEarned(0, 0)).toBe(0);

    const questions = [
      {
        id: 1,
        type: 'audio' as const,
        skill: 'Listening',
        targetWord: { word: 'Pen', meaning: 'ปากกา' },
        visual: { kind: 'media' as const, media: { kind: 'emoji' as const, value: '🖊️' } },
        options: [
          { id: 'a', text: 'Pen', isCorrect: true },
          { id: 'b', text: 'Book', isCorrect: false },
        ],
      },
      {
        id: 2,
        type: 'visual_word' as const,
        skill: 'Word Recognition',
        targetWord: { word: 'Book', meaning: 'หนังสือ' },
        visual: { kind: 'media' as const, media: { kind: 'emoji' as const, value: '📖' } },
        options: [
          { id: 'a', text: 'Book', isCorrect: true },
          { id: 'b', text: 'Pen', isCorrect: false },
        ],
      },
      {
        id: 3,
        type: 'spelling_scrambled' as const,
        skill: 'Spelling & Phonics',
        targetWord: { word: 'Bag', meaning: 'กระเป๋า' },
        visual: { kind: 'media' as const, media: { kind: 'emoji' as const, value: '🎒' } },
        options: [],
        expectedSpelling: 'Bag',
      },
    ];

    const score = scoreQuizAttempt({
      questions,
      answers: [{ kind: 'choice', optionId: 'a' }, { kind: 'choice', optionId: 'b' }, null],
      bonusStars: 20,
      existingWeakWords: ['Pen'],
    });

    expect(score.correctCount).toBe(1);
    expect(score.wrongCount).toBe(1);
    expect(score.skippedCount).toBe(1);
    expect(score.scaledScore).toBe(167);
    expect(score.baseStars).toBe(0);
    expect(score.totalStars).toBe(20);
    expect(score.skills.Listening).toEqual({ total: 1, correct: 1 });
    expect(score.updatedWeakWords).toEqual(['Book', 'Bag']);
  });
});
