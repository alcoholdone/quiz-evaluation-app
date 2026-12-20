import type {
  DictationFile,
  ExamBlueprint,
  GrammarFile,
  PrepositionScenariosFile,
  ReviewFile,
  SentencesFile,
  SpecialPracticeFile,
  TermDictationPack,
  UnitMeta,
  WordsFile,
} from './schemas';

const unitMetaModules = import.meta.glob<UnitMeta>('/content/units/*/unit.json', {
  eager: true,
  import: 'default',
});

const wordsLoaders = import.meta.glob<WordsFile>('/content/units/*/words.json', {
  eager: false,
  import: 'default',
});

const dictationLoaders = import.meta.glob<DictationFile>('/content/units/*/dictation.json', {
  eager: false,
  import: 'default',
});

const specialLoaders = import.meta.glob<SpecialPracticeFile>('/content/units/*/special.json', {
  eager: false,
  import: 'default',
});

const grammarLoaders = import.meta.glob<GrammarFile>('/content/units/*/grammar.json', {
  eager: false,
  import: 'default',
});

const sentencesLoaders = import.meta.glob<SentencesFile>('/content/units/*/sentences.json', {
  eager: false,
  import: 'default',
});

const reviewLoaders = import.meta.glob<ReviewFile>('/content/units/*/review.json', {
  eager: false,
  import: 'default',
});

const svgAssetUrls = import.meta.glob<string>('/content/units/*/images/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const scenarioDataLoaders = import.meta.glob<PrepositionScenariosFile>(
  '/content/scenarios/prepositions.json',
  {
    eager: false,
    import: 'default',
  },
);

const scenarioSvgUrls = import.meta.glob<string>('/content/scenarios/images/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const examLoaders = import.meta.glob<ExamBlueprint>('/content/exams/*.json', {
  eager: false,
  import: 'default',
});

const unitExamLoaders = import.meta.glob<ExamBlueprint>('/content/units/*/exam.json', {
  eager: false,
  import: 'default',
});

const termDictationLoaders = import.meta.glob<TermDictationPack>(
  '/content/dictation-packs/*.json',
  {
    eager: false,
    import: 'default',
  },
);

const unitsSorted: readonly UnitMeta[] = Object.values(unitMetaModules).sort(
  (a, b) => a.order - b.order,
);

const unitsById = new Map<string, UnitMeta>(unitsSorted.map((u) => [u.id, u]));

let cachedTermExams: readonly ExamBlueprint[] | null = null;
let cachedUnitExams: readonly ExamBlueprint[] | null = null;
let cachedAllExams: readonly ExamBlueprint[] | null = null;
let cachedTermDictationPacks: readonly TermDictationPack[] | null = null;

function examKindRank(kind?: string): number {
  if (kind === 'midterm') return 0;
  if (kind === 'final') return 1;
  return 2;
}

function resolveUnitSlug(unitId: string): string | undefined {
  return unitsById.get(unitId)?.slug;
}

export function listUnits(): readonly UnitMeta[] {
  return unitsSorted;
}

export function getUnitMeta(unitId: string): UnitMeta | undefined {
  return unitsById.get(unitId);
}

export async function loadUnitWords(unitId: string): Promise<WordsFile> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    throw new Error(`Unknown unit id: ${unitId}`);
  }
  const loader = wordsLoaders[`/content/units/${slug}/words.json`];
  if (!loader) {
    throw new Error(`Missing words.json for unit: ${unitId} (${slug})`);
  }
  return loader();
}

export async function loadUnitDictation(unitId: string): Promise<DictationFile | null> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    return null;
  }
  const loader = dictationLoaders[`/content/units/${slug}/dictation.json`];
  return loader ? loader() : null;
}

export async function loadUnitSpecial(unitId: string): Promise<SpecialPracticeFile | null> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    return null;
  }
  const loader = specialLoaders[`/content/units/${slug}/special.json`];
  return loader ? loader() : null;
}

export async function loadUnitGrammar(unitId: string): Promise<GrammarFile | null> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    return null;
  }
  const loader = grammarLoaders[`/content/units/${slug}/grammar.json`];
  return loader ? loader() : null;
}

export async function loadUnitSentences(unitId: string): Promise<SentencesFile | null> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    return null;
  }
  const loader = sentencesLoaders[`/content/units/${slug}/sentences.json`];
  return loader ? loader() : null;
}

export async function loadUnitReview(unitId: string): Promise<ReviewFile | null> {
  const slug = resolveUnitSlug(unitId);
  if (!slug) {
    return null;
  }
  const loader = reviewLoaders[`/content/units/${slug}/review.json`];
  return loader ? loader() : null;
}

export function getWordSvgUrl(unitSlug: string, file: string): string | undefined {
  return svgAssetUrls[`/content/units/${unitSlug}/images/${file}`];
}

export async function loadPrepositionScenarios(): Promise<PrepositionScenariosFile> {
  const loader = scenarioDataLoaders['/content/scenarios/prepositions.json'];
  if (!loader) {
    throw new Error('Missing content/scenarios/prepositions.json');
  }
  return loader();
}

export function getScenarioSvgUrl(file: string): string | undefined {
  return scenarioSvgUrls[`/content/scenarios/images/${file}`];
}

export async function loadTermExams(): Promise<readonly ExamBlueprint[]> {
  if (cachedTermExams) return cachedTermExams;
  const loaded = await Promise.all(Object.values(examLoaders).map((loader) => loader()));
  cachedTermExams = loaded.sort(
    (a, b) =>
      a.term - b.term ||
      examKindRank(a.examKind) - examKindRank(b.examKind) ||
      a.id.localeCompare(b.id),
  );
  return cachedTermExams;
}

export async function loadUnitExams(): Promise<readonly ExamBlueprint[]> {
  if (cachedUnitExams) return cachedUnitExams;
  const loaded = await Promise.all(Object.values(unitExamLoaders).map((loader) => loader()));
  cachedUnitExams = loaded.sort((a, b) => {
    const orderA = a.unitId ? (unitsById.get(a.unitId)?.order ?? 999) : 999;
    const orderB = b.unitId ? (unitsById.get(b.unitId)?.order ?? 999) : 999;
    return orderA - orderB || a.id.localeCompare(b.id);
  });
  return cachedUnitExams;
}

export async function loadAllExams(): Promise<readonly ExamBlueprint[]> {
  if (cachedAllExams) return cachedAllExams;
  const [termExams, unitExams] = await Promise.all([loadTermExams(), loadUnitExams()]);
  cachedAllExams = [...termExams, ...unitExams];
  return cachedAllExams;
}

export async function loadExamBlueprint(examId: string): Promise<ExamBlueprint | undefined> {
  const exams = await loadAllExams();
  return exams.find((exam) => exam.id === examId);
}

export async function loadTermDictationPacks(): Promise<readonly TermDictationPack[]> {
  if (cachedTermDictationPacks) return cachedTermDictationPacks;
  const loaded = await Promise.all(Object.values(termDictationLoaders).map((loader) => loader()));
  cachedTermDictationPacks = loaded.sort(
    (a, b) =>
      a.term - b.term || examKindRank(a.kind) - examKindRank(b.kind) || a.id.localeCompare(b.id),
  );
  return cachedTermDictationPacks;
}
