export { generateExamFromBlueprint } from './blueprint';
export {
  buildDictationSlots,
  type CrossUnitDictationWord,
  checkDictationAnswer,
  createCrossUnitDictationSession,
  createDictationSession,
  type DictationCheckResult,
  type DictationItem,
  type DictationLetterFeedback,
  type DictationSlot,
  normalizeDictationText,
} from './dictation';
export {
  checkQuestionAnswer,
  getQuestionTypePlugin,
  listQuestionTypePlugins,
} from './question-types/registry';
export { createDefaultRng, createRng, type Rng } from './rng';
export {
  calculateStarsEarned,
  type QuestionResult,
  type QuizAttemptScore,
  type SkillScore,
  scoreQuizAttempt,
} from './scoring';
export {
  generateSpecialPractice,
  type SpecialActivityId,
} from './special-practice';
export type {
  ChoiceOption,
  EngineDataContext,
  Question,
  QuestionTypeId,
  QuestionTypePlugin,
  QuestionVisual,
  TargetWordInfo,
  UnitDataBundle,
  UserAnswer,
} from './types';
export { generateUnitQuiz, type UnitQuizMode } from './unit-quiz';
export {
  articleFor,
  CATEGORY_NOUNS,
  COLOR_WORDS,
  getSentenceQA,
  isConcreteNoun,
  isNounWord,
  isPrepositionWord,
  isSeparatorChar,
  isSpellable,
  NON_NOUN_WORDS,
  PREP_EXPLANATION_TH,
  PREPOSITION_WORDS,
  type SentenceQA,
  SHAPE_COLOR_MAP,
  selectTargetWords,
} from './word-helpers';
