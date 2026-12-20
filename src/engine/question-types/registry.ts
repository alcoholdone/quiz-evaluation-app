import type { Question, QuestionTypeId, QuestionTypePlugin, UserAnswer } from '../types';

function checkChoiceAnswer(question: Question, answer: UserAnswer): boolean {
  if (answer?.kind !== 'choice') {
    return false;
  }
  const selected = question.options.find((opt) => opt.id === answer.optionId);
  return selected?.isCorrect === true;
}

function normalizeSpelling(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function checkSpellingAnswer(question: Question, answer: UserAnswer): boolean {
  if (answer?.kind !== 'spelling') {
    return false;
  }
  const expected = normalizeSpelling(question.expectedSpelling ?? question.targetWord.word);
  return expected.length > 0 && normalizeSpelling(answer.text) === expected;
}

const PLUGINS: readonly QuestionTypePlugin[] = [
  { id: 'audio', defaultSkill: 'Listening', check: checkChoiceAnswer },
  { id: 'visual_word', defaultSkill: 'Word Recognition', check: checkChoiceAnswer },
  { id: 'thai_image', defaultSkill: 'Visual Matching', check: checkChoiceAnswer },
  { id: 'spelling_scrambled', defaultSkill: 'Spelling & Phonics', check: checkSpellingAnswer },
  { id: 'sentence_qa', defaultSkill: 'Sentence Q&A', check: checkChoiceAnswer },
  { id: 'grammar_an', defaultSkill: 'Sentence Q&A', check: checkChoiceAnswer },
  { id: 'phonics_midterm', defaultSkill: 'Spelling & Phonics', check: checkChoiceAnswer },
  { id: 'grammar_midterm', defaultSkill: 'Sentence Q&A', check: checkChoiceAnswer },
  { id: 'fill_blank', defaultSkill: 'Grammar: Fill in the blank', check: checkChoiceAnswer },
];

const PLUGIN_MAP = new Map<QuestionTypeId, QuestionTypePlugin>(PLUGINS.map((p) => [p.id, p]));

export function getQuestionTypePlugin(type: QuestionTypeId): QuestionTypePlugin {
  const plugin = PLUGIN_MAP.get(type);
  if (!plugin) {
    throw new Error(`Unknown question type plugin: ${type}`);
  }
  return plugin;
}

export function listQuestionTypePlugins(): readonly QuestionTypePlugin[] {
  return PLUGINS;
}

export function checkQuestionAnswer(question: Question, answer: UserAnswer): boolean {
  return getQuestionTypePlugin(question.type).check(question, answer);
}
