import fs from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import {
  DictationFileSchema,
  ExamBlueprintSchema,
  GrammarFileSchema,
  PrepositionScenariosFileSchema,
  ReviewFileSchema,
  SentencesFileSchema,
  SpecialPracticeFileSchema,
  TermDictationPackSchema,
  UnitMetaSchema,
  WordsFileSchema,
} from '../src/content/schemas';

const UNSAFE_SVG_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /<script\b/i, label: '<script> tag' },
  { pattern: /\bon[a-z]+\s*=/i, label: 'inline event handler attribute' },
  { pattern: /javascript:/i, label: 'javascript: URL' },
  { pattern: /<foreignObject\b/i, label: '<foreignObject> tag' },
];

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readJsonFile(filePath: string): Promise<unknown> {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw) as unknown;
}

function formatZodError(filePath: string, error: z.ZodError): string {
  const issues = error.issues
    .map((issue) => `  - ${issue.path.join('.') || '<root>'}: ${issue.message}`)
    .join('\n');
  return `${filePath}:\n${issues}`;
}

async function checkSvgFile(svgPath: string, errors: string[]): Promise<boolean> {
  if (!(await fileExists(svgPath))) {
    errors.push(`Missing SVG asset: ${svgPath}`);
    return false;
  }
  const svgContent = await fs.readFile(svgPath, 'utf8');
  if (!svgContent.trim().startsWith('<svg')) {
    errors.push(`${svgPath}: does not start with <svg`);
    return false;
  }
  for (const check of UNSAFE_SVG_PATTERNS) {
    if (check.pattern.test(svgContent)) {
      errors.push(`${svgPath}: contains unsafe ${check.label}`);
      return false;
    }
  }
  return true;
}

async function validateOptionalFile(
  filePath: string,
  schema: z.ZodType,
  expectedUnitId: string,
  errors: string[],
): Promise<boolean> {
  if (!(await fileExists(filePath))) {
    return false;
  }
  const data = await readJsonFile(filePath);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    errors.push(formatZodError(filePath, parsed.error));
    return false;
  }
  const unitId = (parsed.data as { unitId?: string }).unitId;
  if (unitId !== expectedUnitId) {
    errors.push(`${filePath}: unitId "${unitId}" does not match unit.json id "${expectedUnitId}"`);
  }
  return true;
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const unitsDir = path.join(rootDir, 'content', 'units');
  const scenariosDir = path.join(rootDir, 'content', 'scenarios');
  const examsDir = path.join(rootDir, 'content', 'exams');
  const dictationPacksDir = path.join(rootDir, 'content', 'dictation-packs');

  const errors: string[] = [];
  const seenUnitIds = new Set<string>();
  const seenUnitOrders = new Set<number>();
  const seenRoundIds = new Set<string>();
  const seenExamIds = new Set<string>();
  const seenPackIds = new Set<string>();
  const wordsByUnit = new Map<string, Set<string>>();

  let unitCount = 0;
  let wordCount = 0;
  let svgCount = 0;
  let dictationRoundCount = 0;
  let dictationPackCount = 0;
  let scenarioCount = 0;
  let examCount = 0;
  let unitExamCount = 0;

  const unitEntries = (await fs.readdir(unitsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const dirEntry of unitEntries) {
    const dirName = dirEntry.name;
    const unitDir = path.join(unitsDir, dirName);
    const metaPath = path.join(unitDir, 'unit.json');
    const wordsPath = path.join(unitDir, 'words.json');

    if (!(await fileExists(metaPath))) {
      errors.push(`${unitDir}: missing unit.json`);
      continue;
    }
    if (!(await fileExists(wordsPath))) {
      errors.push(`${unitDir}: missing words.json`);
      continue;
    }

    const metaParsed = UnitMetaSchema.safeParse(await readJsonFile(metaPath));
    if (!metaParsed.success) {
      errors.push(formatZodError(metaPath, metaParsed.error));
      continue;
    }
    const meta = metaParsed.data;
    unitCount += 1;

    if (meta.slug !== dirName) {
      errors.push(`${metaPath}: slug "${meta.slug}" does not match directory name "${dirName}"`);
    }
    if (seenUnitIds.has(meta.id)) {
      errors.push(`${metaPath}: duplicate unit id "${meta.id}"`);
    }
    seenUnitIds.add(meta.id);

    if (seenUnitOrders.has(meta.order)) {
      errors.push(`${metaPath}: duplicate unit order ${meta.order}`);
    }
    seenUnitOrders.add(meta.order);

    const wordsParsed = WordsFileSchema.safeParse(await readJsonFile(wordsPath));
    if (!wordsParsed.success) {
      errors.push(formatZodError(wordsPath, wordsParsed.error));
      continue;
    }
    const wordsFile = wordsParsed.data;

    if (wordsFile.unitId !== meta.id) {
      errors.push(
        `${wordsPath}: unitId "${wordsFile.unitId}" does not match unit.json id "${meta.id}"`,
      );
    }

    const seenWordIds = new Set<string>();
    const seenWordPairs = new Set<string>();
    const lowerWords = new Set<string>();
    const referencedSvgs = new Set<string>();
    const imagesDir = path.join(unitDir, 'images');

    for (const word of wordsFile.words) {
      wordCount += 1;
      if (seenWordIds.has(word.id)) {
        errors.push(`${wordsPath}: duplicate word id "${word.id}"`);
      }
      seenWordIds.add(word.id);

      const pairKey = `${word.word.trim().toLowerCase()}::${word.type ?? 'vocab'}`;
      if (seenWordPairs.has(pairKey)) {
        errors.push(`${wordsPath}: duplicate word/type pair "${pairKey}"`);
      }
      seenWordPairs.add(pairKey);
      lowerWords.add(word.word.trim().toLowerCase());

      if (word.media.kind === 'svg') {
        svgCount += 1;
        referencedSvgs.add(word.media.file);
        await checkSvgFile(path.join(imagesDir, word.media.file), errors);
      }
    }
    wordsByUnit.set(meta.id, lowerWords);

    const specialPath = path.join(unitDir, 'special.json');
    if (await fileExists(specialPath)) {
      const spParsed = SpecialPracticeFileSchema.safeParse(await readJsonFile(specialPath));
      if (!spParsed.success) {
        errors.push(formatZodError(specialPath, spParsed.error));
      } else {
        if (spParsed.data.unitId !== meta.id) {
          errors.push(
            `${specialPath}: unitId "${spParsed.data.unitId}" does not match unit.json id "${meta.id}"`,
          );
        }
        for (const item of [...spParsed.data.vocabulary, ...spParsed.data.howManyItems]) {
          if (item.media.kind === 'svg') {
            referencedSvgs.add(item.media.file);
            await checkSvgFile(path.join(imagesDir, item.media.file), errors);
          }
        }
      }
    }

    if (await fileExists(imagesDir)) {
      const imageFiles = await fs.readdir(imagesDir);
      for (const file of imageFiles) {
        if (file.endsWith('.svg') && !referencedSvgs.has(file)) {
          errors.push(
            `${path.join(imagesDir, file)}: orphaned SVG not referenced in words/special`,
          );
        }
      }
    }

    const dictationPath = path.join(unitDir, 'dictation.json');
    if (await fileExists(dictationPath)) {
      const dictParsed = DictationFileSchema.safeParse(await readJsonFile(dictationPath));
      if (!dictParsed.success) {
        errors.push(formatZodError(dictationPath, dictParsed.error));
      } else {
        const dictFile = dictParsed.data;
        if (dictFile.unitId !== meta.id) {
          errors.push(
            `${dictationPath}: unitId "${dictFile.unitId}" does not match unit.json id "${meta.id}"`,
          );
        }
        for (const round of dictFile.rounds) {
          dictationRoundCount += 1;
          if (seenRoundIds.has(round.id)) {
            errors.push(`${dictationPath}: duplicate dictation round id "${round.id}"`);
          }
          seenRoundIds.add(round.id);

          for (const w of round.words) {
            if (!lowerWords.has(w.trim().toLowerCase())) {
              errors.push(
                `${dictationPath}: round "${round.id}" references missing word "${w}" in ${meta.id}`,
              );
            }
          }
        }
      }
    }

    await validateOptionalFile(
      path.join(unitDir, 'grammar.json'),
      GrammarFileSchema,
      meta.id,
      errors,
    );
    await validateOptionalFile(
      path.join(unitDir, 'sentences.json'),
      SentencesFileSchema,
      meta.id,
      errors,
    );
    await validateOptionalFile(
      path.join(unitDir, 'review.json'),
      ReviewFileSchema,
      meta.id,
      errors,
    );

    const unitExamPath = path.join(unitDir, 'exam.json');
    if (await fileExists(unitExamPath)) {
      const parsed = ExamBlueprintSchema.safeParse(await readJsonFile(unitExamPath));
      if (!parsed.success) {
        errors.push(formatZodError(unitExamPath, parsed.error));
      } else {
        unitExamCount += 1;
        const exam = parsed.data;
        if (exam.scope !== 'unit') {
          errors.push(`${unitExamPath}: unit exam must declare scope "unit"`);
        }
        if (exam.unitId !== meta.id) {
          errors.push(
            `${unitExamPath}: unitId "${exam.unitId}" does not match unit.json id "${meta.id}"`,
          );
        }
        if (seenExamIds.has(exam.id)) {
          errors.push(`${unitExamPath}: duplicate exam id "${exam.id}"`);
        }
        seenExamIds.add(exam.id);
        if (exam.sections.length > 0) {
          const total = exam.sections.reduce((sum, s) => sum + s.count, 0);
          if (total !== exam.questionCount) {
            errors.push(
              `${unitExamPath}: section counts sum to ${total}, expected questionCount ${exam.questionCount}`,
            );
          }
        }
      }
    }
  }

  const prepPath = path.join(scenariosDir, 'prepositions.json');
  if (await fileExists(prepPath)) {
    const prepParsed = PrepositionScenariosFileSchema.safeParse(await readJsonFile(prepPath));
    if (!prepParsed.success) {
      errors.push(formatZodError(prepPath, prepParsed.error));
    } else {
      const imagesDir = path.join(scenariosDir, 'images');
      const referenced = new Set<string>();
      const seenKeys = new Set<string>();
      for (const s of prepParsed.data.scenarios) {
        scenarioCount += 1;
        if (seenKeys.has(s.key)) {
          errors.push(`${prepPath}: duplicate scenario key "${s.key}"`);
        }
        seenKeys.add(s.key);
        referenced.add(s.svgFile);
        await checkSvgFile(path.join(imagesDir, s.svgFile), errors);
      }
      if (await fileExists(imagesDir)) {
        const files = await fs.readdir(imagesDir);
        for (const f of files) {
          if (f.endsWith('.svg') && !referenced.has(f)) {
            errors.push(`${path.join(imagesDir, f)}: orphaned scenario SVG`);
          }
        }
      }
    }
  }

  if (await fileExists(examsDir)) {
    const examFiles = (await fs.readdir(examsDir))
      .filter((f) => f.endsWith('.json'))
      .sort((a, b) => a.localeCompare(b));

    for (const file of examFiles) {
      const examPath = path.join(examsDir, file);
      const parsed = ExamBlueprintSchema.safeParse(await readJsonFile(examPath));
      if (!parsed.success) {
        errors.push(formatZodError(examPath, parsed.error));
        continue;
      }
      examCount += 1;
      const exam = parsed.data;
      if (seenExamIds.has(exam.id)) {
        errors.push(`${examPath}: duplicate exam id "${exam.id}"`);
      }
      seenExamIds.add(exam.id);

      if (exam.sections.length > 0) {
        const total = exam.sections.reduce((sum, s) => sum + s.count, 0);
        if (total !== exam.questionCount) {
          errors.push(
            `${examPath}: section counts sum to ${total}, expected questionCount ${exam.questionCount}`,
          );
        }
      }
    }
  }

  if (await fileExists(dictationPacksDir)) {
    const packFiles = (await fs.readdir(dictationPacksDir))
      .filter((f) => f.endsWith('.json'))
      .sort((a, b) => a.localeCompare(b));

    for (const file of packFiles) {
      const packPath = path.join(dictationPacksDir, file);
      const parsed = TermDictationPackSchema.safeParse(await readJsonFile(packPath));
      if (!parsed.success) {
        errors.push(formatZodError(packPath, parsed.error));
        continue;
      }
      dictationPackCount += 1;
      const pack = parsed.data;
      if (seenPackIds.has(pack.id)) {
        errors.push(`${packPath}: duplicate dictation pack id "${pack.id}"`);
      }
      seenPackIds.add(pack.id);
      for (const ref of pack.words) {
        const unitWords = wordsByUnit.get(ref.unitId);
        if (!unitWords) {
          errors.push(`${packPath}: unknown unitId "${ref.unitId}"`);
        } else if (!unitWords.has(ref.word.trim().toLowerCase())) {
          errors.push(`${packPath}: word "${ref.word}" not found in ${ref.unitId}/words.json`);
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(
      `Content validation failed with ${errors.length} error(s):\n${errors.join('\n')}`,
    );
    process.exit(1);
  }

  console.log(
    `Content validation passed: ${unitCount} units, ${wordCount} words, ${svgCount} word SVGs, ${dictationRoundCount} dictation rounds, ${dictationPackCount} dictation packs, ${scenarioCount} scenarios, ${unitExamCount} unit exams, ${examCount} term exams.`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
