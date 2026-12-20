import type {
  DictationFile,
  ExamBlueprint,
  GrammarFile,
  PrepositionScenariosFile,
  ReviewFile,
  SentencesFile,
  SpecialPracticeFile,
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

const unitsSorted: readonly UnitMeta[] = Object.values(unitMetaModules).sort(
  (a, b) => a.order - b.order,
);

const unitsById = new Map<string, UnitMeta>(unitsSorted.map((u) => [u.id, u]));

let cachedExams: readonly ExamBlueprint[] | null = null;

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

export async function loadAllExams(): Promise<readonly ExamBlueprint[]> {
  if (cachedExams) return cachedExams;
  const loaded = await Promise.all(Object.values(examLoaders).map((loader) => loader()));
  cachedExams = loaded.sort((a, b) => a.term - b.term || a.id.localeCompare(b.id));
  return cachedExams;
}

export async function loadExamBlueprint(examId: string): Promise<ExamBlueprint | undefined> {
  const exams = await loadAllExams();
  return exams.find((exam) => exam.id === examId);
}
