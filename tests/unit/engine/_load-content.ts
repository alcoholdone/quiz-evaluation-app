import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type DictationFile,
  DictationFileSchema,
  type ExamBlueprint,
  ExamBlueprintSchema,
  PrepositionScenariosFileSchema,
  type SpecialPracticeFile,
  SpecialPracticeFileSchema,
  UnitMetaSchema,
  WordsFileSchema,
} from '@/content/schemas';
import type { EngineDataContext, UnitDataBundle } from '@/engine';

const rootDir = process.cwd();

export async function loadTestContent(): Promise<{
  ctx: EngineDataContext;
  exams: Record<string, ExamBlueprint>;
  dictationByUnit: Record<string, DictationFile>;
  specialByUnit: Record<string, SpecialPracticeFile>;
}> {
  const unitsDir = path.join(rootDir, 'content', 'units');
  const unitDirs = (await fs.readdir(unitsDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const units: Record<string, UnitDataBundle> = {};
  const dictationByUnit: Record<string, DictationFile> = {};
  const specialByUnit: Record<string, SpecialPracticeFile> = {};

  for (const dir of unitDirs) {
    const unitPath = path.join(unitsDir, dir.name);
    const meta = UnitMetaSchema.parse(
      JSON.parse(await fs.readFile(path.join(unitPath, 'unit.json'), 'utf8')),
    );
    const wordsFile = WordsFileSchema.parse(
      JSON.parse(await fs.readFile(path.join(unitPath, 'words.json'), 'utf8')),
    );
    units[meta.id] = { meta, words: wordsFile.words };

    try {
      const raw = await fs.readFile(path.join(unitPath, 'dictation.json'), 'utf8');
      dictationByUnit[meta.id] = DictationFileSchema.parse(JSON.parse(raw));
    } catch {
      // optional
    }

    try {
      const raw = await fs.readFile(path.join(unitPath, 'special.json'), 'utf8');
      specialByUnit[meta.id] = SpecialPracticeFileSchema.parse(JSON.parse(raw));
    } catch {
      // optional
    }
  }

  const prepFile = PrepositionScenariosFileSchema.parse(
    JSON.parse(
      await fs.readFile(path.join(rootDir, 'content/scenarios/prepositions.json'), 'utf8'),
    ),
  );

  const examsDir = path.join(rootDir, 'content', 'exams');
  const exams: Record<string, ExamBlueprint> = {};
  for (const file of await fs.readdir(examsDir)) {
    if (!file.endsWith('.json')) continue;
    const blueprint = ExamBlueprintSchema.parse(
      JSON.parse(await fs.readFile(path.join(examsDir, file), 'utf8')),
    );
    exams[blueprint.id] = blueprint;
  }
  for (const dir of unitDirs) {
    try {
      const raw = await fs.readFile(path.join(unitsDir, dir.name, 'exam.json'), 'utf8');
      const blueprint = ExamBlueprintSchema.parse(JSON.parse(raw));
      exams[blueprint.id] = blueprint;
    } catch {
      // optional
    }
  }

  return {
    ctx: { units, prepositionScenarios: prepFile.scenarios },
    exams,
    dictationByUnit,
    specialByUnit,
  };
}
