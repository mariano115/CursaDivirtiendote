import {
  allMissions,
  decodeReceipt,
  practiceOf,
  type CourseManifest,
  type ProgressEventOf,
  type ProgressEvent,
  type VerificationReceipt,
} from '@reino/course-sdk';

type Completed = ProgressEventOf<'mission.completed'>;
type Teardown = ProgressEventOf<'teardown.verified'>;

/** Why the XP of an event was trimmed or the event was left out (see ADR-0005). */
export type InconsistencyReason =
  /** `mission.completed` carried more XP than the manifest: counted as the manifest's XP. */
  | 'xp-capped'
  /** `teardown.verified` of a mission that defines no cleanup: ignored. */
  | 'teardown-not-defined'
  /** `teardown.verified` of a mission that is not completed (or completed later): ignored. */
  | 'teardown-before-completion'
  /** `teardown.verified` carried more bonus than the manifest: counted as the manifest's bonus. */
  | 'bonus-capped';

/** An event whose data does not agree with the manifest; it was trimmed or ignored. */
export interface Inconsistency {
  readonly event: ProgressEvent;
  readonly reason: InconsistencyReason;
  /** XP the event contributes after the rule (0 when ignored). */
  readonly countedXp: number;
}

export interface CompletionFact {
  readonly event: Completed;
  /** XP that counts: `min(event.xp, manifest XP)`. */
  readonly xp: number;
  /** No hint revealed before the completion (neither in `hint.used` nor in `hintsUsed`). */
  readonly withoutHints: boolean;
}

export interface TeardownFact {
  readonly event: Teardown;
  /** Bonus that counts: `min(event.bonusXp, manifest bonus)`. */
  readonly bonusXp: number;
}

export interface VerificationFact {
  readonly event: ProgressEventOf<'verification.recorded'>;
  readonly receipt: VerificationReceipt;
}

/** What the events of one course say, one entry per first occurrence. Input must be sorted. */
export interface CourseFacts {
  /** First `mission.completed` per mission: later ones never count. */
  readonly completions: ReadonlyMap<string, CompletionFact>;
  /** First valid `teardown.verified` per mission (mission defines a cleanup and is completed). */
  readonly teardowns: ReadonlyMap<string, TeardownFact>;
  readonly answers: ReadonlyMap<string, readonly ProgressEventOf<'quiz.answered'>[]>;
  /** Distinct hints revealed, per mission (first `hint.used` per hint id). */
  readonly hints: ReadonlyMap<string, ReadonlyMap<string, ProgressEventOf<'hint.used'>>>;
  readonly steps: ReadonlyMap<string, ReadonlySet<string>>;
  readonly selfChecks: ReadonlyMap<string, ReadonlySet<string>>;
  /** Last recorded value per setting key. */
  readonly settings: Readonly<Record<string, string>>;
  /** First `badge.earned` per badge. */
  readonly badges: ReadonlyMap<string, ProgressEventOf<'badge.earned'>>;
  /** Every accepted receipt (`verification.recorded`), re-verifications included, decodable ones only. */
  readonly verifications: readonly VerificationFact[];
  /** Every `verification.recorded` event per mission, decodable or not. */
  readonly verificationCounts: ReadonlyMap<string, number>;
  /** Events trimmed or ignored because they disagree with the manifest. */
  readonly inconsistencies: readonly Inconsistency[];
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}

/**
 * Reads the events of one course (sorted, deduplicated, non-orphan) against its manifest. XP is
 * `min(event, manifest)` and a cleanup only counts if the mission defines one and was completed
 * (at or before the cleanup). Completing a mission with unmet prerequisites still counts.
 */
export function collectFacts(
  course: CourseManifest,
  events: readonly ProgressEvent[],
): CourseFacts {
  const missionsById = new Map(allMissions(course).map((mission) => [mission.id, mission]));
  const inconsistencies: Inconsistency[] = [];
  const pendingTeardowns: Teardown[] = [];
  const completions = new Map<string, CompletionFact>();
  const teardowns = new Map<string, TeardownFact>();
  const answers = new Map<string, ProgressEventOf<'quiz.answered'>[]>();
  const hints = new Map<string, Map<string, ProgressEventOf<'hint.used'>>>();
  const steps = new Map<string, Set<string>>();
  const selfChecks = new Map<string, Set<string>>();
  const settings: Record<string, string> = {};
  const badges = new Map<string, ProgressEventOf<'badge.earned'>>();
  const verifications: VerificationFact[] = [];
  const verificationCounts = new Map<string, number>();

  for (const event of events) {
    switch (event.type) {
      case 'mission.completed':
        if (!completions.has(event.missionId)) {
          const revealed = hints.get(event.missionId)?.size ?? 0;
          const manifestXp = missionsById.get(event.missionId)?.xp ?? 0;
          const xp = Math.max(0, Math.min(event.xp, manifestXp));
          if (xp < event.xp) inconsistencies.push({ event, reason: 'xp-capped', countedXp: xp });
          completions.set(event.missionId, {
            event,
            xp,
            withoutHints: revealed === 0 && (event.hintsUsed ?? 0) === 0,
          });
        }
        break;
      case 'teardown.verified':
        pendingTeardowns.push(event); // needs the completions, so it is resolved after the loop
        break;
      case 'verification.recorded': {
        verificationCounts.set(event.missionId, (verificationCounts.get(event.missionId) ?? 0) + 1);
        const decoded = decodeReceipt(event.receipt);
        if (decoded.ok) verifications.push({ event, receipt: decoded.receipt });
        break;
      }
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
  for (const event of pendingTeardowns) {
    const mission = missionsById.get(event.missionId);
    const defined = mission === undefined ? undefined : practiceOf(mission)?.teardown;
    if (defined === undefined) {
      inconsistencies.push({ event, reason: 'teardown-not-defined', countedXp: 0 });
      continue;
    }
    const completion = completions.get(event.missionId);
    if (completion === undefined || Date.parse(completion.event.at) > Date.parse(event.at)) {
      inconsistencies.push({ event, reason: 'teardown-before-completion', countedXp: 0 });
      continue;
    }
    if (teardowns.has(event.missionId)) continue; // a repetition: only the first one counts
    const bonusXp = Math.max(0, Math.min(event.bonusXp, defined.bonusXp));
    if (bonusXp < event.bonusXp) {
      inconsistencies.push({ event, reason: 'bonus-capped', countedXp: bonusXp });
    }
    teardowns.set(event.missionId, { event, bonusXp });
  }
  return {
    completions,
    teardowns,
    answers,
    hints,
    steps,
    selfChecks,
    settings,
    badges,
    verifications,
    verificationCounts,
    inconsistencies,
  };
}
