import { z } from 'zod';

export const BookRefSchema = z.object({
  book: z.string().min(1),
  unitNumber: z.number().int().positive().optional(),
  pages: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  note: z.string().optional(),
});

export const AccentSchema = z.enum(['sage', 'cobalt', 'plum', 'coral', 'marigold']);

export const WordLabelSchema = z.enum(['n', 'v', 'v.i', 'v.t', 'adj', 'phrase', 'prep']);

export const TraitKeySchema = z.enum([
  'big',
  'little',
  'new',
  'old',
  'long',
  'short',
  'round',
  'square',
]);

export const PrepositionSchema = z.enum(['in', 'on', 'under', 'by']);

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

export const PrepositionScenarioSchema = z.object({
  key: z.string().regex(/^[a-z0-9-]+$/),
  prep: PrepositionSchema,
  subject: z.string().min(1),
  landmark: z.string().min(1),
  question: z.string().min(1),
  thaiQuestion: z.string().min(1),
  thaiAnswer: z.string().min(1),
  svgFile: z.string().regex(/^[a-z0-9-]+\.svg$/),
});

export const PrepositionScenariosFileSchema = z.object({
  schemaVersion: z.literal(1),
  scenarios: z.array(PrepositionScenarioSchema).min(1),
});

export const SpecialPracticeVocabSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  word: z.string().min(1),
  plural: z.string().min(1),
  article: z.enum(['a', 'an']),
  meaning: z.string().min(1),
  media: WordMediaSchema,
});

export const SpecialPracticeHowManySchema = z.object({
  word: z.string().min(1),
  plural: z.string().min(1),
  media: WordMediaSchema,
});

export const SpecialPracticeFileSchema = z.object({
  schemaVersion: z.literal(1),
  unitId: z.string().regex(/^unit_\d+$/),
  enabled: z.boolean(),
  vocabulary: z.array(SpecialPracticeVocabSchema).min(1),
  howManyItems: z.array(SpecialPracticeHowManySchema).min(1),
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

const InlineMediaItemSchema = z.object({
  word: z.string().min(1),
  meaning: z.string().min(1),
  media: WordMediaSchema,
  explanation: z.string().min(1).optional(),
});

const VocabMixTypeSchema = z.enum(['audio', 'visual_word', 'thai_image', 'spelling_scrambled']);

export const ExamSectionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('vocab-mix'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    includeWords: z.array(z.string().min(1)).optional(),
    excludeWords: z.array(z.string().min(1)).optional(),
    types: z.array(VocabMixTypeSchema).min(1),
    skillOverride: z.string().min(1).optional(),
    trackUsedKey: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('phonics-from-units'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    letters: z.array(z.string().regex(/^[A-Z]$/)).min(1),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('phonics-curated'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    sets: z
      .array(
        z.object({
          letter: z.string().regex(/^[A-Z]$/),
          targets: z.array(InlineMediaItemSchema).min(1),
          distractors: z.array(InlineMediaItemSchema).min(3),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('static-mcq'),
    count: z.number().int().positive(),
    skill: z.string().min(1),
    items: z
      .array(
        z.object({
          targetWord: InlineMediaItemSchema,
          promptEn: z.string().min(1),
          promptTh: z.string().min(1),
          options: z
            .array(
              z.object({
                text: z.string().min(1),
                isCorrect: z.boolean(),
                meaning: z.string().optional(),
              }),
            )
            .min(2),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('color-qa'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('shape-color-qa'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('yes-no-noun'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    expectYes: z.boolean(),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('article-whats-this'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('singular-plural'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    unitSlugForSvg: z.string().min(1).optional(),
    items: z
      .array(
        z.object({
          sg: z.string().min(1),
          pl: z.string().min(1),
          meaning: z.string().min(1),
          media: WordMediaSchema,
        }),
      )
      .min(4),
  }),
  z.object({
    kind: z.literal('whats-this-items'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    unitSlugForSvg: z.string().min(1).optional(),
    items: z
      .array(
        z.object({
          word: z.string().min(1),
          meaning: z.string().min(1),
          media: WordMediaSchema,
        }),
      )
      .min(2),
  }),
  z.object({
    kind: z.literal('what-are-these-items'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    unitSlugForSvg: z.string().min(1).optional(),
    items: z
      .array(
        z.object({
          sg: z.string().min(1),
          pl: z.string().min(1),
          meaning: z.string().min(1),
          media: WordMediaSchema,
        }),
      )
      .min(2),
  }),
  z.object({
    kind: z.literal('how-many-visual'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    unitSlugForSvg: z.string().min(1).optional(),
    countRange: z.tuple([z.number().int().min(1), z.number().int().max(5)]).optional(),
    items: z
      .array(
        z.object({
          sg: z.string().min(1),
          pl: z.string().min(1),
          meaning: z.string().min(1),
          media: WordMediaSchema,
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('family-whos'),
    count: z.number().int().positive(),
    skill: z.string().min(1).optional(),
    members: z
      .array(
        z.object({
          word: z.string().min(1),
          meaning: z.string().min(1),
          gender: z.enum(['he', 'she']),
          media: WordMediaSchema,
        }),
      )
      .min(4),
  }),
  z.object({
    kind: z.literal('person-yes-no'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
    scenarios: z
      .array(
        z.object({
          imgWordKey: z.string().min(1),
          adjective: z.string().min(1),
          person: z.enum(['he', 'she']),
          isYes: z.boolean(),
          thaiAdj: z.string().min(1),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('opposites-mcq'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    distractorPool: z.array(z.string().min(1)).min(3),
    avoidUsedKey: z.string().min(1).optional(),
    skill: z.string().min(1).optional(),
    pairs: z
      .array(
        z.object({
          a: z.string().min(1),
          aTh: z.string().min(1),
          b: z.string().min(1),
          bTh: z.string().min(1),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('article-adj-noun'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    articleMode: z.enum(['an', 'a']),
    prompts: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
    items: z
      .array(
        z.object({
          adj: TraitKeySchema,
          noun: z.string().min(1),
          thai: z.string().min(1),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('describe-object-qa'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
    coreScenarios: z
      .array(
        z.object({
          adj: TraitKeySchema,
          opp: TraitKeySchema,
          noun: z.string().min(1),
          altNoun: z.string().min(1),
          thai: z.string().min(1),
          fallbackEmoji: z.string().min(1),
        }),
      )
      .min(1),
    extraScenarios: z.array(
      z.object({
        adj: TraitKeySchema,
        opp: TraitKeySchema,
        noun: z.string().min(1),
        altNoun: z.string().min(1),
        thai: z.string().min(1),
        fallbackEmoji: z.string().min(1),
      }),
    ),
  }),
  z.object({
    kind: z.literal('preposition-scenarios'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    skill: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('unit-sentence-qa'),
    count: z.number().int().positive(),
    units: z.array(z.string().min(1)).min(1),
    includeWords: z.array(z.string().min(1)).optional(),
    excludeWords: z.array(z.string().min(1)).optional(),
    skill: z.string().min(1).optional(),
  }),
]);

export const ExamBlueprintSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  term: z.union([z.literal(1), z.literal(2)]),
  scope: z.enum(['unit', 'term']).optional(),
  examKind: z.enum(['unit', 'midterm', 'final']).optional(),
  unitId: z
    .string()
    .regex(/^unit_\d+$/)
    .optional(),
  icon: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  questionCount: z.number().int().positive(),
  bonusStars: z.number().int().nonnegative(),
  theme: z.string().min(1),
  sections: z.array(ExamSectionSchema),
});

export const TermDictationPackSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9_-]+$/),
  term: z.union([z.literal(1), z.literal(2)]),
  kind: z.enum(['midterm', 'final']),
  label: z.string().min(1),
  subtitle: z.string().min(1),
  unitIds: z.array(z.string().regex(/^unit_\d+$/)).min(1),
  words: z
    .array(
      z.object({
        unitId: z.string().regex(/^unit_\d+$/),
        word: z.string().min(1),
      }),
    )
    .min(1),
});

export type BookRef = z.infer<typeof BookRefSchema>;
export type Accent = z.infer<typeof AccentSchema>;
export type WordLabel = z.infer<typeof WordLabelSchema>;
export type TraitKey = z.infer<typeof TraitKeySchema>;
export type Preposition = z.infer<typeof PrepositionSchema>;
export type WordMedia = z.infer<typeof WordMediaSchema>;
export type WordEntry = z.infer<typeof WordEntrySchema>;
export type UnitMeta = z.infer<typeof UnitMetaSchema>;
export type WordsFile = z.infer<typeof WordsFileSchema>;
export type DictationRound = z.infer<typeof DictationRoundSchema>;
export type DictationFile = z.infer<typeof DictationFileSchema>;
export type PrepositionScenario = z.infer<typeof PrepositionScenarioSchema>;
export type PrepositionScenariosFile = z.infer<typeof PrepositionScenariosFileSchema>;
export type SpecialPracticeVocab = z.infer<typeof SpecialPracticeVocabSchema>;
export type SpecialPracticeHowMany = z.infer<typeof SpecialPracticeHowManySchema>;
export type SpecialPracticeFile = z.infer<typeof SpecialPracticeFileSchema>;
export type GrammarFile = z.infer<typeof GrammarFileSchema>;
export type SentencesFile = z.infer<typeof SentencesFileSchema>;
export type ReviewFile = z.infer<typeof ReviewFileSchema>;
export type ExamSection = z.infer<typeof ExamSectionSchema>;
export type ExamBlueprint = z.infer<typeof ExamBlueprintSchema>;
export type TermDictationPack = z.infer<typeof TermDictationPackSchema>;
