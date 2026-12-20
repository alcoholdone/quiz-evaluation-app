import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkQuestionAnswer, createRng, generateUnitQuiz, isSpellable } from '@/engine';
import { loadTestContent } from './_load-content';

describe('unit quiz generator', () => {
  it('generates valid 10-question quizzes for all 6 units in mixed and qa modes', async () => {
    const { ctx } = await loadTestContent();

    for (const unit of Object.values(ctx.units)) {
      for (const mode of ['mixed', 'qa'] as const) {
        const questions = generateUnitQuiz({
          unit,
          mode,
          questionCount: 10,
          prepositionScenarios: ctx.prepositionScenarios,
          rng: createRng(`${unit.meta.id}-${mode}-42`),
        });

        expect(questions).toHaveLength(10);

        for (const q of questions) {
          expect(JSON.stringify(q.visual)).not.toContain('<svg');
          expect(JSON.stringify(q.visual)).not.toContain('<div');

          if (q.type === 'spelling_scrambled') {
            expect(isSpellable({ word: q.targetWord.word, type: undefined })).toBe(true);
            expect(q.expectedSpelling).toBe(q.targetWord.word);
            expect(checkQuestionAnswer(q, { kind: 'spelling', text: q.targetWord.word })).toBe(
              true,
            );
            expect(checkQuestionAnswer(q, { kind: 'spelling', text: 'wrongword' })).toBe(false);
            expect(checkQuestionAnswer(q, null)).toBe(false);
          } else {
            const correctOpts = q.options.filter((o) => o.isCorrect);
            const wrongOpt = q.options.find((o) => !o.isCorrect);
            expect(correctOpts).toHaveLength(1);
            expect(q.options.length).toBeGreaterThanOrEqual(4);
            expect(
              checkQuestionAnswer(q, { kind: 'choice', optionId: correctOpts[0]?.id ?? '' }),
            ).toBe(true);
            expect(checkQuestionAnswer(q, { kind: 'choice', optionId: wrongOpt?.id ?? '' })).toBe(
              false,
            );
            expect(checkQuestionAnswer(q, null)).toBe(false);
          }

          if (q.visual.kind === 'scenario-svg') {
            const svgPath = path.join(process.cwd(), 'content/scenarios/images', q.visual.file);
            await expect(fs.access(svgPath)).resolves.toBeUndefined();
          }
        }
      }
    }
  });

  it('produces valid scenario-svg preposition questions for unit 6', async () => {
    const { ctx } = await loadTestContent();
    const unit6 = ctx.units.unit_6;
    expect(unit6).toBeDefined();
    if (!unit6) return;

    const questions = generateUnitQuiz({
      unit: unit6,
      mode: 'qa',
      questionCount: 19,
      prepositionScenarios: ctx.prepositionScenarios,
      rng: createRng('u6-prep-check'),
    });

    const prepQuestions = questions.filter((q) => q.visual.kind === 'scenario-svg');
    expect(prepQuestions.length).toBeGreaterThan(0);
    for (const q of prepQuestions) {
      expect(q.promptEn).toMatch(/^Where’s the /);
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });
});
