import { z } from 'zod';

export const BookRefSchema = z.object({
  book: z.string().min(1),
  unitNumber: z.number().int().positive().optional(),
  pages: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  note: z.string().optional(),
});

export const AccentSchema = z.enum(['sage', 'cobalt', 'plum', 'coral', 'marigold']);

export const WordLabelSchema = z.enum(['n', 'v', 'v.i', 'v.t', 'adj', 'phrase', 'prep']);

export const WordMediaSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('svg'),
    file: z.string().regex(/^[a-z0-9-]+\.svg$/, 'SVG filename must be lowercase kebab-case'),
  }),
  z.object({
    kind: z.literal('emoji'),
    value: z.string().min(1),
  }),
]);

export const WordEntrySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'Word id must be lowercase kebab-case'),
    word: z.string().min(1),
    meaning: z.string().min(1),
    label: WordLabelSchema.optional(),
    type: z.enum(['command']).optional(),
    media: WordMediaSchema,
    explanation: z.string().min(1).optional(),
    syllable: z.string().min(1).optional(),
    isColor: z.boolean().optional(),
    isShape: z.boolean().optional(),
    phonicsLetter: z
      .string()
      .regex(/^[A-Z]$/)
      .optional(),
    tags: z.array(z.string().min(1)).optional(),
    bookRef: BookRefSchema.optional(),
  })
  .refine((w) => w.label !== undefined || w.type === 'command', {
    message: 'Non-command words must define label',
  });

export const UnitMetaSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^unit_\d+$/),
  slug: z.string().regex(/^unit-\d{2}-[a-z0-9-]+$/),
  order: z.number().int().positive(),
  term: z.union([z.literal(1), z.literal(2)]),
  title: z.string().min(1),
  code: z.string().min(1),
  titleEn: z.string().min(1),
  titleTh: z.string().min(1),
  icon: z.string().min(1),
  accent: AccentSchema,
  hasSpecial: z.boolean().optional(),
  bookRef: BookRefSchema.optional(),
});

export const WordsFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  words: z.array(WordEntrySchema).min(1),
});

export const DictationRoundSchema = z.object({
  id: z.string().regex(/^r\d+$/),
  term: z.union([z.literal(1), z.literal(2)]),
  label: z.string().min(1),
  words: z.array(z.string().min(1)).min(1),
});

export const DictationFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  rounds: z.array(DictationRoundSchema).min(1),
});

export const GrammarExampleSchema = z.object({
  en: z.string().min(1),
  th: z.string().min(1),
});

export const GrammarPatternSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  pattern: z.string().min(1),
  meaningTh: z.string().min(1),
  examples: z.array(GrammarExampleSchema).min(1),
  notes: z.string().optional(),
  bookRef: BookRefSchema.optional(),
});

export const GrammarFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  patterns: z.array(GrammarPatternSchema).min(1),
});

export const SentenceEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  prompt: z.string().min(1).optional(),
  en: z.string().min(1),
  th: z.string().min(1),
  grammarIds: z.array(z.string().min(1)).optional(),
  wordIds: z.array(z.string().min(1)).optional(),
  bookRef: BookRefSchema.optional(),
});

export const SentencesFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  sentences: z.array(SentenceEntrySchema).min(1),
});

export const ReviewSectionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  kind: z.enum(['vocab', 'grammar', 'sentences', 'mixed']),
  itemIds: z.array(z.string().min(1)).optional(),
  questionCount: z.number().int().positive().optional(),
  bookRef: BookRefSchema.optional(),
});

export const ReviewFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  sections: z.array(ReviewSectionSchema).min(1),
});

export const ExamSectionSchema = z.object({
  type: z.string().min(1),
  source: z.object({
    units: z.array(z.string().min(1)).min(1),
    tags: z.array(z.string().min(1)).optional(),
  }),
  count: z.number().int().positive(),
});

export const ExamBlueprintSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  term: z.union([z.literal(1), z.literal(2)]),
  icon: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  questionCount: z.number().int().positive(),
  bonusStars: z.number().int().nonnegative(),
  theme: z.string().min(1),
  sections: z.array(ExamSectionSchema),
});

export type BookRef = z.infer<typeof BookRefSchema>;
export type Accent = z.infer<typeof AccentSchema>;
export type WordLabel = z.infer<typeof WordLabelSchema>;
export type WordMedia = z.infer<typeof WordMediaSchema>;
export type WordEntry = z.infer<typeof WordEntrySchema>;
export type UnitMeta = z.infer<typeof UnitMetaSchema>;
export type WordsFile = z.infer<typeof WordsFileSchema>;
export type DictationRound = z.infer<typeof DictationRoundSchema>;
export type DictationFile = z.infer<typeof DictationFileSchema>;
export type GrammarFile = z.infer<typeof GrammarFileSchema>;
export type SentencesFile = z.infer<typeof SentencesFileSchema>;
export type ReviewFile = z.infer<typeof ReviewFileSchema>;
export type ExamSection = z.infer<typeof ExamSectionSchema>;
export type ExamBlueprint = z.infer<typeof ExamBlueprintSchema>;
