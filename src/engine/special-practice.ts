import type { SpecialPracticeFile } from '@/content/schemas';
import { makeOptions } from './question-types/builders';
import type { Rng } from './rng';
import type { Question } from './types';

export type SpecialActivityId = 1 | 2 | 3 | 4;

export interface GenerateSpecialPracticeInput {
  activity: SpecialActivityId;
  specialData: SpecialPracticeFile;
  unitSlug: string;
  rng: Rng;
}

const NUMBER_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'] as const;

export function generateSpecialPractice({
  activity,
  specialData,
  unitSlug,
  rng,
}: GenerateSpecialPracticeInput): Question[] {
  const vocab = specialData.vocabulary;
  const howManyItems = specialData.howManyItems;

  if (activity === 1) {
    return rng.shuffle(vocab).map((item, idx) => {
      const id = idx + 1;
      const correct = `It's ${item.article} ${item.word}.`;
      const distractors = rng
        .shuffle(vocab.filter((v) => v.word !== item.word))
        .slice(0, 3)
        .map((v) => `It's ${v.article} ${v.word}.`);
      const options = rng.shuffle([
        { text: correct, isCorrect: true, word: item.word, sublabel: item.meaning },
        ...distractors.map((text) => ({ text, isCorrect: false })),
      ]);
      const mediaSlug = item.media.kind === 'svg' ? unitSlug : undefined;

      return {
        id,
        type: 'sentence_qa',
        skill: "Sentence Q&A: What's this?",
        targetWord: {
          word: item.word,
          meaning: item.meaning,
          media: item.media,
          unitSlug: mediaSlug,
        },
        visual: { kind: 'media', media: item.media, unitSlug: mediaSlug },
        promptEn: "What's this?",
        promptTh: 'นี่คืออะไรจ๊ะ?',
        options: makeOptions(options, `sp1-q${id}`),
      };
    });
  }

  if (activity === 2) {
    return rng.shuffle(vocab).map((item, idx) => {
      const id = idx + 1;
      const correct = `They're ${item.plural}.`;
      const distractors = rng
        .shuffle(vocab.filter((v) => v.word !== item.word))
        .slice(0, 3)
        .map((v) => `They're ${v.plural}.`);
      const options = rng.shuffle([
        { text: correct, isCorrect: true, word: item.plural, sublabel: item.meaning },
        ...distractors.map((text) => ({ text, isCorrect: false })),
      ]);
      const mediaSlug = item.media.kind === 'svg' ? unitSlug : undefined;

      return {
        id,
        type: 'sentence_qa',
        skill: 'Sentence Q&A: What are these?',
        targetWord: {
          word: item.plural,
          meaning: item.meaning,
          media: item.media,
          unitSlug: mediaSlug,
        },
        visual: { kind: 'repeated', media: item.media, unitSlug: mediaSlug, count: 3 },
        promptEn: 'What are these?',
        promptTh: 'พวกนี้คืออะไรจ๊ะ?',
        options: makeOptions(options, `sp2-q${id}`),
      };
    });
  }

  if (activity === 3) {
    const raw: Array<{ item: (typeof howManyItems)[number]; count: number }> = [];
    for (let i = 0; i < 8; i += 1) {
      const item = howManyItems[i % howManyItems.length];
      if (!item) continue;
      raw.push({ item, count: rng.int(1, 5) });
    }
    return rng.shuffle(raw).map(({ item, count }, idx) => {
      const id = idx + 1;
      const numWord = NUMBER_WORDS[count - 1] ?? 'One';
      const correct = `${numWord} ${count === 1 ? item.word : item.plural}.`;
      const otherCounts = rng.shuffle([1, 2, 3, 4, 5].filter((n) => n !== count)).slice(0, 3);
      const distractors = otherCounts.map((n) => {
        const nw = NUMBER_WORDS[n - 1] ?? 'One';
        return `${nw} ${n === 1 ? item.word : item.plural}.`;
      });
      const options = rng.shuffle([
        { text: correct, isCorrect: true, word: item.plural },
        ...distractors.map((text) => ({ text, isCorrect: false })),
      ]);
      const mediaSlug = item.media.kind === 'svg' ? unitSlug : undefined;

      return {
        id,
        type: 'grammar_midterm',
        skill: 'Grammar: How many',
        targetWord: {
          word: item.plural,
          meaning: item.word,
          media: item.media,
          unitSlug: mediaSlug,
        },
        visual: { kind: 'repeated', media: item.media, unitSlug: mediaSlug, count },
        promptEn: `How many ${item.plural}?`,
        promptTh: 'นับจำนวนรูปภาพแล้วเลือกคำตอบที่ถูกต้อง',
        options: makeOptions(options, `sp3-q${id}`),
      };
    });
  }

  // Activity 4: 6 fill-in-the-blank (3 article + 3 plural)
  const shuffled = rng.shuffle(vocab);
  const questions: Question[] = [];

  for (const item of shuffled.slice(0, 3)) {
    const id = questions.length + 1;
    const mediaSlug = item.media.kind === 'svg' ? unitSlug : undefined;
    const options = rng.shuffle(['a', 'an', 'the', 'some']).map((text) => ({
      text,
      isCorrect: text === item.article,
    }));
    questions.push({
      id,
      type: 'fill_blank',
      skill: 'Grammar: Fill in the blank',
      targetWord: {
        word: item.word,
        meaning: item.meaning,
        media: item.media,
        unitSlug: mediaSlug,
      },
      visual: { kind: 'media', media: item.media, unitSlug: mediaSlug },
      promptEn: `Q: What's this?\nA: It's ___ ${item.word}.`,
      promptTh: 'เติม a หรือ an ให้ถูกต้อง',
      options: makeOptions(options, `sp4-q${id}`),
    });
  }

  for (const item of shuffled.slice(3, 6)) {
    const id = questions.length + 1;
    const mediaSlug = item.media.kind === 'svg' ? unitSlug : undefined;
    const other1 = vocab.find((x) => x.word !== item.word);
    const other2 = vocab.find((x) => x.word !== item.word && x.plural !== other1?.plural);
    const choices = rng.shuffle([
      item.plural,
      item.word,
      other1?.plural ?? 'notebooks',
      other2?.word ?? 'computers',
    ]);
    const options = choices.map((text) => ({
      text,
      isCorrect: text === item.plural,
    }));
    questions.push({
      id,
      type: 'fill_blank',
      skill: 'Grammar: Fill in the blank',
      targetWord: {
        word: item.plural,
        meaning: item.meaning,
        media: item.media,
        unitSlug: mediaSlug,
      },
      visual: { kind: 'repeated', media: item.media, unitSlug: mediaSlug, count: 3 },
      promptEn: "Q: What are these?\nA: They're ___.",
      promptTh: 'เติมคำพหูพจน์ให้ถูกต้อง',
      options: makeOptions(options, `sp4-q${id}`),
    });
  }

  return rng.shuffle(questions).map((q, idx) => ({ ...q, id: idx + 1 }));
}
