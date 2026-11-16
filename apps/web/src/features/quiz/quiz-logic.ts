import type { QuizDefinition, QuizQuestion } from '@reino/course-sdk';

/** The learner's answer to one question, by kind of question. */
export type QuizAnswer =
  | { readonly type: 'choice'; readonly selected: readonly string[] }
  | { readonly type: 'order'; readonly order: readonly string[] }
  | { readonly type: 'fill-command'; readonly values: Readonly<Record<string, string>> };

/** Trims and collapses whitespace, as the contract says blanks are compared. */
export function normalizeBlank(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function isBlankCorrect(
  blank: { readonly accepted: readonly string[]; readonly caseSensitive?: boolean | undefined },
  value: string,
): boolean {
  const caseSensitive = blank.caseSensitive ?? true;
  const fold = (text: string): string =>
    caseSensitive ? normalizeBlank(text) : normalizeBlank(text).toLowerCase();
  const given = fold(value);
  return given !== '' && blank.accepted.some((accepted) => fold(accepted) === given);
}

/** Whether an answer is right. An answer of another kind than the question is wrong. */
export function isAnswerCorrect(question: QuizQuestion, answer: QuizAnswer): boolean {
  if (question.type === 'choice') {
    if (answer.type !== 'choice') return false;
    const correct = question.options.filter((option) => option.correct).map((option) => option.id);
    const selected = new Set(answer.selected);
    return selected.size === correct.length && correct.every((id) => selected.has(id));
  }
  if (question.type === 'order') {
    if (answer.type !== 'order') return false;
    return (
      answer.order.length === question.steps.length &&
      question.steps.every((step, index) => answer.order[index] === step.id)
    );
  }
  if (answer.type !== 'fill-command') return false;
  return question.blanks.every((blank) => isBlankCorrect(blank, answer.values[blank.id] ?? ''));
}

/** Whether an answer has enough in it to be submitted. */
export function isAnswerComplete(question: QuizQuestion, answer: QuizAnswer): boolean {
  if (answer.type === 'choice') return answer.selected.length > 0;
  if (answer.type === 'order') return true;
  return (
    question.type === 'fill-command' &&
    question.blanks.every((blank) => normalizeBlank(answer.values[blank.id] ?? '') !== '')
  );
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** Deterministic shuffle (same seed, same order): stable across renders and testable. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let state = hash(seed) || 1;
  const random = (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    result[i] = result[j] as T;
    result[j] = a;
  }
  return result;
}

/**
 * Initial order of the steps of an "order" question: shuffled, and never the right order (the
 * declared order is the answer).
 */
export function initialOrder(
  question: Extract<QuizQuestion, { type: 'order' }>,
  seed: string,
): string[] {
  const ids = question.steps.map((step) => step.id);
  const shuffled = seededShuffle(ids, `${seed}:${question.id}`);
  if (shuffled.every((id, index) => id === ids[index])) {
    const first = shuffled.shift();
    if (first !== undefined) shuffled.push(first);
  }
  return shuffled;
}

/** An empty answer for a question. */
export function emptyAnswer(question: QuizQuestion, seed: string): QuizAnswer {
  if (question.type === 'choice') return { type: 'choice', selected: [] };
  if (question.type === 'order') return { type: 'order', order: initialOrder(question, seed) };
  return { type: 'fill-command', values: {} };
}

/** Questions of an attempt: shuffled when the quiz asks for it. */
export function questionsForAttempt(quiz: QuizDefinition, seed: string): QuizQuestion[] {
  return quiz.shuffleQuestions === true ? seededShuffle(quiz.questions, seed) : [...quiz.questions];
}

export type TemplatePart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'blank'; readonly id: string };

/** Splits a fill-command template into literal text and `[[blank-id]]` blanks. */
export function splitTemplate(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let last = 0;
  for (const match of template.matchAll(/\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\]\]/g)) {
    if (match.index > last) parts.push({ type: 'text', text: template.slice(last, match.index) });
    parts.push({ type: 'blank', id: match[1] ?? '' });
    last = match.index + match[0].length;
  }
  if (last < template.length) parts.push({ type: 'text', text: template.slice(last) });
  return parts;
}

export interface QuizScore {
  readonly correct: number;
  readonly total: number;
  /** Fraction of right answers, 0 to 1. */
  readonly score: number;
  readonly passed: boolean;
}

export function scoreQuiz(quiz: QuizDefinition, results: readonly boolean[]): QuizScore {
  const total = quiz.questions.length;
  const correct = results.filter(Boolean).length;
  const score = total === 0 ? 0 : correct / total;
  return { correct, total, score, passed: score >= quiz.passThreshold };
}
