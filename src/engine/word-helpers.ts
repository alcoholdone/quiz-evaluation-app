import type { WordEntry } from '@/content/schemas';
import type { Rng } from './rng';

export const SHAPE_COLOR_MAP: Readonly<Record<string, string>> = {
  circle: 'red',
  square: 'blue',
  triangle: 'green',
  rectangle: 'yellow',
  star: 'purple',
  heart: 'pink',
  diamond: 'orange',
  oval: 'brown',
};

export const PREPOSITION_WORDS: readonly string[] = ['in', 'on', 'under', 'by'];

export const COLOR_WORDS: readonly string[] = [
  'yellow',
  'blue',
  'red',
  'green',
  'purple',
  'orange',
  'brown',
  'pink',
  'black',
  'white',
];

export const NON_NOUN_WORDS: readonly string[] = [
  'sing',
  'act',
  'listen',
  'look',
  'open',
  'close',
  'fine',
  'great',
  'take out',
  'put away',
  'pick up',
  'draw',
  'play',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  ...COLOR_WORDS,
  'point',
  'find',
  'count',
  'how many',
  'tall',
  'short',
  'young',
  'old',
  'pretty',
  'handsome',
  'say',
  'read',
  'write',
  'ask',
  'answer',
  'big',
  'little',
  'new',
  'long',
  'round',
  'square',
  'ride',
  'throw',
  'catch',
  'sunny',
  'rainy',
  'windy',
  'hungry',
  'thirsty',
  'welcome',
  'want',
  'favorite',
  'wash',
  'eat',
  'drink',
  'brush',
  'hear',
  'see',
  'feed',
  'pet',
  ...PREPOSITION_WORDS,
];

export const CATEGORY_NOUNS: readonly string[] = [
  'color',
  'shape',
  'birthday',
  'year',
  'weather',
  'food',
];

export const PREP_EXPLANATION_TH: Readonly<Record<string, string>> = {
  in: 'in แปลว่า "ใน" (อยู่ข้างใน)',
  on: 'on แปลว่า "บน" (อยู่ข้างบน)',
  under: 'under แปลว่า "ใต้" (อยู่ข้างใต้)',
  by: 'by แปลว่า "ข้างๆ" (อยู่ติดกัน)',
};

export function isPrepositionWord(item: Pick<WordEntry, 'word' | 'label'> | undefined): boolean {
  if (!item) return false;
  return item.label === 'prep' || PREPOSITION_WORDS.includes(item.word.trim().toLowerCase());
}

export function isNounWord(item: Pick<WordEntry, 'word' | 'label' | 'type'> | undefined): boolean {
  if (!item || item.type === 'command') return false;
  if (item.label && item.label !== 'n') return false;
  return !NON_NOUN_WORDS.includes(item.word.trim().toLowerCase());
}

export function isConcreteNoun(
  item: Pick<WordEntry, 'word' | 'label' | 'type'> | undefined,
): boolean {
  if (!isNounWord(item)) return false;
  return !CATEGORY_NOUNS.includes(item?.word.trim().toLowerCase() ?? '');
}

export function isSeparatorChar(ch: string): boolean {
  return ch === ' ' || ch === '-';
}

export function isSpellable(item: Pick<WordEntry, 'word' | 'type'> | undefined): boolean {
  if (!item || item.type === 'command') return false;
  const w = item.word.trim();
  return w.length > 0 && !/[^a-zA-Z]/.test(w);
}

export function articleFor(word: string): 'a' | 'an' {
  const lower = word.trim().toLowerCase();
  if (lower === 'eraser' || /^[aeiou]/i.test(lower)) {
    return 'an';
  }
  return 'a';
}

export interface SentenceQA {
  question: string;
  answer: string;
  thaiQuestion: string;
  thaiAnswer: string;
}

const NOUNS_AN = new Set(['eraser', 'egg', 'orange', 'octopus', 'elephant', 'umbrella']);
const NOUNS_A = new Set([
  'pen',
  'pencil',
  'bag',
  'book',
  'desk',
  'chair',
  'ruler',
  'map',
  'marker',
  'globe',
  'table',
  'board',
  'wastebasket',
  'poster',
  'crayon',
  'ball',
  'bird',
  'peach',
  'notebook',
  'pencil case',
  'banana',
  'cookie',
  'sandwich',
  'pot',
  'top',
  'dot',
  'cat',
  'dog',
  'rabbit',
  'frog',
  'monkey',
  'lion',
  'bear',
  'giraffe',
  'tub',
  'bug',
  'cup',
]);
const NUMBER_WORDS = new Set([
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
]);
const WEATHER_ADJS = new Set(['sunny', 'rainy', 'windy', 'cloudy', 'snowy']);
const FEMALE_FAMILY = new Set(['grandmother', 'mother', 'sister', 'baby sister']);
const MALE_FAMILY = new Set(['grandfather', 'father', 'brother', 'baby brother']);
const OBJECT_ADJS = new Set(['big', 'little', 'new', 'old', 'long', 'short', 'round', 'square']);
const ACTION_VERBS = new Set([
  'ride',
  'throw',
  'catch',
  'draw',
  'point',
  'find',
  'count',
  'say',
  'read',
  'write',
  'ask',
  'answer',
  'pick up',
  'look',
  'wash',
  'eat',
  'drink',
  'brush',
  'hear',
  'see',
  'feed',
  'pet',
]);
const UNCOUNTABLE_FOODS = new Set([
  'soda',
  'milkshake',
  'salad',
  'chicken',
  'fish',
  'pizza',
  'bread',
  'rice',
  'milk',
  'cake',
  'ice cream',
]);

export function getSentenceQA(
  item: Pick<WordEntry, 'word' | 'meaning' | 'label' | 'type'>,
): SentenceQA {
  const word = item.word.trim();
  const wordLower = word.toLowerCase();

  if (item.type === 'command') {
    return {
      question: 'What does the teacher say?',
      answer: item.word,
      thaiQuestion: 'คุณครูพูดว่าอะไร?',
      thaiAnswer: item.meaning,
    };
  }
  if (NOUNS_AN.has(wordLower)) {
    return {
      question: 'What’s this?',
      answer: `It’s an ${wordLower}.`,
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: `มันคือ${item.meaning}`,
    };
  }
  if (NOUNS_A.has(wordLower)) {
    return {
      question: 'What’s this?',
      answer: `It’s a ${wordLower}.`,
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: `มันคือ${item.meaning}`,
    };
  }
  if (wordLower === 'boy') {
    return {
      question: 'Who’s he?',
      answer: 'He’s a boy.',
      thaiQuestion: 'เขาคือใคร?',
      thaiAnswer: 'เขาคือเด็กผู้ชาย',
    };
  }
  if (wordLower === 'partner') {
    return {
      question: 'Who’s this?',
      answer: 'This is my partner.',
      thaiQuestion: 'นี่คือใคร?',
      thaiAnswer: 'นี่คือคู่หูของฉัน',
    };
  }
  if (wordLower === 'friend') {
    return {
      question: 'Who’s this?',
      answer: 'This is my friend.',
      thaiQuestion: 'นี่คือใคร?',
      thaiAnswer: 'นี่คือเพื่อนของฉัน',
    };
  }
  if (
    wordLower === 'play' ||
    wordLower === 'listen' ||
    wordLower === 'sing' ||
    wordLower === 'act'
  ) {
    const thMap: Record<string, string> = {
      play: 'ไปเล่นกันเถอะ',
      listen: 'ไปฟังกันเถอะ',
      sing: 'ไปร้องเพลงกันเถอะ',
      act: 'ไปแสดงท่าทางกันเถอะ',
    };
    return {
      question: 'What should we do now?',
      answer: `Let’s ${wordLower}.`,
      thaiQuestion: 'พวกเราควรทำอะไรตอนนี้?',
      thaiAnswer: thMap[wordLower] ?? item.meaning,
    };
  }
  if (wordLower === 'cd') {
    return {
      question: "What's this?",
      answer: "It's a CD.",
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: 'มันคือแผ่นซีดี',
    };
  }
  if (wordLower === 'video game') {
    return {
      question: "What's this?",
      answer: "It's a video game.",
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: 'มันคือวีดีโอเกม',
    };
  }
  if (NUMBER_WORDS.has(wordLower)) {
    return {
      question: 'How many?',
      answer: word,
      thaiQuestion: 'มีจำนวนเท่าไหร่?',
      thaiAnswer: item.meaning,
    };
  }
  if (wordLower === 'open' || wordLower === 'close') {
    return {
      question: `Please ${wordLower} the book.`,
      answer: `I ${wordLower} the book.`,
      thaiQuestion: `กรุณา${item.meaning}หนังสือ`,
      thaiAnswer: `ฉัน${item.meaning}หนังสือ`,
    };
  }
  if (wordLower === 'take out') {
    return {
      question: 'Please take out your pencil.',
      answer: 'I take out my pencil.',
      thaiQuestion: 'กรุณาหยิบดินสอของคุณออกมา',
      thaiAnswer: 'ฉันหยิบดินสอของฉันออกมา',
    };
  }
  if (wordLower === 'put away') {
    return {
      question: 'Please put away your pencil.',
      answer: 'I put away my pencil.',
      thaiQuestion: 'กรุณาเก็บดินสอของคุณเข้าที่',
      thaiAnswer: 'ฉันเก็บดินสอของฉันเข้าที่',
    };
  }
  if (wordLower === 'fine') {
    return {
      question: 'How are you?',
      answer: 'I’m fine.',
      thaiQuestion: 'คุณสบายดีไหม?',
      thaiAnswer: 'ฉันสบายดี',
    };
  }
  if (wordLower === 'great') {
    return {
      question: 'How are you?',
      answer: 'I’m great.',
      thaiQuestion: 'คุณสบายดีไหม?',
      thaiAnswer: 'ฉันสบายดีมาก',
    };
  }
  if (wordLower === 'hungry') {
    return {
      question: 'How do you feel?',
      answer: "I'm hungry.",
      thaiQuestion: 'คุณรู้สึกอย่างไร?',
      thaiAnswer: 'ฉันหิว',
    };
  }
  if (wordLower === 'thirsty') {
    return {
      question: 'How do you feel?',
      answer: "I'm thirsty.",
      thaiQuestion: 'คุณรู้สึกอย่างไร?',
      thaiAnswer: 'ฉันกระหายน้ำ',
    };
  }
  if (wordLower === 'want') {
    return {
      question: 'What do you want?',
      answer: 'I want an apple.',
      thaiQuestion: 'คุณต้องการอะไร?',
      thaiAnswer: 'ฉันต้องการแอปเปิล',
    };
  }
  if (wordLower === 'favorite') {
    return {
      question: "What's your favorite color?",
      answer: 'My favorite color is red.',
      thaiQuestion: 'สีโปรดของคุณคือสีอะไร?',
      thaiAnswer: 'สีโปรดของฉันคือสีแดง',
    };
  }
  if (wordLower === 'welcome') {
    return {
      question: 'Thank you!',
      answer: "You're welcome.",
      thaiQuestion: 'ขอบคุณ!',
      thaiAnswer: 'ด้วยความยินดี',
    };
  }
  if (UNCOUNTABLE_FOODS.has(wordLower)) {
    return {
      question: 'What do you want?',
      answer: `I want ${wordLower}.`,
      thaiQuestion: 'คุณต้องการอะไร?',
      thaiAnswer: `ฉันต้องการ${item.meaning}`,
    };
  }
  if (wordLower === 'color') {
    return {
      question: 'What’s this?',
      answer: 'It’s a color.',
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: 'มันคือสี',
    };
  }
  if (COLOR_WORDS.includes(wordLower)) {
    return {
      question: 'What color is this?',
      answer: `It’s ${wordLower}.`,
      thaiQuestion: 'นี่คือสีอะไร?',
      thaiAnswer: `มันคือ${item.meaning}`,
    };
  }
  if (WEATHER_ADJS.has(wordLower)) {
    return {
      question: 'How’s the weather?',
      answer: `It’s ${wordLower}.`,
      thaiQuestion: 'สภาพอากาศเป็นอย่างไร?',
      thaiAnswer: `มัน${item.meaning}`,
    };
  }
  if (wordLower === 'weather') {
    return {
      question: 'What’s this?',
      answer: 'It’s the weather.',
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: 'มันคือสภาพอากาศ',
    };
  }
  if (FEMALE_FAMILY.has(wordLower)) {
    return {
      question: 'Who’s she?',
      answer: `She’s my ${wordLower}.`,
      thaiQuestion: 'เธอคือใคร?',
      thaiAnswer: `เธอคือ${item.meaning}ของฉัน`,
    };
  }
  if (MALE_FAMILY.has(wordLower)) {
    return {
      question: 'Who’s he?',
      answer: `He’s my ${wordLower}.`,
      thaiQuestion: 'เขาคือใคร?',
      thaiAnswer: `เขาคือ${item.meaning}ของฉัน`,
    };
  }
  if (wordLower === 'pretty') {
    return {
      question: 'What does she look like?',
      answer: 'She’s pretty.',
      thaiQuestion: 'เธอดูเป็นอย่างไร?',
      thaiAnswer: `เธอ${item.meaning}`,
    };
  }
  if (wordLower === 'handsome') {
    return {
      question: 'What does he look like?',
      answer: 'He’s handsome.',
      thaiQuestion: 'เขาดูเป็นอย่างไร?',
      thaiAnswer: `เขา${item.meaning}`,
    };
  }
  if (wordLower === 'tall' || wordLower === 'young') {
    return {
      question: 'What does he look like?',
      answer: `He’s ${wordLower}.`,
      thaiQuestion: 'เขาดูเป็นอย่างไร?',
      thaiAnswer: `เขา${item.meaning}`,
    };
  }
  if (OBJECT_ADJS.has(wordLower) || item.label === 'adj') {
    return {
      question: 'What does it look like?',
      answer: `It’s ${wordLower}.`,
      thaiQuestion: 'มันมีลักษณะอย่างไร?',
      thaiAnswer: `มัน${item.meaning}`,
    };
  }
  if (ACTION_VERBS.has(wordLower) || (item.label && ['v', 'v.t', 'v.i'].includes(item.label))) {
    return {
      question: 'What can you do?',
      answer: `I can ${wordLower}.`,
      thaiQuestion: 'คุณทำอะไรได้บ้าง?',
      thaiAnswer: `ฉันสามารถ${item.meaning}ได้`,
    };
  }
  if (wordLower === 'how many') {
    return {
      question: 'How do we ask about numbers?',
      answer: 'How many?',
      thaiQuestion: 'ถ้าจะถามจำนวน เราถามว่าอะไร?',
      thaiAnswer: 'มีจำนวนเท่าไหร่?',
    };
  }
  if (wordLower === 'birthday') {
    return {
      question: 'What do we say on a birthday?',
      answer: 'Happy birthday!',
      thaiQuestion: 'วันเกิดเราพูดว่าอะไร?',
      thaiAnswer: 'สุขสันต์วันเกิด!',
    };
  }
  if (wordLower === 'year') {
    return {
      question: 'How old is it?',
      answer: 'It’s one year.',
      thaiQuestion: 'นานกี่ปี?',
      thaiAnswer: 'หนึ่งปี',
    };
  }
  if (wordLower === 'shape') {
    return {
      question: 'What’s this?',
      answer: 'It’s a shape.',
      thaiQuestion: 'นี่คืออะไร?',
      thaiAnswer: 'มันคือรูปร่าง',
    };
  }
  if (wordLower === 'in' || wordLower === 'on' || wordLower === 'under' || wordLower === 'by') {
    const prepMap: Record<string, { landmark: string; th: string }> = {
      in: { landmark: 'box', th: 'มันอยู่ในกล่อง' },
      on: { landmark: 'box', th: 'มันอยู่บนกล่อง' },
      under: { landmark: 'table', th: 'มันอยู่ใต้โต๊ะ' },
      by: { landmark: 'box', th: 'มันอยู่ข้างๆ กล่อง' },
    };
    const info = prepMap[wordLower] ?? { landmark: 'box', th: 'มันอยู่ในกล่อง' };
    return {
      question: 'Where’s the ball?',
      answer: `It’s ${wordLower} the ${info.landmark}.`,
      thaiQuestion: 'ลูกบอลอยู่ที่ไหน?',
      thaiAnswer: info.th,
    };
  }
  const article = articleFor(wordLower);
  return {
    question: 'What’s this?',
    answer: `It’s ${article} ${wordLower}.`,
    thaiQuestion: 'นี่คืออะไร?',
    thaiAnswer: `มันคือ${item.meaning}`,
  };
}

export interface SelectTargetWordsInput {
  words: readonly WordEntry[];
  customWords?: readonly WordEntry[];
  weakWordNames?: readonly string[];
  count: number;
  rng: Rng;
}

/**
 * Selects target words with the same priority as legacy:
 * 1) last 4 words from the unit,
 * 2) up to 30% custom words,
 * 3) up to 30% weak words,
 * 4) random fill from remaining pool.
 */
export function selectTargetWords({
  words,
  customWords = [],
  weakWordNames = [],
  count,
  rng,
}: SelectTargetWordsInput): WordEntry[] {
  const allPool = [...words, ...customWords];
  const weakSet = new Set(weakWordNames);
  const weakWords = allPool.filter((item) => weakSet.has(item.word));

  const targets: WordEntry[] = [];
  const selectedNames = new Set<string>();
  const addIfNew = (item: WordEntry) => {
    if (!selectedNames.has(item.word) && targets.length < count) {
      selectedNames.add(item.word);
      targets.push(item);
    }
  };

  const recentCount = Math.min(4, words.length);
  for (const item of words.slice(-recentCount)) {
    addIfNew(item);
  }

  const maxCustom = Math.min(customWords.length, Math.floor(count * 0.3));
  for (const item of rng.shuffle(customWords).slice(0, maxCustom)) {
    addIfNew(item);
  }

  const maxWeak = Math.min(weakWords.length, Math.floor(count * 0.3));
  for (const item of rng.shuffle(weakWords).slice(0, maxWeak)) {
    addIfNew(item);
  }

  for (const item of rng.shuffle(allPool)) {
    if (targets.length >= count) break;
    addIfNew(item);
  }

  return rng.shuffle(targets).slice(0, count);
}
