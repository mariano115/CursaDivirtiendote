import {
  decodeReceipt,
  type ProgressEventOf,
  type ProgressEvent,
  type VerificationReceipt,
} from '@reino/course-sdk';

type Completed = ProgressEventOf<'mission.completed'>;
type Teardown = ProgressEventOf<'teardown.verified'>;

export interface CompletionFact {
  readonly event: Completed;
  /** No hint revealed before the completion (neither in `hint.used` nor in `hintsUsed`). */
  readonly withoutHints: boolean;
}

export interface ReceiptFact {
  readonly event: Completed | Teardown;
  readonly receipt: VerificationReceipt;
}

/** What the events of one course say, one entry per first occurrence. Input must be sorted. */
export interface CourseFacts {
  /** First `mission.completed` per mission: later ones never count. */
  readonly completions: ReadonlyMap<string, CompletionFact>;
  /** First `teardown.verified` per mission. */
  readonly teardowns: ReadonlyMap<string, Teardown>;
  readonly answers: ReadonlyMap<string, readonly ProgressEventOf<'quiz.answered'>[]>;
  /** Distinct hints revealed, per mission (first `hint.used` per hint id). */
  readonly hints: ReadonlyMap<string, ReadonlyMap<string, ProgressEventOf<'hint.used'>>>;
  readonly steps: ReadonlyMap<string, ReadonlySet<string>>;
  readonly selfChecks: ReadonlyMap<string, ReadonlySet<string>>;
  /** Last recorded value per setting key. */
  readonly settings: Readonly<Record<string, string>>;
  /** First `badge.earned` per badge. */
  readonly badges: ReadonlyMap<string, ProgressEventOf<'badge.earned'>>;
  /** Decodable receipts carried by completions and teardowns. */
  readonly receipts: readonly ReceiptFact[];
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}

export function collectFacts(events: readonly ProgressEvent[]): CourseFacts {
  const completions = new Map<string, CompletionFact>();
  const teardowns = new Map<string, Teardown>();
  const answers = new Map<string, ProgressEventOf<'quiz.answered'>[]>();
  const hints = new Map<string, Map<string, ProgressEventOf<'hint.used'>>>();
  const steps = new Map<string, Set<string>>();
  const selfChecks = new Map<string, Set<string>>();
  const settings: Record<string, string> = {};
  const badges = new Map<string, ProgressEventOf<'badge.earned'>>();
  const receipts: ReceiptFact[] = [];

  const addReceipt = (event: Completed | Teardown, encoded: string | undefined): void => {
    if (encoded === undefined) return;
    const decoded = decodeReceipt(encoded);
    if (decoded.ok) receipts.push({ event, receipt: decoded.receipt });
  };

  for (const event of events) {
    switch (event.type) {
      case 'mission.completed':
        if (!completions.has(event.missionId)) {
          const revealed = hints.get(event.missionId)?.size ?? 0;
          completions.set(event.missionId, {
            event,
            withoutHints: revealed === 0 && (event.hintsUsed ?? 0) === 0,
          });
        }
        addReceipt(event, event.receipt);
        break;
      case 'teardown.verified':
        if (!teardowns.has(event.missionId)) teardowns.set(event.missionId, event);
        addReceipt(event, event.receipt);
        break;
      case 'quiz.answered':
        push(answers, event.missionId, event);
        break;
      case 'hint.used': {
        const byHint = hints.get(event.missionId) ?? new Map<string, typeof event>();
        if (!byHint.has(event.hintId)) byHint.set(event.hintId, event);
        hints.set(event.missionId, byHint);
        break;
      }
      case 'terminal.step-completed': {
        const done = steps.get(event.missionId) ?? new Set<string>();
        done.add(event.stepId);
        steps.set(event.missionId, done);
        break;
      }
      case 'self-check.declared': {
        const done = selfChecks.get(event.missionId) ?? new Set<string>();
        done.add(event.selfCheckId);
        selfChecks.set(event.missionId, done);
        break;
      }
      case 'setting.recorded':
        settings[event.key] = event.value;
        break;
      case 'badge.earned':
        if (!badges.has(event.badgeId)) badges.set(event.badgeId, event);
        break;
    }
  }
  return { completions, teardowns, answers, hints, steps, selfChecks, settings, badges, receipts };
}
