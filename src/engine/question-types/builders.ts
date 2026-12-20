import type { PrepositionScenario, WordEntry } from '@/content/schemas';
import type { Rng } from '../rng';
import type { ChoiceOption, Question, QuestionTypeId, TargetWordInfo } from '../types';
import {
  articleFor,
  COLOR_WORDS,
  getSentenceQA,
  isConcreteNoun,
  isSpellable,
  PREP_EXPLANATION_TH,
  PREPOSITION_WORDS,
} from '../word-helpers';

export interface WordWithSlug {
  entry: WordEntry;
  unitSlug: string;
}

export function toTargetWordInfo(entry: WordEntry, unitSlug: string): TargetWordInfo {
  return {
    word: entry.word,
    meaning: entry.meaning,
    media: entry.media,
    unitSlug,
    ...(entry.explanation !== undefined ? { explanation: entry.explanation } : {}),
    ...(entry.syllable !== undefined ? { syllable: entry.syllable } : {}),
  };
}

export function makeOptions(
  items: Array<Omit<ChoiceOption, 'id'>>,
  prefix: string,
): ChoiceOption[] {
  return items.map((item, idx) => ({
    ...item,
    id: `${prefix}-opt-${idx}`,
  }));
}

export function defaultSkillForType(type: QuestionTypeId): string {
  switch (type) {
    case 'audio':
      return 'Listening';
    case 'visual_word':
      return 'Word Recognition';
    case 'spelling_scrambled':
    case 'phonics_midterm':
      return 'Spelling & Phonics';
    case 'sentence_qa':
    case 'grammar_an':
    case 'grammar_midterm':
      return 'Sentence Q&A';
    case 'fill_blank':
      return 'Grammar: Fill in the blank';
    default:
      return 'Visual Matching';
  }
}

export interface BuildVocabQuestionInput {
  id: number;
  type: 'audio' | 'visual_word' | 'thai_image' | 'spelling_scrambled';
  target: WordWithSlug;
  distractorPool: readonly WordWithSlug[];
  skillOverride?: string;
  rng: Rng;
}

export function buildVocabQuestion({
  id,
  type: requestedType,
  target,
  distractorPool,
  skillOverride,
  rng,
}: BuildVocabQuestionInput): Question {
  const type =
    requestedType === 'spelling_scrambled' && !isSpellable(target.entry)
      ? 'visual_word'
      : requestedType;

  const skill = skillOverride ?? defaultSkillForType(type);
  const targetWord = toTargetWordInfo(target.entry, target.unitSlug);
  const visual = { kind: 'media' as const, media: target.entry.media, unitSlug: target.unitSlug };

  if (type === 'spelling_scrambled') {
    const cleanWord = target.entry.word.trim();
    const letters = rng.shuffle(cleanWord.toUpperCase().split(''));
    return {
      id,
      type,
      skill,
      targetWord,
      visual,
      options: [],
      scrambledLetters: letters,
      expectedSpelling: cleanWord,
    };
  }

  const distractors = rng
    .shuffle(
      distractorPool.filter(
        (candidate) => candidate.entry.word.toLowerCase() !== target.entry.word.toLowerCase(),
      ),
    )
    .slice(0, 3);

  const rawOptions = rng.shuffle([target, ...distractors]).map((item) => ({
    text: type === 'thai_image' ? item.entry.meaning : item.entry.word,
    sublabel: type === 'thai_image' ? item.entry.word : item.entry.meaning,
    word: item.entry.word,
    media: item.entry.media,
    unitSlug: item.unitSlug,
    isCorrect: item.entry.word.toLowerCase() === target.entry.word.toLowerCase(),
  }));

  return {
    id,
    type,
    skill,
    targetWord,
    visual,
    options: makeOptions(rawOptions, `q${id}`),
  };
}

export interface BuildPrepositionQuestionInput {
  id: number;
  targetWord: WordEntry;
  scenarios: readonly PrepositionScenario[];
  usedScenarioKeys: Set<string>;
  rng: Rng;
}

export function buildPrepositionQuestion({
  id,
  targetWord,
  scenarios,
  usedScenarioKeys,
  rng,
}: BuildPrepositionQuestionInput): Question {
  const prepLower = targetWord.word.trim().toLowerCase();
  const candidates = scenarios.filter((s) => s.prep === prepLower);
  const unused = candidates.filter((s) => !usedScenarioKeys.has(s.key));
  const pool = unused.length > 0 ? unused : candidates.length > 0 ? candidates : scenarios;
  const scenario = rng.pick(pool);
  usedScenarioKeys.add(scenario.key);

  const correctAns = `It’s ${scenario.prep} the ${scenario.landmark}.`;
  const rawOptions = rng.shuffle(
    PREPOSITION_WORDS.map((prep) => ({
      text: `It’s ${prep} the ${scenario.landmark}.`,
      word: targetWord.word,
      sublabel: scenario.thaiAnswer,
      isCorrect: prep === scenario.prep,
    })),
  );

  return {
    id,
    type: 'grammar_midterm',
    skill: 'Sentence Q&A',
    targetWord: {
      word: targetWord.word,
      meaning: scenario.thaiAnswer,
      explanation: `📍 ${PREP_EXPLANATION_TH[scenario.prep] ?? ''} → "${correctAns}" (${scenario.thaiAnswer}) จ้า`,
    },
    visual: { kind: 'scenario-svg', file: scenario.svgFile },
    promptEn: scenario.question,
    promptTh: scenario.thaiQuestion,
    options: makeOptions(rawOptions, `q${id}`),
  };
}

export interface BuildGrammarArticleQuestionInput {
  id: number;
  targetNoun: WordWithSlug;
  nounPool: readonly WordWithSlug[];
  rng: Rng;
}

export function buildGrammarArticleQuestion({
  id,
  targetNoun,
  nounPool,
  rng,
}: BuildGrammarArticleQuestionInput): Question {
  const wordLower = targetNoun.entry.word.toLowerCase();
  const correctArt = articleFor(wordLower);
  const wrongArt = correctArt === 'an' ? 'a' : 'an';

  const others = rng
    .shuffle(nounPool.filter((n) => n.entry.word.toLowerCase() !== wordLower))
    .slice(0, 2);

  const fallback1: WordWithSlug = others[0] ?? {
    entry: {
      id: 'pen',
      word: 'Pen',
      meaning: 'ปากกา',
      label: 'n',
      media: { kind: 'emoji', value: '🖊️' },
    },
    unitSlug: targetNoun.unitSlug,
  };
  const fallback2: WordWithSlug = others[1] ?? {
    entry: {
      id: 'pencil',
      word: 'Pencil',
      meaning: 'ดินสอ',
      label: 'n',
      media: { kind: 'emoji', value: '✏️' },
    },
    unitSlug: targetNoun.unitSlug,
  };

  const rawOptions = rng.shuffle([
    {
      text: `It’s ${correctArt} ${wordLower}.`,
      word: targetNoun.entry.word,
      sublabel: targetNoun.entry.meaning,
      media: targetNoun.entry.media,
      unitSlug: targetNoun.unitSlug,
      isCorrect: true,
    },
    {
      text: `It’s ${wrongArt} ${wordLower}.`,
      word: targetNoun.entry.word,
      sublabel: targetNoun.entry.meaning,
      media: targetNoun.entry.media,
      unitSlug: targetNoun.unitSlug,
      isCorrect: false,
    },
    {
      text: `It’s ${articleFor(fallback1.entry.word)} ${fallback1.entry.word.toLowerCase()}.`,
      word: fallback1.entry.word,
      sublabel: fallback1.entry.meaning,
      media: fallback1.entry.media,
      unitSlug: fallback1.unitSlug,
      isCorrect: false,
    },
    {
      text: `It’s ${articleFor(fallback2.entry.word)} ${fallback2.entry.word.toLowerCase()}.`,
      word: fallback2.entry.word,
      sublabel: fallback2.entry.meaning,
      media: fallback2.entry.media,
      unitSlug: fallback2.unitSlug,
      isCorrect: false,
    },
  ]);

  return {
    id,
    type: 'grammar_an',
    skill: 'Sentence Q&A',
    targetWord: toTargetWordInfo(targetNoun.entry, targetNoun.unitSlug),
    visual: { kind: 'media', media: targetNoun.entry.media, unitSlug: targetNoun.unitSlug },
    options: makeOptions(rawOptions, `q${id}`),
  };
}

export interface BuildSentenceQAQuestionInput {
  id: number;
  target: WordWithSlug;
  unitWords: readonly WordWithSlug[];
  rng: Rng;
}

export function buildSentenceQAQuestion({
  id,
  target,
  unitWords,
  rng,
}: BuildSentenceQAQuestionInput): Question {
  const isYesNo = rng.next() < 0.5;
  const targetLower = target.entry.word.toLowerCase();

  if (isYesNo && isConcreteNoun(target.entry)) {
    const isYes = rng.next() < 0.5;
    let promptEn: string;
    let promptTh: string;
    let correctText: string;
    let wrongTexts: Array<{ text: string; sublabel: string }>;

    if (isYes) {
      promptEn = COLOR_WORDS.includes(targetLower)
        ? `Is this ${targetLower}?`
        : `Is this ${articleFor(targetLower)} ${targetLower}?`;
      promptTh = `นี่คือ${target.entry.meaning}ใช่ไหม?`;
      correctText = 'Yes, it is.';
      wrongTexts = [
        { text: "No, it isn't.", sublabel: 'ไม่ใช่จ้า' },
        { text: 'Yes, I am.', sublabel: 'ใช่ ฉันเอง' },
        { text: "No, I'm not.", sublabel: 'ไม่ใช่ ฉันไม่ใช่' },
      ];
    } else {
      const otherNouns = unitWords.filter(
        (w) => w.entry.word.toLowerCase() !== targetLower && isConcreteNoun(w.entry),
      );
      const wrongObj =
        otherNouns.length > 0 ? rng.pick(otherNouns).entry : { word: 'Book', meaning: 'หนังสือ' };
      const wrongLower = wrongObj.word.toLowerCase();
      promptEn = COLOR_WORDS.includes(wrongLower)
        ? `Is this ${wrongLower}?`
        : `Is this ${articleFor(wrongLower)} ${wrongLower}?`;
      promptTh = `นี่คือ${wrongObj.meaning}ใช่ไหม?`;
      correctText = "No, it isn't.";
      wrongTexts = [
        { text: 'Yes, it is.', sublabel: 'ใช่แล้วจ้า' },
        { text: 'Yes, I am.', sublabel: 'ใช่ ฉันเอง' },
        { text: "No, I'm not.", sublabel: 'ไม่ใช่ ฉันไม่ใช่' },
      ];
    }

    const rawOptions = rng.shuffle([
      {
        text: correctText,
        sublabel: isYes ? 'ใช่แล้วจ้า' : 'ไม่ใช่จ้า',
        word: target.entry.word,
        media: target.entry.media,
        unitSlug: target.unitSlug,
        isCorrect: true,
      },
      ...wrongTexts.map((wt) => ({
        text: wt.text,
        sublabel: wt.sublabel,
        word: target.entry.word,
        media: target.entry.media,
        unitSlug: target.unitSlug,
        isCorrect: false,
      })),
    ]);

    return {
      id,
      type: 'sentence_qa',
      skill: 'Sentence Q&A',
      isYesNo: true,
      targetWord: toTargetWordInfo(target.entry, target.unitSlug),
      visual: { kind: 'media', media: target.entry.media, unitSlug: target.unitSlug },
      promptEn,
      promptTh,
      options: makeOptions(rawOptions, `q${id}`),
    };
  }

  // Standard sentence Q&A using getSentenceQA
  const qa = getSentenceQA(target.entry);
  const distractors = rng
    .shuffle(unitWords.filter((candidate) => candidate.entry.word.toLowerCase() !== targetLower))
    .slice(0, 3);

  const rawOptions = rng.shuffle([target, ...distractors]).map((item) => {
    const itemQa = getSentenceQA(item.entry);
    return {
      text: itemQa.answer,
      sublabel: itemQa.thaiAnswer,
      word: item.entry.word,
      media: item.entry.media,
      unitSlug: item.unitSlug,
      isCorrect: item.entry.word.toLowerCase() === targetLower,
    };
  });

  return {
    id,
    type: 'sentence_qa',
    skill: 'Sentence Q&A',
    targetWord: toTargetWordInfo(target.entry, target.unitSlug),
    visual: { kind: 'media', media: target.entry.media, unitSlug: target.unitSlug },
    promptEn: qa.question,
    promptTh: qa.thaiQuestion,
    options: makeOptions(rawOptions, `q${id}`),
  };
}
