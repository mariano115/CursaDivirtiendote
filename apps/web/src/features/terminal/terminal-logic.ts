import {
  interpolate,
  matchesCommand,
  normalizeCommand,
  type SimulatedOutput,
  type TerminalScenario,
  type TerminalStep,
} from '@reino/course-sdk';

/** What the simulated terminal answers to one typed command. Nothing is ever executed. */
export type TerminalResult =
  | { readonly kind: 'empty' }
  /** The command completes the current step. */
  | { readonly kind: 'step'; readonly step: TerminalStep; readonly output: SimulatedOutput }
  /** A plausible mistake the scenario foresaw, with its own output and feedback. */
  | {
      readonly kind: 'trap';
      readonly trap: NonNullable<TerminalStep['traps']>[number];
      readonly output: SimulatedOutput;
    }
  /** A command accepted at any time that does not advance. */
  | { readonly kind: 'ambient'; readonly output: SimulatedOutput }
  | { readonly kind: 'unknown' };

function fill(output: SimulatedOutput, values: Readonly<Record<string, string>>): SimulatedOutput {
  return {
    ...(output.stdout === undefined ? {} : { stdout: interpolate(output.stdout, values) }),
    ...(output.stderr === undefined ? {} : { stderr: interpolate(output.stderr, values) }),
    ...(output.exitCode === undefined ? {} : { exitCode: output.exitCode }),
  };
}

/**
 * Evaluates a typed command against the scenario data: the matchers of the current step first,
 * then its traps, then the ambient commands. `values` are the placeholder values
 * (`terminalPlaceholderValues`). Pure.
 */
export function evaluateCommand(
  scenario: TerminalScenario,
  stepIndex: number,
  input: string,
  values: Readonly<Record<string, string>>,
): TerminalResult {
  if (normalizeCommand(input) === '') return { kind: 'empty' };
  const step = scenario.steps[stepIndex];
  if (step !== undefined) {
    if (step.accept.some((matcher) => matchesCommand(matcher, input, values)))
      return { kind: 'step', step, output: fill(step.output, values) };
    const trap = step.traps?.find((candidate) => matchesCommand(candidate.match, input, values));
    if (trap !== undefined) return { kind: 'trap', trap, output: fill(trap.output, values) };
  }
  const ambient = scenario.ambient?.find((candidate) =>
    matchesCommand(candidate.match, input, values),
  );
  if (ambient !== undefined) return { kind: 'ambient', output: fill(ambient.output, values) };
  return { kind: 'unknown' };
}

/** Moves through the command history with the arrow keys. `index === history.length` is the draft. */
export function historyMove(
  history: readonly string[],
  index: number,
  direction: 'up' | 'down',
): number {
  if (direction === 'up') return Math.max(0, index - 1);
  return Math.min(history.length, index + 1);
}
