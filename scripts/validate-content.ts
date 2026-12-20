import fs from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import {
  DictationFileSchema,
  ExamBlueprintSchema,
  GrammarFileSchema,
  ReviewFileSchema,
  SentencesFileSchema,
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
  const examsDir = path.join(rootDir, 'content', 'exams');

  const errors: string[] = [];
  const seenUnitIds = new Set<string>();
  const seenUnitOrders = new Set<number>();
  const seenRoundIds = new Set<string>();
  const seenExamIds = new Set<string>();

  let unitCount = 0;
  let wordCount = 0;
  let svgCount = 0;
  let dictationRoundCount = 0;
  let examCount = 0;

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
        const svgPath = path.join(imagesDir, word.media.file);
        if (!(await fileExists(svgPath))) {
          errors.push(`${wordsPath}: missing SVG asset "${svgPath}" for word "${word.id}"`);
          continue;
        }
        const svgContent = await fs.readFile(svgPath, 'utf8');
        if (!svgContent.trim().startsWith('<svg')) {
          errors.push(`${svgPath}: does not start with <svg`);
        }
        for (const check of UNSAFE_SVG_PATTERNS) {
          if (check.pattern.test(svgContent)) {
            errors.push(`${svgPath}: contains unsafe ${check.label}`);
          }
        }
      }
    }

    if (await fileExists(imagesDir)) {
      const imageFiles = await fs.readdir(imagesDir);
      for (const file of imageFiles) {
        if (file.endsWith('.svg') && !referencedSvgs.has(file)) {
          errors.push(`${path.join(imagesDir, file)}: orphaned SVG not referenced in words.json`);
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
      if (seenExamIds.has(parsed.data.id)) {
        errors.push(`${examPath}: duplicate exam id "${parsed.data.id}"`);
      }
      seenExamIds.add(parsed.data.id);
    }
  }

  if (errors.length > 0) {
    console.error(
      `Content validation failed with ${errors.length} error(s):\n${errors.join('\n')}`,
    );
    process.exit(1);
  }

  console.log(
    `Content validation passed: ${unitCount} units, ${wordCount} words, ${svgCount} SVGs, ${dictationRoundCount} dictation rounds, ${examCount} exams.`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
