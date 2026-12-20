import { describe, expect, it } from 'vitest';
import {
  GrammarFileSchema,
  ReviewFileSchema,
  SentencesFileSchema,
  UnitMetaSchema,
  WordEntrySchema,
} from '@/content/schemas';

describe('content schemas', () => {
  it('rejects non-command words without label', () => {
    const result = WordEntrySchema.safeParse({
      id: 'pen',
      word: 'Pen',
      meaning: 'ปากกา',
      media: { kind: 'emoji', value: '🖊️' },
    });
    expect(result.success).toBe(false);
  });

  it('allows command words without label', () => {
    const result = WordEntrySchema.safeParse({
      id: 'cmd-listen',
      word: 'Listen.',
      meaning: 'ฟัง',
      type: 'command',
      media: { kind: 'emoji', value: '🎧' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects SVG path traversal filenames', () => {
    const result = WordEntrySchema.safeParse({
      id: 'desk',
      word: 'Desk',
      meaning: 'โต๊ะเรียน',
      label: 'n',
      media: { kind: 'svg', file: '../secret.svg' },
    });
    expect(result.success).toBe(false);
  });

  it('accepts optional bookRef on unit meta and future-proof grammar/sentences/review files', () => {
    expect(
      UnitMetaSchema.safeParse({
        schemaVersion: 1,
        id: 'unit_1',
        slug: 'unit-01-school',
        order: 1,
        term: 1,
        title: 'Unit 1: Things for school',
        code: 'Unit 1',
        titleEn: 'Things for school',
        titleTh: 'สิ่งของในโรงเรียน',
        icon: '✏️',
        accent: 'sage',
        bookRef: { book: "Let's Go 1", unitNumber: 1, pages: [4, 11] },
      }).success,
    ).toBe(true);

    expect(
      GrammarFileSchema.safeParse({
        schemaVersion: 1,
        unitId: 'unit_1',
        patterns: [
          {
            id: 'whats-this',
            pattern: "What's this? / It's a ___.",
            meaningTh: 'นี่คืออะไร? / มันคือ ___',
            examples: [{ en: "What's this? It's a pen.", th: 'นี่คืออะไร? มันคือปากกา' }],
            bookRef: { book: "Let's Go 1", pages: [4, 5] },
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      SentencesFileSchema.safeParse({
        schemaVersion: 1,
        unitId: 'unit_1',
        sentences: [
          {
            id: 's1',
            en: "It's a ruler.",
            th: 'มันคือไม้บรรทัด',
            grammarIds: ['whats-this'],
            wordIds: ['ruler'],
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      ReviewFileSchema.safeParse({
        schemaVersion: 1,
        unitId: 'unit_1',
        sections: [
          {
            id: 'rev-vocab',
            title: 'ทบทวนคำศัพท์',
            kind: 'vocab',
            itemIds: ['pen', 'ruler'],
            questionCount: 5,
          },
        ],
      }).success,
    ).toBe(true);
  });
});
