import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DictationFileSchema,
  ExamBlueprintSchema,
  GrammarFileSchema,
  PrepositionScenariosFileSchema,
  SentencesFileSchema,
  SpecialPracticeFileSchema,
  UnitMetaSchema,
  WordsFileSchema,
} from '@/content/schemas';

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
  specialPractice?: {
    enabled: boolean;
    vocabulary: Array<{
      word: string;
      plural: string;
      article: 'a' | 'an';
      meaning: string;
      image: string;
    }>;
    howManyItems: Array<{ word: string; plural: string; image: string }>;
  };
}

interface LegacyUnitMeta {
  icon: string;
  code: string;
  titleEn: string;
  titleTh: string;
  accent: string;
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

const rootDir = process.cwd();

async function loadLegacyData() {
  const unitsMod = (await import(
    pathToFileURL(path.join(rootDir, 'legacy/src/data/units.js')).href
  )) as {
    VOCAB_UNITS: LegacyUnit[];
    UNIT_META: Record<string, LegacyUnitMeta>;
    EXAM_PREP_CATALOG: LegacyExam[];
  };

  const dictationMod = (await import(
    pathToFileURL(path.join(rootDir, 'legacy/src/data/dictation-rounds.js')).href
  )) as {
    DICTATION_ROUNDS: Record<string, string[]>;
    DICTATION_ROUND_TERM: Record<string, 1 | 2>;
    DICTATION_ROUND_LABELS: Record<string, string>;
    DICTATION_ROUND_UNIT_MAP: Record<string, string>;
  };

  return { unitsMod, dictationMod };
}

async function loadExtractedContent() {
  const unitsDir = path.join(rootDir, 'content', 'units');
  const examsDir = path.join(rootDir, 'content', 'exams');

  const unitDirs = (await fs.readdir(unitsDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const units = [];
  const dictationByRound = new Map<
    string,
    { unitId: string; term: 1 | 2; label: string; words: string[] }
  >();

  for (const dir of unitDirs) {
    const unitPath = path.join(unitsDir, dir.name);
    const meta = UnitMetaSchema.parse(
      JSON.parse(await fs.readFile(path.join(unitPath, 'unit.json'), 'utf8')),
    );
    const wordsFile = WordsFileSchema.parse(
      JSON.parse(await fs.readFile(path.join(unitPath, 'words.json'), 'utf8')),
    );

    const dictPath = path.join(unitPath, 'dictation.json');
    try {
      const rawDict = await fs.readFile(dictPath, 'utf8');
      const dictFile = DictationFileSchema.parse(JSON.parse(rawDict));
      for (const round of dictFile.rounds) {
        dictationByRound.set(round.id, {
          unitId: dictFile.unitId,
          term: round.term,
          label: round.label,
          words: round.words,
        });
      }
    } catch {
      // dictation.json is optional per unit
    }

    units.push({ dir: dir.name, meta, wordsFile });
  }

  const examFiles = (await fs.readdir(examsDir))
    .filter((f) => f.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b));

  const exams = [];
  for (const file of examFiles) {
    exams.push(
      ExamBlueprintSchema.parse(JSON.parse(await fs.readFile(path.join(examsDir, file), 'utf8'))),
    );
  }
  for (const dir of unitDirs) {
    const unitExamPath = path.join(unitsDir, dir.name, 'exam.json');
    try {
      const raw = await fs.readFile(unitExamPath, 'utf8');
      exams.push(ExamBlueprintSchema.parse(JSON.parse(raw)));
    } catch {
      // exam.json is optional per unit
    }
  }

  return { units, dictationByRound, exams };
}

describe('content extraction parity with legacy data', () => {
  it('matches all 6 legacy units (non-command words 1-to-1) plus Units 7 & 8 (200 total words)', async () => {
    const { unitsMod } = await loadLegacyData();
    const { units } = await loadExtractedContent();

    expect(units).toHaveLength(8);
    expect(unitsMod.VOCAB_UNITS).toHaveLength(6);

    let legacyNonCmdWords = 0;
    let totalSvgs = 0;
    let legacyEmojis = 0;

    for (const legacyUnit of unitsMod.VOCAB_UNITS) {
      const legacyMeta = unitsMod.UNIT_META[legacyUnit.id];
      const extracted = units.find((u) => u.meta.id === legacyUnit.id);
      expect(extracted, `Missing extracted unit ${legacyUnit.id}`).toBeDefined();
      if (!extracted || !legacyMeta) continue;

      expect(extracted.meta.term).toBe(legacyUnit.term);
      expect(extracted.meta.title).toBe(legacyUnit.title);
      expect(extracted.meta.code).toBe(legacyMeta.code);
      expect(extracted.meta.titleEn).toBe(legacyMeta.titleEn);
      expect(extracted.meta.titleTh).toBe(legacyMeta.titleTh);
      expect(extracted.meta.icon).toBe(legacyMeta.icon);
      expect(extracted.meta.accent).toBe(legacyMeta.accent);
      expect(extracted.meta.hasSpecial).toBe(legacyMeta.hasSpecial);

      // Command sentences and phrases moved out of words.json into sentences.json
      const nonCmdLegacyWords = legacyUnit.words.filter(
        (w) => w.type !== 'command' && w.label !== 'phrase',
      );
      expect(extracted.wordsFile.words).toHaveLength(nonCmdLegacyWords.length);

      for (let i = 0; i < nonCmdLegacyWords.length; i += 1) {
        const lw = nonCmdLegacyWords[i];
        const ew = extracted.wordsFile.words[i];
        expect(ew).toBeDefined();
        if (!lw || !ew) continue;

        legacyNonCmdWords += 1;
        expect(ew.word).toBe(lw.word);
        expect(ew.meaning).toBe(lw.meaning);
        expect(ew.label).toBe(lw.label);
        expect(ew.type).toBe(lw.type);
        expect(ew.explanation).toBe(lw.explanation);
        expect(ew.syllable).toBe(lw.syllable);
        expect(ew.isColor).toBe(lw.isColor);
        expect(ew.isShape).toBe(lw.isShape);
        expect(ew.phonicsLetter).toBe(lw.phonicsLetter);

        const isLegacySvg = lw.image.trim().startsWith('<svg');
        if (isLegacySvg) {
          totalSvgs += 1;
          expect(ew.media.kind).toBe('svg');
          if (ew.media.kind === 'svg') {
            const svgPath = path.join(
              rootDir,
              'content',
              'units',
              extracted.dir,
              'images',
              ew.media.file,
            );
            const svg = await fs.readFile(svgPath, 'utf8');
            expect(svg.trim().startsWith('<svg')).toBe(true);
            expect(svg).toMatch(/viewBox=/);
            expect(svg).not.toMatch(/<script\b/i);
            expect(svg).not.toMatch(/\bon[a-z]+\s*=/i);
            expect(svg).not.toMatch(/javascript:/i);
            expect(svg).not.toMatch(/<foreignObject\b/i);
          }
        } else {
          legacyEmojis += 1;
          expect(ew.media).toEqual({ kind: 'emoji', value: lw.image });
        }
      }
    }

    expect(legacyNonCmdWords).toBe(150);
    expect(totalSvgs).toBe(90);
    expect(legacyEmojis).toBe(60);

    const unit7 = units.find((u) => u.meta.id === 'unit_7');
    const unit8 = units.find((u) => u.meta.id === 'unit_8');
    expect(unit7?.wordsFile.words).toHaveLength(28);
    expect(unit8?.wordsFile.words).toHaveLength(21);

    const totalAllWords = units.reduce((sum, u) => sum + u.wordsFile.words.length, 0);
    expect(totalAllWords).toBe(199);

    // Every unit must have valid grammar.json, sentences.json, and exam.json (dictation.json is optional per unit)
    for (const u of units) {
      const unitPath = path.join(rootDir, 'content', 'units', u.dir);
      const grammar = GrammarFileSchema.parse(
        JSON.parse(await fs.readFile(path.join(unitPath, 'grammar.json'), 'utf8')),
      );
      expect(grammar.unitId).toBe(u.meta.id);
      const sentences = SentencesFileSchema.parse(
        JSON.parse(await fs.readFile(path.join(unitPath, 'sentences.json'), 'utf8')),
      );
      expect(sentences.unitId).toBe(u.meta.id);
      if (u.meta.order <= 6) {
        const dictation = DictationFileSchema.parse(
          JSON.parse(await fs.readFile(path.join(unitPath, 'dictation.json'), 'utf8')),
        );
        expect(dictation.unitId).toBe(u.meta.id);
      }
      const exam = ExamBlueprintSchema.parse(
        JSON.parse(await fs.readFile(path.join(unitPath, 'exam.json'), 'utf8')),
      );
      expect(exam.unitId).toBe(u.meta.id);
    }
  });

  it('matches all 7 legacy dictation rounds 1-to-1 and includes v2 r8', async () => {
    const { dictationMod } = await loadLegacyData();
    const { dictationByRound } = await loadExtractedContent();

    const legacyRoundIds = Object.keys(dictationMod.DICTATION_ROUNDS).sort();
    expect(legacyRoundIds).toHaveLength(7);

    for (const roundId of legacyRoundIds) {
      expect(dictationByRound.get(roundId)).toEqual({
        unitId: dictationMod.DICTATION_ROUND_UNIT_MAP[roundId],
        term: dictationMod.DICTATION_ROUND_TERM[roundId],
        label: dictationMod.DICTATION_ROUND_LABELS[roundId],
        words: dictationMod.DICTATION_ROUNDS[roundId],
      });
    }
    // New v2 Unit 4 round added cleanly alongside legacy r1-r7
    expect(dictationByRound.has('r8')).toBe(true);
    expect(dictationByRound.has('r9')).toBe(false);
    expect(dictationByRound.has('r10')).toBe(false);
  });

  it('preserves all 3 legacy exam catalog entries across unit & term exams', async () => {
    const { unitsMod } = await loadLegacyData();
    const { exams } = await loadExtractedContent();

    expect(exams.length).toBeGreaterThanOrEqual(3);
    for (const legacyExam of unitsMod.EXAM_PREP_CATALOG) {
      const extracted = exams.find((e) => e.id === legacyExam.id);
      expect(extracted, `Missing exam ${legacyExam.id}`).toBeDefined();
      expect(extracted?.term).toBe(legacyExam.term);
      expect(extracted?.icon).toBe(legacyExam.icon);
      expect(extracted?.title).toBe(legacyExam.title);
      if (legacyExam.id === 'unit5_exam') {
        expect(extracted?.subtitle).toBe('Toys + How old + Adjectives + Phonics Ee');
        expect(extracted?.questionCount).toBe(15);
        expect(extracted?.bonusStars).toBe(15);
      } else {
        expect(extracted?.subtitle).toBe(legacyExam.subtitle);
        expect(extracted?.questionCount).toBe(legacyExam.count);
        expect(extracted?.bonusStars).toBe(legacyExam.bonusStars);
      }
      expect(extracted?.theme).toBe(legacyExam.theme);
      const sectionSum = extracted?.sections.reduce((s, sec) => s + sec.count, 0) ?? 0;
      expect(sectionSum).toBe(extracted?.questionCount);
    }
  });

  it('matches Unit 3 special.json and all 8 preposition scenarios', async () => {
    const { unitsMod } = await loadLegacyData();
    const legacyU3 = unitsMod.VOCAB_UNITS.find((u) => u.id === 'unit_3')?.specialPractice;
    expect(legacyU3).toBeDefined();

    const sp = SpecialPracticeFileSchema.parse(
      JSON.parse(
        await fs.readFile(path.join(rootDir, 'content/units/unit-03-friends/special.json'), 'utf8'),
      ),
    );
    expect(sp.vocabulary).toHaveLength(legacyU3?.vocabulary.length ?? 0);
    expect(sp.vocabulary).toHaveLength(7);
    expect(sp.howManyItems).toHaveLength(legacyU3?.howManyItems.length ?? 0);
    expect(sp.howManyItems).toHaveLength(5);

    const prep = PrepositionScenariosFileSchema.parse(
      JSON.parse(
        await fs.readFile(path.join(rootDir, 'content/scenarios/prepositions.json'), 'utf8'),
      ),
    );
    expect(prep.scenarios).toHaveLength(8);
    for (const s of prep.scenarios) {
      const svg = await fs.readFile(
        path.join(rootDir, 'content/scenarios/images', s.svgFile),
        'utf8',
      );
      expect(svg.trim().startsWith('<svg')).toBe(true);
      expect(svg).toMatch(/viewBox=/);
    }
  });
});
