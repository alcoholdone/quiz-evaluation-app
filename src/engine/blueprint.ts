import type { ExamBlueprint, ExamSection, WordEntry, WordMedia } from '@/content/schemas';
import {
  buildPrepositionQuestion,
  buildSentenceQAQuestion,
  buildVocabQuestion,
  makeOptions,
  type WordWithSlug,
} from './question-types/builders';
import type { Rng } from './rng';
import type { EngineDataContext, Question } from './types';
import { articleFor, isConcreteNoun, SHAPE_COLOR_MAP } from './word-helpers';

interface BlueprintState {
  nextId: number;
  trackedWordSets: Map<string, Set<string>>;
  usedSentenceKeys: Set<string>;
  usedPart3Nouns: Set<string>;
  usedScenarioKeys: Set<string>;
  questions: Question[];
}

const NUMBER_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'] as const;

const PHONICS_FALLBACKS: Readonly<
  Record<string, { word: string; meaning: string; emoji: string }>
> = {
  B: { word: 'Bird', meaning: 'นก', emoji: '🐦' },
  P: { word: 'Peach', meaning: 'ลูกพีช', emoji: '🍑' },
  C: { word: 'Coat', meaning: 'เสื้อโค้ท', emoji: '🧥' },
  G: { word: 'Girl', meaning: 'เด็กผู้หญิง', emoji: '👧' },
};

function collectUnitWords(ctx: EngineDataContext, unitIds: readonly string[]): WordWithSlug[] {
  const result: WordWithSlug[] = [];
  for (const unitId of unitIds) {
    const bundle = ctx.units[unitId];
    if (!bundle) continue;
    for (const entry of bundle.words) {
      result.push({ entry, unitSlug: bundle.meta.slug });
    }
  }
  return result;
}

function findWordByName(pool: readonly WordWithSlug[], name: string): WordWithSlug | undefined {
  const lower = name.trim().toLowerCase();
  return pool.find((item) => item.entry.word.trim().toLowerCase() === lower);
}

function fallbackWord(word: string, meaning: string, emoji: string, unitSlug = ''): WordWithSlug {
  const entry: WordEntry = {
    id: word.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'word',
    word,
    meaning,
    label: 'n',
    media: { kind: 'emoji', value: emoji },
  };
  return { entry, unitSlug };
}

function unitSlugForMedia(media: WordMedia, unitSlugForSvg?: string): string | undefined {
  return media.kind === 'svg' ? unitSlugForSvg : undefined;
}

function runVocabMix(
  section: Extract<ExamSection, { kind: 'vocab-mix' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const excludeSet = new Set((section.excludeWords ?? []).map((w) => w.toLowerCase()));
  const includeList = section.includeWords?.map((w) => w.toLowerCase());

  let candidates: WordWithSlug[];
  if (includeList) {
    candidates = [];
    for (const name of includeList) {
      const found = findWordByName(allWords, name);
      if (found) candidates.push(found);
    }
  } else {
    candidates = allWords.filter(
      (w) => w.entry.type !== 'command' && !excludeSet.has(w.entry.word.toLowerCase()),
    );
  }

  const distractorPool = includeList
    ? candidates
    : allWords.filter((w) => w.entry.type !== 'command');

  const targets = rng.shuffle(candidates).slice(0, section.count);
  const typePool = rng.shuffle(section.types);

  if (section.trackUsedKey) {
    const set = state.trackedWordSets.get(section.trackUsedKey) ?? new Set<string>();
    for (const t of targets) set.add(t.entry.word.trim().toLowerCase());
    state.trackedWordSets.set(section.trackUsedKey, set);
  }

  for (let i = 0; i < section.count; i += 1) {
    const target = targets[i] ?? allWords[i % allWords.length];
    if (!target) continue;
    const type = typePool[i % typePool.length] ?? 'visual_word';
    const id = state.nextId++;
    state.questions.push(
      buildVocabQuestion({
        id,
        type,
        target,
        distractorPool,
        skillOverride: section.skillOverride,
        rng,
      }),
    );
  }
}

function runPhonicsFromUnits(
  section: Extract<ExamSection, { kind: 'phonics-from-units' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const letters = section.letters.slice(0, section.count);

  for (const letter of letters) {
    let matches = allWords.filter((w) => {
      const first = w.entry.word.charAt(0).toUpperCase();
      return (w.entry.phonicsLetter === letter || first === letter) && w.entry.type !== 'command';
    });
    const tagged = matches.filter((w) => w.entry.phonicsLetter === letter);
    if (tagged.length > 0) matches = tagged;

    const fb = PHONICS_FALLBACKS[letter] ?? { word: 'Bird', meaning: 'นก', emoji: '🐦' };
    const target =
      matches.length > 0 ? rng.pick(matches) : fallbackWord(fb.word, fb.meaning, fb.emoji);

    const wrongLetters = section.letters.filter((l) => l !== letter);
    const wrongs = wrongLetters.map((wl) => {
      const alts = allWords.filter(
        (w) => w.entry.word.charAt(0).toUpperCase() === wl && w.entry.type !== 'command',
      );
      const wfb = PHONICS_FALLBACKS[wl] ?? { word: 'Peach', meaning: 'ลูกพีช', emoji: '🍑' };
      return alts.length > 0 ? rng.pick(alts) : fallbackWord(wfb.word, wfb.meaning, wfb.emoji);
    });

    const id = state.nextId++;
    const rawOptions = rng.shuffle([target, ...wrongs]).map((item, _i) => ({
      text: item.entry.word,
      sublabel: item.entry.meaning,
      word: item.entry.word,
      media: item.entry.media,
      unitSlug: item.unitSlug || undefined,
      isCorrect: item === target,
    }));

    state.questions.push({
      id,
      type: 'phonics_midterm',
      skill: section.skill ?? 'Spelling & Phonics',
      phonicsLetter: letter,
      targetWord: {
        word: target.entry.word,
        meaning: target.entry.meaning,
        media: target.entry.media,
        unitSlug: target.unitSlug || undefined,
      },
      visual: {
        kind: 'media',
        media: target.entry.media,
        unitSlug: target.unitSlug || undefined,
      },
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runPhonicsCurated(
  section: Extract<ExamSection, { kind: 'phonics-curated' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  for (const set of section.sets.slice(0, section.count)) {
    const target = rng.pick(set.targets);
    const distractors = rng.shuffle(set.distractors).slice(0, 3);
    const id = state.nextId++;
    const rawOptions = rng
      .shuffle([
        { item: target, isCorrect: true },
        ...distractors.map((item) => ({ item, isCorrect: false })),
      ])
      .map(({ item, isCorrect }) => ({
        text: item.word,
        sublabel: item.meaning,
        word: item.word,
        media: item.media,
        isCorrect,
      }));

    state.questions.push({
      id,
      type: 'phonics_midterm',
      skill: section.skill ?? 'Phonics',
      phonicsLetter: set.letter,
      targetWord: {
        word: target.word,
        meaning: target.meaning,
        media: target.media,
      },
      visual: { kind: 'media', media: target.media },
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runStaticMcq(
  section: Extract<ExamSection, { kind: 'static-mcq' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  for (const item of section.items.slice(0, section.count)) {
    const id = state.nextId++;
    const rawOptions = rng.shuffle(item.options).map((opt) => ({
      text: opt.text,
      sublabel: opt.meaning,
      isCorrect: opt.isCorrect,
    }));
    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill,
      targetWord: {
        word: item.targetWord.word,
        meaning: item.targetWord.meaning,
        media: item.targetWord.media,
        ...(item.targetWord.explanation !== undefined
          ? { explanation: item.targetWord.explanation }
          : {}),
      },
      visual: { kind: 'media', media: item.targetWord.media },
      promptEn: item.promptEn,
      promptTh: item.promptTh,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runColorQA(
  section: Extract<ExamSection, { kind: 'color-qa' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const colors = allWords.filter((w) => w.entry.isColor);
  for (let i = 0; i < section.count; i += 1) {
    const targetColor = colors.length > 0 ? rng.pick(colors) : fallbackWord('Blue', 'สีน้ำเงิน', '💙');
    const lower = targetColor.entry.word.toLowerCase();
    const others = rng.shuffle(colors.filter((c) => c.entry.word.toLowerCase() !== lower));
    const wrongColor = others[0] ?? fallbackWord('Red', 'สีแดง', '❤️');
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: `It’s ${lower}.`,
        word: targetColor.entry.word,
        sublabel: targetColor.entry.meaning,
        media: targetColor.entry.media,
        unitSlug: targetColor.unitSlug || undefined,
        isCorrect: true,
      },
      {
        text: `It’s a ${lower}.`,
        word: targetColor.entry.word,
        sublabel: targetColor.entry.meaning,
        media: targetColor.entry.media,
        unitSlug: targetColor.unitSlug || undefined,
        isCorrect: false,
      },
      {
        text: 'It’s a circle.',
        word: 'Circle',
        sublabel: 'วงกลม',
        isCorrect: false,
      },
      {
        text: `It’s ${wrongColor.entry.word.toLowerCase()}.`,
        word: wrongColor.entry.word,
        sublabel: wrongColor.entry.meaning,
        isCorrect: false,
      },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A',
      targetWord: {
        word: targetColor.entry.word,
        meaning: targetColor.entry.meaning,
        media: targetColor.entry.media,
        unitSlug: targetColor.unitSlug || undefined,
      },
      visual: {
        kind: 'media',
        media: targetColor.entry.media,
        unitSlug: targetColor.unitSlug || undefined,
      },
      promptEn: 'What color is this?',
      promptTh: 'นี่คือสีอะไรจ๊ะ?',
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runShapeColorQA(
  section: Extract<ExamSection, { kind: 'shape-color-qa' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const shapes = allWords.filter((w) => w.entry.isShape);
  const colors = allWords.filter((w) => w.entry.isColor);

  for (let i = 0; i < section.count; i += 1) {
    const targetShape =
      shapes.length > 0 ? rng.pick(shapes) : fallbackWord('Circle', 'รูปวงกลม', '🔴');
    const shapeLower = targetShape.entry.word.toLowerCase();
    const mappedColorName = SHAPE_COLOR_MAP[shapeLower] ?? 'red';
    const targetColor =
      findWordByName(colors, mappedColorName) ?? fallbackWord(mappedColorName, 'สีแดง', '🔴');
    const colorLower = targetColor.entry.word.toLowerCase();

    const otherColors = rng.shuffle(
      colors.filter((c) => c.entry.word.toLowerCase() !== colorLower),
    );
    const wrong1 = otherColors[0] ?? fallbackWord('blue', 'สีน้ำเงิน', '💙');
    const wrong2 = otherColors[1] ?? fallbackWord('green', 'สีเขียว', '💚');

    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: colorLower,
        word: targetColor.entry.word,
        sublabel: targetColor.entry.meaning,
        isCorrect: true,
      },
      {
        text: wrong1.entry.word.toLowerCase(),
        word: wrong1.entry.word,
        isCorrect: false,
      },
      {
        text: wrong2.entry.word.toLowerCase(),
        word: wrong2.entry.word,
        isCorrect: false,
      },
      {
        text: shapeLower,
        word: targetShape.entry.word,
        isCorrect: false,
      },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A',
      targetWord: {
        word: targetShape.entry.word,
        meaning: `${targetShape.entry.meaning} ${targetColor.entry.meaning}`,
        media: targetShape.entry.media,
        unitSlug: targetShape.unitSlug || undefined,
        explanation: `🎨 รูปนี้คือ${targetShape.entry.meaning} มี${targetColor.entry.meaning} เราพูดว่า "This is a ${shapeLower}. It’s ${colorLower}." จ้า`,
      },
      visual: {
        kind: 'media',
        media: targetShape.entry.media,
        unitSlug: targetShape.unitSlug || undefined,
      },
      promptEn: `This is a ${shapeLower}. It’s _______.`,
      promptTh: `นี่คือ${targetShape.entry.meaning} มันมีสี_______`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runYesNoNoun(
  section: Extract<ExamSection, { kind: 'yes-no-noun' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const nouns = allWords.filter((w) => isConcreteNoun(w.entry));

  for (let i = 0; i < section.count; i += 1) {
    const targetNoun = nouns.length > 0 ? rng.pick(nouns) : fallbackWord('Book', 'หนังสือ', '📖');
    const targetLower = targetNoun.entry.word.toLowerCase();

    let askedWord = targetNoun.entry.word;
    let askedMeaning = targetNoun.entry.meaning;
    if (!section.expectYes) {
      const others = nouns.filter((w) => w.entry.word.toLowerCase() !== targetLower);
      const wrong =
        others.length > 0 ? rng.pick(others).entry : { word: 'Desk', meaning: 'โต๊ะเรียน' };
      askedWord = wrong.word;
      askedMeaning = wrong.meaning;
    }
    const askedLower = askedWord.toLowerCase();
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: 'Yes, it is.',
        word: targetNoun.entry.word,
        sublabel: targetNoun.entry.meaning,
        isCorrect: section.expectYes,
      },
      {
        text: "No, it isn't.",
        word: targetNoun.entry.word,
        sublabel: targetNoun.entry.meaning,
        isCorrect: !section.expectYes,
      },
      { text: 'Yes, I am.', word: 'Yes', sublabel: 'ใช่', isCorrect: false },
      { text: "No, I'm not.", word: 'No', sublabel: 'ไม่ใช่', isCorrect: false },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A',
      isYesNo: true,
      targetWord: {
        word: targetNoun.entry.word,
        meaning: targetNoun.entry.meaning,
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
      },
      visual: {
        kind: 'media',
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
      },
      promptEn: `Is this ${articleFor(askedLower)} ${askedLower}?`,
      promptTh: `นี่คือ${askedMeaning}ใช่ไหม?`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runArticleWhatsThis(
  section: Extract<ExamSection, { kind: 'article-whats-this' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const nouns = allWords.filter((w) => isConcreteNoun(w.entry));

  for (let i = 0; i < section.count; i += 1) {
    const targetNoun = nouns.length > 0 ? rng.pick(nouns) : fallbackWord('Pen', 'ปากกา', '🖊️');
    const lower = targetNoun.entry.word.toLowerCase();
    const correctArt = articleFor(lower);
    const wrongArt = correctArt === 'an' ? 'a' : 'an';
    const others = rng.shuffle(nouns.filter((w) => w.entry.word.toLowerCase() !== lower));
    const wrongNoun = others[0] ?? fallbackWord('Book', 'หนังสือ', '📖');
    const wrongLower = wrongNoun.entry.word.toLowerCase();

    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: `It’s ${correctArt} ${lower}.`,
        word: targetNoun.entry.word,
        sublabel: targetNoun.entry.meaning,
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
        isCorrect: true,
      },
      {
        text: `It’s ${wrongArt} ${lower}.`,
        word: targetNoun.entry.word,
        sublabel: targetNoun.entry.meaning,
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
        isCorrect: false,
      },
      {
        text: `It’s ${articleFor(wrongLower)} ${wrongLower}.`,
        word: wrongNoun.entry.word,
        sublabel: wrongNoun.entry.meaning,
        isCorrect: false,
      },
      {
        text: 'I’m fine.',
        word: 'Fine',
        sublabel: 'สบายดี',
        isCorrect: false,
      },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A',
      targetWord: {
        word: targetNoun.entry.word,
        meaning: targetNoun.entry.meaning,
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
        explanation:
          targetNoun.entry.explanation ??
          `🔤 รูปนี้คือ${targetNoun.entry.meaning} เราตอบว่า "It’s ${correctArt} ${lower}." (ใช้ "an" หน้าคำที่ขึ้นต้นด้วยเสียงสระ a e i o u, นอกนั้นใช้ "a") จ้า`,
      },
      visual: {
        kind: 'media',
        media: targetNoun.entry.media,
        unitSlug: targetNoun.unitSlug || undefined,
      },
      promptEn: 'What’s this?',
      promptTh: 'นี่คืออะไรจ๊ะ?',
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runSingularPlural(
  section: Extract<ExamSection, { kind: 'singular-plural' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  const picks = rng.shuffle(section.items).slice(0, section.count);
  for (const pair of picks) {
    const wrongs = rng.shuffle(section.items.filter((p) => p.pl !== pair.pl)).slice(0, 3);
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      { text: pair.pl, isCorrect: true, word: pair.pl, sublabel: pair.meaning },
      ...wrongs.map((w) => ({ text: w.pl, isCorrect: false, word: w.pl, sublabel: w.meaning })),
    ]);
    const unitSlug = unitSlugForMedia(pair.media, section.unitSlugForSvg);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Grammar: Singular/Plural',
      targetWord: {
        word: pair.sg,
        meaning: pair.meaning,
        media: pair.media,
        unitSlug,
        explanation: `🔢 "${pair.sg}" = 1 อัน → หลายอัน = "${pair.pl}" จ้า`,
      },
      visual: { kind: 'media', media: pair.media, unitSlug },
      promptEn: `"${pair.sg}" → หลายอัน = ?`,
      promptTh: `เมื่อมีหลายอัน "${pair.meaning}" เราพูดว่าอะไร?`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runWhatsThisItems(
  section: Extract<ExamSection, { kind: 'whats-this-items' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  const picks = rng.shuffle(section.items).slice(0, section.count);
  for (const item of picks) {
    const art = articleFor(item.word);
    const other = rng.shuffle(section.items.filter((t) => t.word !== item.word))[0] ?? item;
    const otherArt = articleFor(other.word);
    const unitSlug = unitSlugForMedia(item.media, section.unitSlugForSvg);
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: `It's ${art} ${item.word.toLowerCase()}.`,
        isCorrect: true,
        word: item.word,
        sublabel: item.meaning,
        media: item.media,
        unitSlug,
      },
      {
        text: `They're ${item.word.toLowerCase()}s.`,
        isCorrect: false,
        word: item.word,
        sublabel: item.meaning,
      },
      {
        text: `It's ${art === 'a' ? 'an' : 'a'} ${item.word.toLowerCase()}.`,
        isCorrect: false,
        word: item.word,
        sublabel: item.meaning,
      },
      {
        text: `It's ${otherArt} ${other.word.toLowerCase()}.`,
        isCorrect: false,
        word: other.word,
        sublabel: other.meaning,
      },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? "Sentence Q&A: What's this?",
      targetWord: { word: item.word, meaning: item.meaning, media: item.media, unitSlug },
      visual: { kind: 'media', media: item.media, unitSlug },
      promptEn: "What's this?",
      promptTh: 'นี่คืออะไรจ๊ะ?',
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runWhatAreTheseItems(
  section: Extract<ExamSection, { kind: 'what-are-these-items' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  const picks = rng.shuffle(section.items).slice(0, section.count);
  for (const item of picks) {
    const other = rng.shuffle(section.items.filter((t) => t.pl !== item.pl))[0] ?? item;
    const unitSlug = unitSlugForMedia(item.media, section.unitSlugForSvg);
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: `They're ${item.pl.toLowerCase()}.`,
        isCorrect: true,
        word: item.pl,
        sublabel: item.meaning,
        media: item.media,
        unitSlug,
      },
      {
        text: `It's a ${item.sg.toLowerCase()}.`,
        isCorrect: false,
        word: item.sg,
        sublabel: item.meaning,
      },
      {
        text: `They're ${item.sg.toLowerCase()}.`,
        isCorrect: false,
        word: item.sg,
        sublabel: item.meaning,
      },
      {
        text: `They're ${other.pl.toLowerCase()}.`,
        isCorrect: false,
        word: other.pl,
        sublabel: other.meaning,
      },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A: What are these?',
      targetWord: { word: item.pl, meaning: item.meaning, media: item.media, unitSlug },
      visual: { kind: 'repeated', media: item.media, unitSlug, count: 3 },
      promptEn: 'What are these?',
      promptTh: 'พวกนี้คืออะไรจ๊ะ?',
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runHowManyVisual(
  section: Extract<ExamSection, { kind: 'how-many-visual' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  const [minCount, maxCount] = section.countRange ?? [1, 4];
  const possibleCounts: number[] = [];
  for (let c = minCount; c <= maxCount; c += 1) possibleCounts.push(c);
  const shuffledCounts = rng.shuffle(possibleCounts);
  const picks = rng.shuffle(section.items).slice(0, section.count);

  for (let i = 0; i < picks.length; i += 1) {
    const item = picks[i];
    if (!item) continue;
    const count = shuffledCounts[i % shuffledCounts.length] ?? 1;
    const numWord = NUMBER_WORDS[count - 1] ?? 'One';
    const correct = count === 1 ? `One ${item.sg}.` : `${numWord} ${item.pl}.`;
    const w1 = count === 1 ? `One ${item.pl}.` : `One ${item.sg}.`;
    const altWord = NUMBER_WORDS[(count % maxCount) + 1] ?? 'Two';
    const w2 = `${altWord} ${item.pl}.`;
    const w3 = count === 1 ? `Two ${item.pl}.` : `It's a ${item.sg}.`;
    const unitSlug = unitSlugForMedia(item.media, section.unitSlugForSvg);
    const id = state.nextId++;

    const rawOptions = rng.shuffle([
      { text: correct, isCorrect: true, word: item.sg, sublabel: item.meaning },
      { text: w1, isCorrect: false, word: item.sg, sublabel: item.meaning },
      { text: w2, isCorrect: false, word: item.sg, sublabel: item.meaning },
      { text: w3, isCorrect: false, word: item.sg, sublabel: item.meaning },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Grammar: How many',
      targetWord: {
        word: item.pl,
        meaning: item.meaning,
        media: item.media,
        unitSlug,
        explanation: `🔢 นับรูปภาพ ${item.meaning} ได้ทั้งหมด ${count} อัน → ตอบว่า "${correct}" จ้า`,
      },
      visual: { kind: 'repeated', media: item.media, unitSlug, count },
      promptEn: `How many ${item.pl}?`,
      promptTh: `มีกี่${item.meaning}จ๊ะ? (นับรูปภาพในกรอบแล้วตอบ)`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runFamilyWhos(
  section: Extract<ExamSection, { kind: 'family-whos' }>,
  rng: Rng,
  state: BlueprintState,
): void {
  const picks = rng.shuffle(section.members).slice(0, section.count);
  for (const member of picks) {
    const pron = member.gender === 'she' ? "She's" : "He's";
    const wrongs = rng.shuffle(section.members.filter((m) => m.word !== member.word)).slice(0, 3);
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      {
        text: `${pron} my ${member.word}.`,
        isCorrect: true,
        word: member.word,
        sublabel: member.meaning,
        media: member.media,
      },
      ...wrongs.map((w) => ({
        text: `${w.gender === 'she' ? "She's" : "He's"} my ${w.word}.`,
        isCorrect: false,
        word: w.word,
        sublabel: w.meaning,
      })),
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? "Sentence Q&A: Who's she/he?",
      targetWord: { word: member.word, meaning: member.meaning, media: member.media },
      visual: { kind: 'media', media: member.media },
      promptEn: `Who's ${member.gender}?`,
      promptTh: `${member.gender === 'she' ? 'เธอ' : 'เขา'}คือใครจ๊ะ? (${member.meaning})`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runPersonYesNo(
  section: Extract<ExamSection, { kind: 'person-yes-no' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const unitWords = collectUnitWords(ctx, section.units);
  const picks = rng.shuffle(section.scenarios).slice(0, section.count);
  for (const s of picks) {
    const imgWord =
      findWordByName(unitWords, s.imgWordKey) ?? fallbackWord(s.imgWordKey, s.thaiAdj, '👤');
    const p = s.person;
    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      { text: `Yes, ${p} is.`, isCorrect: s.isYes, word: 'yes', sublabel: 'ใช่' },
      { text: `No, ${p} isn't.`, isCorrect: !s.isYes, word: 'no', sublabel: 'ไม่ใช่' },
      { text: 'Yes, I am.', isCorrect: false, word: 'wrong', sublabel: 'ผิด' },
      { text: "No, I'm not.", isCorrect: false, word: 'wrong', sublabel: 'ผิด' },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Yes/No Question',
      isYesNo: true,
      targetWord: {
        word: imgWord.entry.word,
        meaning: imgWord.entry.meaning,
        media: imgWord.entry.media,
        unitSlug: imgWord.unitSlug || undefined,
        explanation: `${s.isYes ? '✅' : '❌'} Is ${p} ${s.adjective}? ${s.isYes ? `Yes, ${p} is.` : `No, ${p} isn't.`} ดูรูปแล้วตอบให้ถูกจ้า`,
      },
      visual: {
        kind: 'media',
        media: imgWord.entry.media,
        unitSlug: imgWord.unitSlug || undefined,
      },
      promptEn: `Is ${p} ${s.adjective}?`,
      promptTh: `${p === 'he' ? 'เขา' : 'เธอ'}${s.thaiAdj}ไหมจ๊ะ? (ดูรูปแล้วเลือก)`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runOppositesMcq(
  section: Extract<ExamSection, { kind: 'opposites-mcq' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const unitWords = collectUnitWords(ctx, section.units);
  const avoidSet = section.avoidUsedKey
    ? (state.trackedWordSets.get(section.avoidUsedKey) ?? new Set<string>())
    : new Set<string>();

  const fresh = rng.shuffle(section.pairs.filter((p) => !avoidSet.has(p.a) || !avoidSet.has(p.b)));
  const rest = rng.shuffle(section.pairs.filter((p) => avoidSet.has(p.a) && avoidSet.has(p.b)));
  const selected = [...fresh, ...rest].slice(0, section.count);

  for (const pair of selected) {
    let flip = rng.next() < 0.5;
    if (avoidSet.has(pair.b) && !avoidSet.has(pair.a)) flip = true;
    else if (avoidSet.has(pair.a) && !avoidSet.has(pair.b)) flip = false;

    const fromWord = flip ? pair.b : pair.a;
    const fromTh = flip ? pair.bTh : pair.aTh;
    const ansWord = flip ? pair.a : pair.b;
    const ansTh = flip ? pair.aTh : pair.bTh;
    const fromObj = findWordByName(unitWords, fromWord) ?? fallbackWord(fromWord, fromTh, '🎨');

    const others = rng
      .shuffle(section.distractorPool.filter((w) => w !== fromWord && w !== ansWord))
      .slice(0, 3);

    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      { text: ansWord, isCorrect: true, word: ansWord, sublabel: ansTh },
      ...others.map((w) => ({
        text: w,
        isCorrect: false,
        word: w,
        sublabel: findWordByName(unitWords, w)?.entry.meaning ?? w,
      })),
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Adjectives',
      targetWord: {
        word: ansWord,
        meaning: ansTh,
        media: fromObj.entry.media,
        unitSlug: fromObj.unitSlug || undefined,
        explanation: `🔄 คำตรงข้ามของ "${fromWord}" (${fromTh}) คือ "${ansWord}" (${ansTh}) จ้า`,
      },
      visual: {
        kind: 'media',
        media: fromObj.entry.media,
        unitSlug: fromObj.unitSlug || undefined,
      },
      promptEn: `What is the opposite of "${fromWord}"?`,
      promptTh: `คำตรงข้ามกับคำว่า "${fromWord} (${fromTh})" คือคำว่าอะไร?`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runArticleAdjNoun(
  section: Extract<ExamSection, { kind: 'article-adj-noun' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const unitWords = collectUnitWords(ctx, section.units);
  const fresh = rng.shuffle(section.items.filter((item) => !state.usedPart3Nouns.has(item.noun)));
  const fallback = rng.shuffle(section.items.filter((item) => state.usedPart3Nouns.has(item.noun)));
  const selected = [...fresh, ...fallback].slice(0, section.count);

  for (let i = 0; i < selected.length; i += 1) {
    const item = selected[i];
    if (!item) continue;
    state.usedSentenceKeys.add(`${item.adj}|${item.noun}`);
    state.usedPart3Nouns.add(item.noun);

    const nounObj =
      findWordByName(unitWords, item.noun) ?? fallbackWord(item.noun, item.thai, '🤖');
    const correctArt = articleFor(item.adj);
    const wrongArt = correctArt === 'an' ? 'a' : 'an';
    const correctSent = `It's ${correctArt} ${item.adj} ${item.noun}.`;

    const distractors =
      section.articleMode === 'an'
        ? [
            { text: `It's ${wrongArt} ${item.adj} ${item.noun}.`, sublabel: 'ผิด article' },
            { text: `It's ${correctArt} ${item.noun} ${item.adj}.`, sublabel: 'ผิดลำดับคำ' },
            { text: `It's ${item.adj} ${correctArt} ${item.noun}.`, sublabel: 'ผิดโครงสร้าง' },
          ]
        : [
            { text: `It's ${wrongArt} ${item.adj} ${item.noun}.`, sublabel: 'ผิด article' },
            { text: `It's ${correctArt} ${item.noun} ${item.adj}.`, sublabel: 'ผิดลำดับคำ' },
            { text: `It's ${item.adj} ${item.noun}.`, sublabel: 'ลืม a' },
          ];

    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      { text: correctSent, isCorrect: true, word: correctSent, sublabel: item.thai },
      ...distractors.map((d) => ({
        text: d.text,
        isCorrect: false,
        word: d.text,
        sublabel: d.sublabel,
      })),
    ]);

    const explanation =
      section.articleMode === 'an'
        ? `💡 คำว่า "${item.adj}" ขึ้นต้นด้วยเสียงสระ (${item.adj[0]}) ต้องใช้ "an" นำหน้า → "${correctSent}" (${item.thai}) จ้า`
        : `💡 ใช้โครงสร้าง It's a + คำคุณศัพท์ + คำนาม → "${correctSent}" (${item.thai}) จ้า`;

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Grammar: a/an + Adj',
      targetWord: {
        word: correctSent,
        meaning: item.thai,
        media: nounObj.entry.media,
        unitSlug: nounObj.unitSlug || undefined,
        explanation,
      },
      visual: {
        kind: 'trait',
        media: nounObj.entry.media,
        unitSlug: nounObj.unitSlug || undefined,
        trait: item.adj,
      },
      promptEn: section.prompts[i] ?? section.prompts[0] ?? 'Choose the correct sentence.',
      promptTh:
        section.articleMode === 'an'
          ? `เลือกประโยคที่ถูกต้องสำหรับ "${item.thai}" (สังเกต a / an นะจ๊ะ)`
          : `เลือกประโยคที่ถูกต้องสำหรับ "${item.thai}"`,
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runDescribeObjectQA(
  section: Extract<ExamSection, { kind: 'describe-object-qa' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const unitWords = collectUnitWords(ctx, section.units);
  const availCore = rng.shuffle(
    section.coreScenarios.filter((s) => !state.usedSentenceKeys.has(`${s.adj}|${s.noun}`)),
  );
  const availExtraUnused = rng.shuffle(
    section.extraScenarios.filter(
      (s) => !state.usedSentenceKeys.has(`${s.adj}|${s.noun}`) && !state.usedPart3Nouns.has(s.noun),
    ),
  );
  const availExtraUsed = rng.shuffle(
    section.extraScenarios.filter(
      (s) => !state.usedSentenceKeys.has(`${s.adj}|${s.noun}`) && state.usedPart3Nouns.has(s.noun),
    ),
  );

  const selected: typeof availCore = [];
  const usedQaNouns = new Set<string>();
  const tryAdd = (pool: typeof availCore, limit: number) => {
    for (const s of pool) {
      if (selected.length >= limit) break;
      const key = `${s.adj}|${s.noun}`;
      if (state.usedSentenceKeys.has(key) || usedQaNouns.has(s.noun)) continue;
      state.usedSentenceKeys.add(key);
      usedQaNouns.add(s.noun);
      selected.push(s);
    }
  };

  tryAdd(availCore, Math.min(2, section.count));
  tryAdd(availExtraUnused, section.count);
  tryAdd(availExtraUsed, section.count);
  tryAdd(availCore, section.count);

  for (const s of rng.shuffle(selected)) {
    const nounObj = findWordByName(unitWords, s.noun);
    const media: WordMedia = nounObj
      ? nounObj.entry.media
      : { kind: 'emoji', value: s.fallbackEmoji };
    const unitSlug = nounObj?.unitSlug || undefined;

    const artCorrect = articleFor(s.adj);
    const artOpp = articleFor(s.opp);
    const correctAns = `It's ${artCorrect} ${s.adj} ${s.noun}.`;
    const wrong1 = `It's ${artOpp} ${s.opp} ${s.noun}.`;
    const wrong2 = `It's ${artCorrect} ${s.adj} ${s.altNoun}.`;
    const wrong3 =
      s.adj === 'old' ? `It's a old ${s.noun}.` : `It's ${artOpp} ${s.opp} ${s.altNoun}.`;

    const id = state.nextId++;
    const rawOptions = rng.shuffle([
      { text: correctAns, isCorrect: true, word: correctAns, sublabel: s.thai },
      { text: wrong1, isCorrect: false, word: wrong1, sublabel: 'ผิดคำคุณศัพท์' },
      { text: wrong2, isCorrect: false, word: wrong2, sublabel: 'ผิดคำนาม' },
      { text: wrong3, isCorrect: false, word: wrong3, sublabel: 'ผิดโครงสร้าง/คำศัพท์' },
    ]);

    state.questions.push({
      id,
      type: 'grammar_midterm',
      skill: section.skill ?? 'Sentence Q&A',
      targetWord: {
        word: correctAns,
        meaning: s.thai,
        media,
        unitSlug,
        explanation: `💬 What is it? → "${correctAns}" แปลว่า มันคือ${s.thai} จ้า`,
      },
      visual: { kind: 'trait', media, unitSlug, trait: s.adj },
      promptEn: 'What is it?',
      promptTh: 'นี่คืออะไร? (ดูภาพและลักษณะแล้วตอบให้ถูกต้อง)',
      options: makeOptions(rawOptions, `q${id}`),
    });
  }
}

function runPrepositionScenarios(
  section: Extract<ExamSection, { kind: 'preposition-scenarios' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const scenarios = ctx.prepositionScenarios;
  if (scenarios.length === 0) return;

  const unitWords = collectUnitWords(ctx, section.units);
  const shuffled = rng.shuffle(scenarios);

  for (let i = 0; i < section.count; i += 1) {
    const unused = shuffled.filter((s) => !state.usedScenarioKeys.has(s.key));
    const chosen = unused[0] ?? shuffled[i % shuffled.length];
    if (!chosen) continue;

    const matchingWord = unitWords.find((w) => w.entry.word.trim().toLowerCase() === chosen.prep)
      ?.entry ?? {
      id: `prep-${chosen.prep}`,
      word: chosen.prep.charAt(0).toUpperCase() + chosen.prep.slice(1),
      meaning: chosen.thaiAnswer,
      label: 'prep' as const,
      media: { kind: 'emoji' as const, value: '📍' },
    };

    const q = buildPrepositionQuestion({
      id: state.nextId++,
      targetWord: matchingWord,
      scenarios: [chosen],
      usedScenarioKeys: state.usedScenarioKeys,
      rng,
    });
    if (section.skill) {
      q.skill = section.skill;
    }
    state.questions.push(q);
  }
}

function runUnitSentenceQA(
  section: Extract<ExamSection, { kind: 'unit-sentence-qa' }>,
  ctx: EngineDataContext,
  rng: Rng,
  state: BlueprintState,
): void {
  const allWords = collectUnitWords(ctx, section.units);
  const excludeSet = new Set((section.excludeWords ?? []).map((w) => w.toLowerCase()));
  const includeList = section.includeWords?.map((w) => w.toLowerCase());

  let candidates: WordWithSlug[];
  if (includeList) {
    candidates = [];
    for (const name of includeList) {
      const found = findWordByName(allWords, name);
      if (found) candidates.push(found);
    }
  } else {
    candidates = allWords.filter(
      (w) => w.entry.type !== 'command' && !excludeSet.has(w.entry.word.toLowerCase()),
    );
  }

  const pool =
    candidates.length > 0 ? candidates : allWords.filter((w) => w.entry.type !== 'command');
  const shuffled = rng.shuffle(pool);

  for (let i = 0; i < section.count; i += 1) {
    const target = shuffled[i % shuffled.length];
    if (!target) continue;
    const q = buildSentenceQAQuestion({
      id: state.nextId++,
      target,
      unitWords: allWords.filter((w) => w.entry.type !== 'command'),
      rng,
    });
    if (section.skill) {
      q.skill = section.skill;
    }
    state.questions.push(q);
  }
}

export function generateExamFromBlueprint(
  blueprint: ExamBlueprint,
  ctx: EngineDataContext,
  rng: Rng,
): Question[] {
  const state: BlueprintState = {
    nextId: 1,
    trackedWordSets: new Map(),
    usedSentenceKeys: new Set(),
    usedPart3Nouns: new Set(),
    usedScenarioKeys: new Set(),
    questions: [],
  };

  for (const section of blueprint.sections) {
    switch (section.kind) {
      case 'vocab-mix':
        runVocabMix(section, ctx, rng, state);
        break;
      case 'phonics-from-units':
        runPhonicsFromUnits(section, ctx, rng, state);
        break;
      case 'phonics-curated':
        runPhonicsCurated(section, rng, state);
        break;
      case 'static-mcq':
        runStaticMcq(section, rng, state);
        break;
      case 'color-qa':
        runColorQA(section, ctx, rng, state);
        break;
      case 'shape-color-qa':
        runShapeColorQA(section, ctx, rng, state);
        break;
      case 'yes-no-noun':
        runYesNoNoun(section, ctx, rng, state);
        break;
      case 'article-whats-this':
        runArticleWhatsThis(section, ctx, rng, state);
        break;
      case 'singular-plural':
        runSingularPlural(section, rng, state);
        break;
      case 'whats-this-items':
        runWhatsThisItems(section, rng, state);
        break;
      case 'what-are-these-items':
        runWhatAreTheseItems(section, rng, state);
        break;
      case 'how-many-visual':
        runHowManyVisual(section, rng, state);
        break;
      case 'family-whos':
        runFamilyWhos(section, rng, state);
        break;
      case 'person-yes-no':
        runPersonYesNo(section, ctx, rng, state);
        break;
      case 'opposites-mcq':
        runOppositesMcq(section, ctx, rng, state);
        break;
      case 'article-adj-noun':
        runArticleAdjNoun(section, ctx, rng, state);
        break;
      case 'describe-object-qa':
        runDescribeObjectQA(section, ctx, rng, state);
        break;
      case 'preposition-scenarios':
        runPrepositionScenarios(section, ctx, rng, state);
        break;
      case 'unit-sentence-qa':
        runUnitSentenceQA(section, ctx, rng, state);
        break;
    }
  }

  if (state.questions.length !== blueprint.questionCount) {
    throw new Error(
      `Exam "${blueprint.id}" generated ${state.questions.length} questions, expected ${blueprint.questionCount}`,
    );
  }

  return state.questions;
}
