import type {
  PrepositionScenario,
  TraitKey,
  UnitMeta,
  WordEntry,
  WordMedia,
} from '@/content/schemas';

export type QuestionVisual =
  | { kind: 'media'; media: WordMedia; unitSlug?: string }
  | { kind: 'repeated'; media: WordMedia; unitSlug?: string; count: number }
  | { kind: 'trait'; media: WordMedia; unitSlug?: string; trait: TraitKey }
  | { kind: 'scenario-svg'; file: string };

export interface ChoiceOption {
  id: string;
  text: string;
  sublabel?: string;
  word?: string;
  media?: WordMedia;
  unitSlug?: string;
  isCorrect: boolean;
}

export interface TargetWordInfo {
  word: string;
  meaning: string;
  media?: WordMedia;
  unitSlug?: string;
  explanation?: string;
  syllable?: string;
}

export type QuestionTypeId =
  | 'audio'
  | 'visual_word'
  | 'thai_image'
  | 'spelling_scrambled'
  | 'sentence_qa'
  | 'grammar_an'
  | 'phonics_midterm'
  | 'grammar_midterm'
  | 'fill_blank';

export interface Question {
  id: number;
  type: QuestionTypeId;
  skill: string;
  targetWord: TargetWordInfo;
  visual: QuestionVisual;
  promptEn?: string;
  promptTh?: string;
  phonicsLetter?: string;
  isYesNo?: boolean;
  options: ChoiceOption[];
  scrambledLetters?: string[];
  expectedSpelling?: string;
}

export type UserAnswer =
  { kind: 'choice'; optionId: string } | { kind: 'spelling'; text: string } | null;

export interface QuestionTypePlugin {
  id: QuestionTypeId;
  defaultSkill: string;
  check(question: Question, answer: UserAnswer): boolean;
}

export interface UnitDataBundle {
  meta: UnitMeta;
  words: readonly WordEntry[];
}

export interface EngineDataContext {
  units: Readonly<Record<string, UnitDataBundle>>;
  prepositionScenarios: readonly PrepositionScenario[];
}
