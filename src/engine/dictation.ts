import type { DictationRound, WordEntry } from '@/content/schemas';
import type { Rng } from './rng';
import { isSeparatorChar } from './word-helpers';

export interface DictationSlot {
  index: number;
  expected: string;
  isSeparator: boolean;
}

export interface DictationItem {
  word: WordEntry;
  unitSlug: string;
  slots: DictationSlot[];
}

export interface DictationLetterFeedback {
  char: string;
  expected: string;
  status: 'correct' | 'wrong' | 'missing' | 'separator';
}

export interface DictationCheckResult {
  isCorrect: boolean;
  normalizedExpected: string;
  normalizedInput: string;
  letterFeedback: DictationLetterFeedback[];
}

export function normalizeDictationText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildDictationSlots(word: string): DictationSlot[] {
  return word.split('').map((ch, index) => ({
    index,
    expected: ch,
    isSeparator: isSeparatorChar(ch),
  }));
}

export interface CreateDictationSessionInput {
  round: DictationRound;
  unitWords: readonly WordEntry[];
  unitSlug: string;
  rng?: Rng;
}

export function createDictationSession({
  round,
  unitWords,
  unitSlug,
  rng,
}: CreateDictationSessionInput): DictationItem[] {
  const wordMap = new Map<string, WordEntry>(
    unitWords.map((w) => [w.word.trim().toLowerCase(), w]),
  );

  const items: DictationItem[] = [];
  for (const name of round.words) {
    const entry = wordMap.get(name.trim().toLowerCase());
    if (!entry) {
      throw new Error(`Dictation round "${round.id}" references missing word "${name}"`);
    }
    items.push({
      word: entry,
      unitSlug,
      slots: buildDictationSlots(entry.word),
    });
  }

  return rng ? rng.shuffle(items) : items;
}

export interface CrossUnitDictationWord {
  word: WordEntry;
  unitSlug: string;
}

export interface CreateCrossUnitDictationSessionInput {
  entries: readonly CrossUnitDictationWord[];
  limit?: number;
  rng?: Rng;
}

export function createCrossUnitDictationSession({
  entries,
  limit,
  rng,
}: CreateCrossUnitDictationSessionInput): DictationItem[] {
  const mapped: DictationItem[] = entries.map((entry) => ({
    word: entry.word,
    unitSlug: entry.unitSlug,
    slots: buildDictationSlots(entry.word.word),
  }));

  const ordered = rng ? rng.shuffle(mapped) : mapped;
  if (limit !== undefined && limit > 0 && limit < ordered.length) {
    return ordered.slice(0, limit);
  }
  return ordered;
}

export function checkDictationAnswer(targetWord: string, input: string): DictationCheckResult {
  const normalizedExpected = normalizeDictationText(targetWord);
  const normalizedInput = normalizeDictationText(input);
  const isCorrect = normalizedInput === normalizedExpected;

  const letterFeedback: DictationLetterFeedback[] = [];
  for (let i = 0; i < normalizedExpected.length; i += 1) {
    const expected = normalizedExpected[i] ?? '';
    const char = normalizedInput[i] ?? '';
    if (isSeparatorChar(expected)) {
      letterFeedback.push({ char: expected, expected, status: 'separator' });
    } else if (!char) {
      letterFeedback.push({ char: '', expected, status: 'missing' });
    } else if (char === expected) {
      letterFeedback.push({ char, expected, status: 'correct' });
    } else {
      letterFeedback.push({ char, expected, status: 'wrong' });
    }
  }

  return {
    isCorrect,
    normalizedExpected,
    normalizedInput,
    letterFeedback,
  };
}
