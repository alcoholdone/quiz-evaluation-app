import { describe, expect, it } from 'vitest';
import type { WordEntry } from '@/content/schemas';
import {
  articleFor,
  createRng,
  getSentenceQA,
  isConcreteNoun,
  isPrepositionWord,
  isSpellable,
  selectTargetWords,
} from '@/engine';

function word(overrides: Partial<WordEntry> & Pick<WordEntry, 'word' | 'meaning'>): WordEntry {
  return {
    id: overrides.word.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'w',
    label: 'n',
    media: { kind: 'emoji', value: '📘' },
    ...overrides,
  };
}

describe('word-helpers', () => {
  it('classifies concrete nouns, category nouns, prepositions, commands, and spellability', () => {
    expect(isConcreteNoun(word({ word: 'Pen', meaning: 'ปากกา' }))).toBe(true);
    expect(isConcreteNoun(word({ word: 'Color', meaning: 'สี' }))).toBe(false);
    expect(isConcreteNoun(word({ word: 'Weather', meaning: 'อากาศ' }))).toBe(false);
    expect(isPrepositionWord(word({ word: 'Under', meaning: 'ใต้', label: 'prep' }))).toBe(true);
    expect(isConcreteNoun(word({ word: 'Under', meaning: 'ใต้', label: 'prep' }))).toBe(false);
    expect(
      isConcreteNoun(word({ word: 'Listen.', meaning: 'ฟัง', label: undefined, type: 'command' })),
    ).toBe(false);

    expect(isSpellable(word({ word: 'Wastebasket', meaning: 'ถังขยะ' }))).toBe(true);
    expect(isSpellable(word({ word: 'Pencil case', meaning: 'กล่องดินสอ' }))).toBe(false);
    expect(isSpellable(word({ word: 'Yo-yo', meaning: 'โยโย่' }))).toBe(false);
    expect(
      isSpellable(
        word({ word: 'Open your book.', meaning: 'เปิด', label: undefined, type: 'command' }),
      ),
    ).toBe(false);
  });

  it('chooses correct a/an article and sentence Q&A', () => {
    expect(articleFor('eraser')).toBe('an');
    expect(articleFor('old')).toBe('an');
    expect(articleFor('pen')).toBe('a');
    expect(getSentenceQA(word({ word: 'Eraser', meaning: 'ยางลบ' })).answer).toBe(
      'It’s an eraser.',
    );
    expect(getSentenceQA(word({ word: 'Under', meaning: 'ใต้', label: 'prep' })).answer).toBe(
      'It’s under the table.',
    );
    expect(getSentenceQA(word({ word: 'Sunny', meaning: 'แดดออก', label: 'adj' })).question).toBe(
      'How’s the weather?',
    );
  });

  it('prioritizes recent 4, custom words, and weak words in selectTargetWords', () => {
    const words = Array.from({ length: 12 }, (_, i) =>
      word({ word: `W${i + 1}`, meaning: `ความหมาย ${i + 1}` }),
    );
    const custom = [word({ word: 'Custom1', meaning: 'คำเพิ่ม' })];
    const selected = selectTargetWords({
      words,
      customWords: custom,
      weakWordNames: ['W1', 'W2'],
      count: 10,
      rng: createRng(1),
    });
    const names = new Set(selected.map((w) => w.word));
    expect(selected).toHaveLength(10);
    for (const recent of ['W9', 'W10', 'W11', 'W12']) {
      expect(names.has(recent)).toBe(true);
    }
    expect(names.has('Custom1')).toBe(true);
    expect(names.has('W1')).toBe(true);
    expect(names.has('W2')).toBe(true);
  });
});
