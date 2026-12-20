import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { optimize } from 'svgo';
import {
  type DictationFile,
  DictationFileSchema,
  type ExamBlueprint,
  ExamBlueprintSchema,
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

interface LegacyUnit {
  id: string;
  term: 1 | 2;
  title: string;
  words: LegacyWord[];
}

interface LegacyUnitMeta {
  icon: string;
  code: string;
  titleEn: string;
  titleTh: string;
  accent: 'sage' | 'cobalt' | 'plum' | 'coral' | 'marigold';
  hasSpecial?: boolean;
}

interface LegacyExam {
  id: string;
  term: 1 | 2;
  icon: string;
  title: string;
  subtitle: string;
  count: number;
  bonusStars: number;
  theme: string;
}

const UNIT_SLUG_MAP: Record<string, { slug: string; order: number }> = {
  unit_1: { slug: 'unit-01-school', order: 1 },
  unit_2: { slug: 'unit-02-colors', order: 2 },
  unit_3: { slug: 'unit-03-friends', order: 3 },
  unit_4: { slug: 'unit-04-family', order: 4 },
  unit_5: { slug: 'unit-05-toys', order: 5 },
  unit_6: { slug: 'unit-06-outdoors', order: 6 },
};

const EXAM_FILE_MAP: Record<string, string> = {
  midterm_prep: 'midterm-t1.json',
  final_exam_prep: 'final-t1.json',
  unit5_exam: 'unit5-t2.json',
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
    EXAM_PREP_CATALOG: LegacyExam[];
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

  // Clean content/ before writing so reruns stay deterministic
  await fs.rm(contentDir, { recursive: true, force: true });

  let totalWords = 0;
  let totalSvgs = 0;
  let totalEmojis = 0;
  let totalDictationFiles = 0;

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
  }

  for (const legacyExam of unitsMod.EXAM_PREP_CATALOG) {
    const fileName = EXAM_FILE_MAP[legacyExam.id] ?? `${legacyExam.id}.json`;
    const exam: ExamBlueprint = {
      schemaVersion: 1,
      id: legacyExam.id,
      term: legacyExam.term,
      icon: legacyExam.icon,
      title: legacyExam.title,
      subtitle: legacyExam.subtitle,
      questionCount: legacyExam.count,
      bonusStars: legacyExam.bonusStars,
      theme: legacyExam.theme,
      sections: [],
    };
    ExamBlueprintSchema.parse(exam);
    await writeJson(path.join(contentDir, 'exams', fileName), exam);
  }

  console.log(
    `Extracted ${unitsMod.VOCAB_UNITS.length} units, ${totalWords} words (${totalSvgs} SVGs, ${totalEmojis} emojis), ${totalDictationFiles} dictation files, ${unitsMod.EXAM_PREP_CATALOG.length} exams.`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
