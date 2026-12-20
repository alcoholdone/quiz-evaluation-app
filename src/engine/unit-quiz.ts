import type { PrepositionScenario, WordEntry } from '@/content/schemas';
import {
  buildGrammarArticleQuestion,
  buildPrepositionQuestion,
  buildSentenceQAQuestion,
  buildVocabQuestion,
  type WordWithSlug,
} from './question-types/builders';
import type { Rng } from './rng';
import type { Question, UnitDataBundle } from './types';
import { isConcreteNoun, isPrepositionWord, isSpellable, selectTargetWords } from './word-helpers';

export type UnitQuizMode = 'mixed' | 'qa';

export interface GenerateUnitQuizInput {
  unit: UnitDataBundle;
  mode: UnitQuizMode;
  questionCount: number;
  customWords?: readonly WordEntry[];
  weakWordNames?: readonly string[];
  prepositionScenarios: readonly PrepositionScenario[];
  rng: Rng;
}

const MIXED_TYPES = [
  'audio',
  'visual_word',
  'thai_image',
  'spelling_scrambled',
  'sentence_qa',
  'grammar_an',
] as const;

export function generateUnitQuiz({
  unit,
  mode,
  questionCount,
  customWords = [],
  weakWordNames = [],
  prepositionScenarios,
  rng,
}: GenerateUnitQuizInput): Question[] {
  const allEntries: WordEntry[] = [...unit.words, ...customWords];
  const unitWords: WordWithSlug[] = allEntries.map((entry) => ({
    entry,
    unitSlug: unit.meta.slug,
  }));

  if (unitWords.length === 0 || questionCount <= 0) {
    return [];
  }

  const targets = selectTargetWords({
    words: unit.words,
    customWords,
    weakWordNames,
    count: questionCount,
    rng,
  });

  const typesPool = mode === 'qa' ? (['sentence_qa'] as const) : MIXED_TYPES;
  let questionTypes: Array<(typeof MIXED_TYPES)[number]> = [];
  for (let i = 0; i < questionCount; i += 1) {
    const t = typesPool[i % typesPool.length];
    if (t) questionTypes.push(t);
  }
  if (mode !== 'qa') {
    questionTypes = rng.shuffle(questionTypes);
  }

  const concreteNouns = unitWords.filter((w) => isConcreteNoun(w.entry));
  const usedGrammarNouns = new Set<string>();
  const usedPrepScenarios = new Set<string>();
  const questions: Question[] = [];

  for (let i = 0; i < questionCount; i += 1) {
    const targetEntry = targets[i] ?? allEntries[i % allEntries.length];
    if (!targetEntry) continue;
    const target: WordWithSlug = { entry: targetEntry, unitSlug: unit.meta.slug };
    let type = questionTypes[i] ?? 'visual_word';

    if (type === 'spelling_scrambled' && !isSpellable(target.entry)) {
      type = 'visual_word';
    }

    if (type === 'grammar_an') {
      const targetIsPrep = isPrepositionWord(target.entry);
      const prepLower = target.entry.word.trim().toLowerCase();
      const hasUnusedPrep =
        targetIsPrep &&
        prepositionScenarios.some((s) => s.prep === prepLower && !usedPrepScenarios.has(s.key));

      if (mode !== 'qa' && hasUnusedPrep) {
        questions.push(
          buildPrepositionQuestion({
            id: i + 1,
            targetWord: target.entry,
            scenarios: prepositionScenarios,
            usedScenarioKeys: usedPrepScenarios,
            rng,
          }),
        );
        continue;
      }

      if (concreteNouns.length === 0) {
        type = 'visual_word';
      } else {
        let noun = target;
        if (!isConcreteNoun(noun.entry) || usedGrammarNouns.has(noun.entry.word.toLowerCase())) {
          const unusedNouns = concreteNouns.filter(
            (n) => !usedGrammarNouns.has(n.entry.word.toLowerCase()),
          );
          noun = unusedNouns.length > 0 ? rng.pick(unusedNouns) : (concreteNouns[0] ?? target);
        }
        usedGrammarNouns.add(noun.entry.word.toLowerCase());
        questions.push(
          buildGrammarArticleQuestion({
            id: i + 1,
            targetNoun: noun,
            nounPool: concreteNouns,
            rng,
          }),
        );
        continue;
      }
    }

    if (type === 'sentence_qa') {
      if (isPrepositionWord(target.entry) && prepositionScenarios.length > 0) {
        questions.push(
          buildPrepositionQuestion({
            id: i + 1,
            targetWord: target.entry,
            scenarios: prepositionScenarios,
            usedScenarioKeys: usedPrepScenarios,
            rng,
          }),
        );
        continue;
      }
      questions.push(
        buildSentenceQAQuestion({
          id: i + 1,
          target,
          unitWords,
          rng,
        }),
      );
      continue;
    }

    questions.push(
      buildVocabQuestion({
        id: i + 1,
        type,
        target,
        distractorPool: unitWords,
        rng,
      }),
    );
  }

  return questions;
}
