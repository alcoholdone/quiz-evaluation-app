import { describe, expect, it } from 'vitest';
import {
  checkQuestionAnswer,
  createRng,
  generateExamFromBlueprint,
  SHAPE_COLOR_MAP,
} from '@/engine';
import { loadTestContent } from './_load-content';

describe('exam blueprints', () => {
  it('generates midterm_prep (21 Qs) deterministically with matching shape colors and B/P/C/G phonics', async () => {
    const { ctx, exams } = await loadTestContent();
    const blueprint = exams.midterm_prep;
    expect(blueprint).toBeDefined();
    if (!blueprint) return;

    const first = generateExamFromBlueprint(blueprint, ctx, createRng('mid-1'));
    const replay = generateExamFromBlueprint(blueprint, ctx, createRng('mid-1'));
    expect(first).toEqual(replay);

    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const qs = generateExamFromBlueprint(blueprint, ctx, createRng(seed));
      expect(qs).toHaveLength(21);

      const phonics = qs.filter((q) => q.type === 'phonics_midterm');
      expect(phonics.map((q) => q.phonicsLetter)).toEqual(['B', 'P', 'C', 'G']);

      const shapeQ = qs.find((q) => q.promptEn?.startsWith('This is a '));
      expect(shapeQ).toBeDefined();
      const shapeName = shapeQ?.promptEn?.match(/^This is a ([a-z]+)\./)?.[1];
      const correct = shapeQ?.options.find((o) => o.isCorrect);
      if (shapeName) {
        expect(correct?.text).toBe(SHAPE_COLOR_MAP[shapeName]);
      }

      for (const q of qs) {
        expect(JSON.stringify(q.visual)).not.toContain('<svg');
        expect(JSON.stringify(q.visual)).not.toContain('<div');
        if (q.type !== 'spelling_scrambled') {
          expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
        }
      }
    }
  });

  it('generates final_exam_prep (29 Qs) with structured repeated visuals and D/T/A phonics', async () => {
    const { ctx, exams } = await loadTestContent();
    const blueprint = exams.final_exam_prep;
    expect(blueprint).toBeDefined();
    if (!blueprint) return;

    for (const seed of ['f1', 'f2', 'f3', 'f4', 'f5']) {
      const qs = generateExamFromBlueprint(blueprint, ctx, createRng(seed));
      expect(qs).toHaveLength(29);

      const howMany = qs.filter((q) => q.skill === 'Grammar: How many');
      expect(howMany).toHaveLength(3);
      for (const q of howMany) {
        expect(q.visual.kind).toBe('repeated');
        if (q.visual.kind === 'repeated') {
          expect(q.visual.count).toBeGreaterThanOrEqual(1);
          expect(q.visual.count).toBeLessThanOrEqual(4);
        }
      }

      const phonics = qs.filter((q) => q.type === 'phonics_midterm');
      expect(phonics.map((q) => q.phonicsLetter)).toEqual(['D', 'T', 'A']);

      for (const q of qs) {
        expect(JSON.stringify(q.visual)).not.toContain('<svg');
        expect(JSON.stringify(q.visual)).not.toContain('<div');
        expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
      }
    }
  });

  it('generates unit5_exam (20 Qs) with zero duplicate sentences and trait visuals', async () => {
    const { ctx, exams } = await loadTestContent();
    const blueprint = exams.unit5_exam;
    expect(blueprint).toBeDefined();
    if (!blueprint) return;

    for (const seed of ['u5-1', 'u5-2', 'u5-3', 'u5-4', 'u5-5']) {
      const qs = generateExamFromBlueprint(blueprint, ctx, createRng(seed));
      expect(qs).toHaveLength(20);

      const traitQs = qs.filter((q) => q.visual.kind === 'trait');
      expect(traitQs).toHaveLength(10); // 4 Part 3 + 6 Part 4

      const sentences = traitQs.map((q) => q.options.find((o) => o.isCorrect)?.text ?? '');
      expect(new Set(sentences).size).toBe(10);

      for (const q of qs) {
        expect(JSON.stringify(q.visual)).not.toContain('<svg');
        expect(JSON.stringify(q.visual)).not.toContain('<div');
        const correct = q.options.find((o) => o.isCorrect);
        expect(correct).toBeDefined();
        expect(checkQuestionAnswer(q, { kind: 'choice', optionId: correct?.id ?? '' })).toBe(true);
      }
    }
  });

  it('generates all 8 unit exams and midterm_t2_prep deterministically with valid questions', async () => {
    const { ctx, exams } = await loadTestContent();
    const expectedIds = [
      'unit1_exam',
      'unit2_exam',
      'unit3_exam',
      'unit4_exam',
      'unit5_exam',
      'unit6_exam',
      'unit7_exam',
      'unit8_exam',
      'midterm_t2_prep',
    ];

    for (const examId of expectedIds) {
      const bp = exams[examId];
      expect(bp, `Missing exam blueprint ${examId}`).toBeDefined();
      if (!bp) continue;

      const first = generateExamFromBlueprint(bp, ctx, createRng(`${examId}-s1`));
      const replay = generateExamFromBlueprint(bp, ctx, createRng(`${examId}-s1`));
      expect(first).toEqual(replay);

      for (const seed of ['x1', 'x2', 'x3']) {
        const qs = generateExamFromBlueprint(bp, ctx, createRng(`${examId}-${seed}`));
        expect(qs).toHaveLength(bp.questionCount);
        for (const q of qs) {
          expect(JSON.stringify(q.visual)).not.toContain('<svg');
          expect(JSON.stringify(q.visual)).not.toContain('<div');
          if (q.type !== 'spelling_scrambled') {
            expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
          }
        }
      }
    }
  });
});
