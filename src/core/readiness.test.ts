import { describe, expect, it } from 'vitest';
import { defaultState } from './state';
import { readinessSummary } from './readiness';
import type { Activity, ActivityType, Outcome } from './types';
import type { SimulationRecord } from './practiceTypes';

const timer = { startedAt: null, accumulatedMs: 0, running: false };
let sequence = 0;
function done(
  slug: string,
  type: ActivityType,
  completedAt: string,
  outcome?: Outcome,
  options: { totalMs?: number; approachMs?: number; hintsUsed?: number } = {},
): Activity {
  sequence += 1;
  return {
    id: `${type}-${slug}-${sequence}`,
    slug,
    type,
    dueDate: completedAt,
    status: 'done',
    timer,
    createdAt: completedAt,
    completedAt,
    ...(outcome === undefined ? {} : { outcome }),
    ...(options.totalMs === undefined ? {} : { totalMs: options.totalMs }),
    ...(options.approachMs === undefined ? {} : { approachMs: options.approachMs }),
    ...(options.hintsUsed === undefined ? {} : { hintsUsed: options.hintsUsed }),
  };
}

describe('readinessSummary', () => {
  it('uses explicit solo outcomes, keeps missing outcomes in denominators, and compares first work with repeats', () => {
    const state = defaultState('2025-01-01');
    state.activities = [
      done('two-sum', 'new', '2025-01-01', 'solo', { totalMs: 30 * 60_000, approachMs: 10 * 60_000 }),
      done('two-sum', 'recall', '2025-01-02', 'solo', { totalMs: 20 * 60_000, approachMs: 5 * 60_000, hintsUsed: 1 }),
      done('valid-anagram', 'new', '2025-01-02'),
      done('group-anagrams', 'new', '2025-01-02', 'hint'),
    ];

    const summary = readinessSummary(state, '2025-01-03');

    expect(summary.solo).toMatchObject({ total: 4, rated: 3, solo: 1, missing: 1 });
    expect(summary.solo.soloRate).toBeCloseTo(1 / 3);
    expect(summary.familiarity.unfamiliar).toMatchObject({ total: 3, rated: 2, solo: 1, missing: 1 });
    expect(summary.familiarity.repeat).toMatchObject({ total: 1, rated: 1, solo: 0, missing: 0 });
    expect(summary.speed.medianMinutes).toBe(25);
    expect(summary.speed.medianApproachMinutes).toBe(7.5);
    expect(summary.speed.approachRate).toBe(1);
  });

  it('distinguishes learned, reviewed, mastered and retained evidence and keeps mock identities private', () => {
    const state = defaultState('2025-01-01');
    state.activities = [
      done('two-sum', 'new', '2025-01-01', 'hint'),
      done('two-sum', 'recall', '2025-01-02', 'solo'),
      done('two-sum', 'blind', '2025-01-03', 'solo'),
      { ...done('two-sum', 'blind', '2025-02-15', 'solo'), id: 'blind:two-sum:retention-45:2025-02-15' },
      done('group-anagrams', 'new', '2025-01-01', 'solution'),
      done('group-anagrams', 'recall', '2025-01-02', 'hint'),
    ];
    const mock: SimulationRecord = {
      id: 'mock-1', createdAt: Date.parse('2025-01-01T10:00:00Z'), endedAt: Date.parse('2025-01-01T10:30:00Z'),
      slug: 'contains-duplicate', mode: 'global', outcome: 'solved', durationMs: 30 * 60_000, targetMinutes: 35,
      reflection: '', checklist: { clarify: true, examples: true, bruteForce: true, optimize: true, complexity: true, code: true, test: true, communicate: true },
    };
    state.simulations = { [mock.id]: mock };

    expect(readinessSummary(state, '2025-01-05').statuses.retained).toBe(0);
    const summary = readinessSummary(state, '2025-02-15');

    expect(summary.statuses).toEqual({ learned: 2, reviewed: 2, mastered: 1, retained: 1 });
    expect(summary.transfer.total).toBe(0);
    state.activities.push(done('3sum', 'new', '2025-02-16', 'solo'));
    expect(readinessSummary(state, '2025-02-16').transfer).toMatchObject({ total: 1, rated: 1, solo: 1 });
    expect(summary.retention).toMatchObject({ blindAttempts: 2, retainedProblems: 1, solo: 2 });
    expect(summary.mocks).toMatchObject({ completed: 1, rated: 1, solo: 1, missing: 0, medianMinutes: 30 });
    expect(JSON.stringify(summary)).not.toContain('contains-duplicate');
  });

  it('shows category weakness evidence and suggests non-reserved related practice', () => {
    const state = defaultState('2025-01-01');
    state.activities = [
      done('group-anagrams', 'new', '2025-01-01', 'solution'),
      done('group-anagrams', 'recall', '2025-01-02', 'hint'),
      done('two-sum', 'new', '2025-01-01', 'solo'),
    ];

    const summary = readinessSummary(state, '2025-01-03');
    const arrays = summary.categories.find((category) => category.category === 'Arrays & Hashing');

    expect(arrays).toMatchObject({ problems: 2, total: 3, rated: 3, solo: 1, missing: 0 });
    expect(summary.weaknesses[0]?.category).toBe('Arrays & Hashing');
    expect(summary.weaknesses[0]?.recommendation).toContain('Arrays & Hashing');
    expect(summary.suggestions.length).toBeGreaterThan(0);
    expect(summary.suggestions.every((suggestion) => suggestion.slug !== 'contains-duplicate')).toBe(true);
  });
});
