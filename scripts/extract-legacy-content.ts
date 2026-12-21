import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { optimize } from 'svgo';
import {
  type DictationFile,
  DictationFileSchema,
  type PrepositionScenariosFile,
  PrepositionScenariosFileSchema,
  type SpecialPracticeFile,
  SpecialPracticeFileSchema,
  type UnitMeta,
  UnitMetaSchema,
  type WordEntry,
  type WordsFile,
  WordsFileSchema,
} from '../src/content/schemas';

interface LegacyWord {
  word: string;
  meaning: string;
  image: string;
  explanation?: string;
  syllable?: string;
  label?: string;
  type?: string;
  isColor?: boolean;
  isShape?: boolean;
  phonicsLetter?: string;
}

interface LegacySpecialVocab {
  word: string;
  plural: string;
  article: 'a' | 'an';
  image: string;
  meaning: string;
}

interface LegacySpecialHowMany {
  word: string;
  plural: string;
  image: string;
}

interface LegacyUnit {
  id: string;
  term: 1 | 2;
  title: string;
  words: LegacyWord[];
  specialPractice?: {
    enabled: boolean;
    vocabulary: LegacySpecialVocab[];
    howManyItems: LegacySpecialHowMany[];
  };
}

interface LegacyUnitMeta {
  icon: string;
  code: string;
  titleEn: string;
  titleTh: string;
  accent: 'sage' | 'cobalt' | 'plum' | 'coral' | 'marigold';
  hasSpecial?: boolean;
}

const UNIT_SLUG_MAP: Record<string, { slug: string; order: number }> = {
  unit_1: { slug: 'unit-01-school', order: 1 },
  unit_2: { slug: 'unit-02-colors', order: 2 },
  unit_3: { slug: 'unit-03-friends', order: 3 },
  unit_4: { slug: 'unit-04-family', order: 4 },
  unit_5: { slug: 'unit-05-toys', order: 5 },
  unit_6: { slug: 'unit-06-outdoors', order: 6 },
};

function toWordId(word: string, type?: string): string {
  const baseSlug = word
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!baseSlug) {
    throw new Error(`Cannot derive slug for word: "${word}"`);
  }
  return type === 'command' ? `cmd-${baseSlug}` : baseSlug;
}

function optimizeSvg(rawSvg: string, sourceLabel: string): string {
  const trimmed = rawSvg.trim();
  const withXmlns = trimmed.includes('xmlns=')
    ? trimmed
    : trimmed.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');

  const result = optimize(withXmlns, {
    multipass: true,
    plugins: [
      'preset-default',
      'removeScripts',
      {
        name: 'removeAttrs',
        params: {
          attrs: ['class', '^on.*'],
        },
      },
    ],
  });

  if (!result.data.trim().startsWith('<svg')) {
    throw new Error(`SVGO produced invalid output for ${sourceLabel}`);
  }
  return `${result.data.trim()}\n`;
}

async function writeJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

interface RawPrepScenario {
  key: string;
  prep: 'in' | 'on' | 'under' | 'by';
  subject: string;
  landmark: string;
  question: string;
  thaiQuestion: string;
  thaiAnswer: string;
  svg: string;
}

async function extractPrepositionScenarios(rootDir: string, contentDir: string): Promise<number> {
  const quizGenPath = path.join(rootDir, 'legacy/src/features/quiz-generator.js');
  const source = await fs.readFile(quizGenPath, 'utf8');
  const match = source.match(/const PREPOSITION_SCENARIOS = (\[[\s\S]*?\n\]);/);
  if (!match?.[1]) {
    throw new Error(
      'Could not locate PREPOSITION_SCENARIOS in legacy/src/features/quiz-generator.js',
    );
  }

  // Evaluate pure array literal from trusted repo legacy file
  const rawScenarios = new Function(`return (${match[1]});`)() as RawPrepScenario[];
  const scenariosDir = path.join(contentDir, 'scenarios');
  const imagesDir = path.join(scenariosDir, 'images');
  await fs.mkdir(imagesDir, { recursive: true });

  const scenarios: PrepositionScenariosFile['scenarios'] = [];
  for (const s of rawScenarios) {
    const svgFile = `prep-${s.key}.svg`;
    const optimized = optimizeSvg(s.svg, `scenario/${s.key}`);
    await fs.writeFile(path.join(imagesDir, svgFile), optimized, 'utf8');
    scenarios.push({
      key: s.key,
      prep: s.prep,
      subject: s.subject,
      landmark: s.landmark,
      question: s.question,
      thaiQuestion: s.thaiQuestion,
      thaiAnswer: s.thaiAnswer,
      svgFile,
    });
  }

  const fileData: PrepositionScenariosFile = {
    schemaVersion: 1,
    scenarios,
  };
  PrepositionScenariosFileSchema.parse(fileData);
  await writeJson(path.join(scenariosDir, 'prepositions.json'), fileData);
  return scenarios.length;
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const contentDir = path.join(rootDir, 'content');
  const unitsModulePath = pathToFileURL(path.join(rootDir, 'legacy/src/data/units.js')).href;
  const dictationModulePath = pathToFileURL(
    path.join(rootDir, 'legacy/src/data/dictation-rounds.js'),
  ).href;

  const unitsMod = (await import(unitsModulePath)) as {
    VOCAB_UNITS: LegacyUnit[];
    UNIT_META: Record<string, LegacyUnitMeta>;
  };

  const dictationMod = (await import(dictationModulePath)) as {
    DICTATION_ROUNDS: Record<string, string[]>;
    DICTATION_ROUND_TERM: Record<string, 1 | 2>;
    DICTATION_ROUND_LABELS: Record<string, string>;
    DICTATION_ROUND_UNIT_MAP: Record<string, string>;
  };

  const roundsByUnit = new Map<string, DictationFile['rounds']>();
  for (const [roundId, words] of Object.entries(dictationMod.DICTATION_ROUNDS)) {
    const unitId = dictationMod.DICTATION_ROUND_UNIT_MAP[roundId];
    const term = dictationMod.DICTATION_ROUND_TERM[roundId];
    const label = dictationMod.DICTATION_ROUND_LABELS[roundId];
    if (!unitId || !term || !label) {
      throw new Error(`Incomplete dictation metadata for round ${roundId}`);
    }
    const existing = roundsByUnit.get(unitId) ?? [];
    existing.push({ id: roundId, term, label, words: [...words] });
    roundsByUnit.set(unitId, existing);
  }

  // Clean only extracted directories so declarative content/exams/*.json are preserved
  await fs.rm(path.join(contentDir, 'units'), { recursive: true, force: true });
  await fs.rm(path.join(contentDir, 'scenarios'), { recursive: true, force: true });

  let totalWords = 0;
  let totalSvgs = 0;
  let totalEmojis = 0;
  let totalDictationFiles = 0;
  let totalSpecialFiles = 0;

  for (const legacyUnit of unitsMod.VOCAB_UNITS) {
    const mapping = UNIT_SLUG_MAP[legacyUnit.id];
    const legacyMeta = unitsMod.UNIT_META[legacyUnit.id];
    if (!mapping || !legacyMeta) {
      throw new Error(`Missing mapping or meta for unit ${legacyUnit.id}`);
    }

    const unitDir = path.join(contentDir, 'units', mapping.slug);
    const imagesDir = path.join(unitDir, 'images');

    const unitMeta: UnitMeta = {
      schemaVersion: 1,
      id: legacyUnit.id,
      slug: mapping.slug,
      order: mapping.order,
      term: legacyUnit.term,
      title: legacyUnit.title,
      code: legacyMeta.code,
      titleEn: legacyMeta.titleEn,
      titleTh: legacyMeta.titleTh,
      icon: legacyMeta.icon,
      accent: legacyMeta.accent,
      ...(legacyMeta.hasSpecial !== undefined ? { hasSpecial: legacyMeta.hasSpecial } : {}),
    };
    UnitMetaSchema.parse(unitMeta);
    await writeJson(path.join(unitDir, 'unit.json'), unitMeta);

    const words: WordEntry[] = [];
    for (const legacyWord of legacyUnit.words) {
      const id = toWordId(legacyWord.word, legacyWord.type);
      const isSvg = legacyWord.image.trim().startsWith('<svg');

      let media: WordEntry['media'];
      if (isSvg) {
        const fileName = `${id}.svg`;
        const optimized = optimizeSvg(legacyWord.image, `${legacyUnit.id}/${id}`);
        await fs.mkdir(imagesDir, { recursive: true });
        await fs.writeFile(path.join(imagesDir, fileName), optimized, 'utf8');
        media = { kind: 'svg', file: fileName };
        totalSvgs += 1;
      } else {
        media = { kind: 'emoji', value: legacyWord.image };
        totalEmojis += 1;
      }

      const entry: Record<string, unknown> = {
        id,
        word: legacyWord.word,
        meaning: legacyWord.meaning,
        media,
      };
      if (legacyWord.label !== undefined) entry.label = legacyWord.label;
      if (legacyWord.type !== undefined) entry.type = legacyWord.type;
      if (legacyWord.explanation !== undefined) entry.explanation = legacyWord.explanation;
      if (legacyWord.syllable !== undefined) entry.syllable = legacyWord.syllable;
      if (legacyWord.isColor !== undefined) entry.isColor = legacyWord.isColor;
      if (legacyWord.isShape !== undefined) entry.isShape = legacyWord.isShape;
      if (legacyWord.phonicsLetter !== undefined) entry.phonicsLetter = legacyWord.phonicsLetter;

      words.push(entry as WordEntry);
      totalWords += 1;
    }

    const wordsFile: WordsFile = {
      schemaVersion: 1,
      unitId: legacyUnit.id,
      words,
    };
    WordsFileSchema.parse(wordsFile);
    await writeJson(path.join(unitDir, 'words.json'), wordsFile);

    const rounds = roundsByUnit.get(legacyUnit.id);
    if (rounds && rounds.length > 0) {
      const dictationFile: DictationFile = {
        schemaVersion: 1,
        unitId: legacyUnit.id,
        rounds,
      };
      DictationFileSchema.parse(dictationFile);
      await writeJson(path.join(unitDir, 'dictation.json'), dictationFile);
      totalDictationFiles += 1;
    }

    if (legacyUnit.specialPractice) {
      const sp = legacyUnit.specialPractice;
      const vocabulary: SpecialPracticeFile['vocabulary'] = [];
      for (const item of sp.vocabulary) {
        const id = toWordId(item.word);
        let media: WordEntry['media'];
        if (item.image.trim().startsWith('<svg')) {
          const fileName = `sp-${id}.svg`;
          const optimized = optimizeSvg(item.image, `${legacyUnit.id}/special/${id}`);
          await fs.mkdir(imagesDir, { recursive: true });
          await fs.writeFile(path.join(imagesDir, fileName), optimized, 'utf8');
          media = { kind: 'svg', file: fileName };
        } else {
          media = { kind: 'emoji', value: item.image };
        }
        vocabulary.push({
          id,
          word: item.word,
          plural: item.plural,
          article: item.article,
          meaning: item.meaning,
          media,
        });
      }

      const howManyItems: SpecialPracticeFile['howManyItems'] = sp.howManyItems.map((item) => ({
        word: item.word,
        plural: item.plural,
        media: { kind: 'emoji', value: item.image },
      }));

      const specialFile: SpecialPracticeFile = {
        schemaVersion: 1,
        unitId: legacyUnit.id,
        enabled: sp.enabled,
        vocabulary,
        howManyItems,
      };
      SpecialPracticeFileSchema.parse(specialFile);
      await writeJson(path.join(unitDir, 'special.json'), specialFile);
      totalSpecialFiles += 1;
    }
  }

  const scenarioCount = await extractPrepositionScenarios(rootDir, contentDir);

  console.log(
    `Extracted ${unitsMod.VOCAB_UNITS.length} units, ${totalWords} words (${totalSvgs} word SVGs, ${totalEmojis} emojis), ${totalDictationFiles} dictation files, ${totalSpecialFiles} special files, ${scenarioCount} preposition scenarios.`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
