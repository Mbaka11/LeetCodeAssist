import { isBonusProblem } from '../data/bonus';
import {
  BONUS_REBUILD_OFFSETS,
  EXTRA_REBUILD_OFFSET,
  REVIEW_OFFSETS,
  REVIEW_STRENGTH,
  createActivity,
  findActivity,
  isReviewType,
} from './activities';
import { addDays, compareDates } from './dates';
import { isPromotedBonusActivity } from './training';
import { elapsedMs, pauseTimer } from './timer';
import type { Activity, ActivityType, AppState, Outcome, ProblemStatus, ReviewType } from './types';

export interface Completion {
  outcome: Outcome;
  /** Local calendar date (YYYY-MM-DD) on which the activity is completed. */
  completedDate: string;
  /** Current timestamp (ms); the activity timer is paused here. */
  now: number;
  /** Overrides the activity's recorded approach time. */
  approachMs?: number;
  /** Overrides the timer-derived total time. */
  totalMs?: number;
}

const CYCLE_TYPES: readonly ReviewType[] = ['recall', 'rebuild', 'resolve', 'blind'];

function isFailure(outcome: Outcome): boolean {
  return outcome === 'solution' || outcome === 'stuck';
}

function withStatus(state: AppState, slug: string, status: ProblemStatus): AppState {
  return { ...state, problemStatus: { ...state.problemStatus, [slug]: status } };
}

/** Marks planned activities of `slug` matching `predicate` as skipped (never deletes history). */
function skipPlanned(
  activities: readonly Activity[],
  slug: string,
  predicate: (activity: Activity) => boolean,
): Activity[] {
  return activities.map((a) =>
    a.slug === slug && a.status === 'planned' && predicate(a) ? { ...a, status: 'skipped' } : a,
  );
}

/**
 * Adds a review activity, enforcing "at most one review per problem per day": the stronger
 * of the existing planned review and the new one is kept, the other one is not scheduled
 * (or is marked skipped).
 */
export function scheduleReview(
  activities: readonly Activity[],
  params: { type: ReviewType; slug: string; dueDate: string; createdAt: string; daily?: boolean },
): Activity[] {
  const clashing = activities.filter(
    (a) =>
      a.slug === params.slug &&
      a.dueDate === params.dueDate &&
      a.status === 'planned' &&
      isReviewType(a.type),
  );
  const strength = REVIEW_STRENGTH[params.type];
  const strongestExisting = Math.max(
    0,
    ...clashing.map((a) => REVIEW_STRENGTH[a.type as ReviewType]),
  );
  if (strongestExisting >= strength) return [...activities];
  const clashingIds = new Set(clashing.map((a) => a.id));
  const remaining = activities.map((a) =>
    clashingIds.has(a.id) ? { ...a, status: 'skipped' as const } : a,
  );
  return [...remaining, createActivity(remaining, { ...params, type: params.type })];
}

function hasPlanned(activities: readonly Activity[], slug: string, type: ActivityType): boolean {
  return activities.some((a) => a.slug === slug && a.type === type && a.status === 'planned');
}

/**
 * Completes an activity and derives the follow-up activities and status changes (SPEC §3).
 * Pure: returns a new state. All offsets are measured from `completion.completedDate`.
 * Completing an already-done activity is a no-op.
 */
export function applyOutcome(state: AppState, activityId: string, completion: Completion): AppState {
  const activity = findActivity(state, activityId);
  if (!activity) throw new Error(`Unknown activity: ${activityId}`);
  if (activity.status === 'done') return state;

  const { outcome, completedDate, now } = completion;
  const timer = pauseTimer(activity.timer, now);
  const completed: Activity = {
    ...activity,
    status: 'done',
    timer,
    outcome,
    completedAt: completedDate,
    totalMs: completion.totalMs ?? elapsedMs(timer, now),
    ...(completion.approachMs !== undefined || activity.approachMs !== undefined
      ? { approachMs: completion.approachMs ?? activity.approachMs }
      : {}),
  };

  let activities = state.activities.map((a) => (a.id === activity.id ? completed : a));
  let next: AppState = state;
  const slug = activity.slug;
  const createdAt = completedDate;
  const schedule = (type: ReviewType, days: number): void => {
    activities = scheduleReview(activities, {
      type,
      slug,
      dueDate: addDays(completedDate, days),
      createdAt,
      ...(activity.daily ? { daily: true } : {}),
    });
  };

  // A completed review covers weaker reviews of the same problem that are already due.
  if (isReviewType(activity.type)) {
    const strength = REVIEW_STRENGTH[activity.type];
    activities = skipPlanned(
      activities,
      slug,
      (a) =>
        isReviewType(a.type) &&
        REVIEW_STRENGTH[a.type] < strength &&
        compareDates(a.dueDate, completedDate) <= 0,
    );
  }

  switch (activity.type) {
    case 'new':
    case 'benchmark': {
      if (activity.daily) {
        // The LeetCode daily is optional and apart from the program: solved alone it is finished; with a hint, the
        // solution or when stuck it comes back once as a rebuild. Nothing else is scheduled or skipped.
        if (outcome === 'solo') next = withStatus(next, slug, 'reviewed');
        else {
          schedule('rebuild', EXTRA_REBUILD_OFFSET);
          next = withStatus(next, slug, 'learning');
        }
        break;
      }
      // (Re)start the review cycle from the actual completion date. A benchmark is a real problem too.
      activities = skipPlanned(activities, slug, (a) =>
        (CYCLE_TYPES as readonly ActivityType[]).includes(a.type),
      );
      if (activity.type === 'new' && isBonusProblem(slug) && !isPromotedBonusActivity(activity)) {
        // A bonus problem is optional work: two rebuilds and nothing else (no recall, resolve or blind).
        for (const days of BONUS_REBUILD_OFFSETS) schedule('rebuild', days);
      } else if (activity.type === 'new' && next.extraProblems?.[slug] !== undefined) {
        // A problem outside the program (the LeetCode daily) comes back at most once: solved alone it is done,
        // otherwise one rebuild a few days later.
        if (outcome === 'solo') next = withStatus(next, slug, 'reviewed');
        else {
          schedule('rebuild', EXTRA_REBUILD_OFFSET);
          next = withStatus(next, slug, 'learning');
        }
      } else {
        schedule('recall', REVIEW_OFFSETS.recall);
        schedule('rebuild', REVIEW_OFFSETS.rebuild);
        schedule('resolve', REVIEW_OFFSETS.resolve);
        schedule('blind', REVIEW_OFFSETS.blind);
      }
      if ((next.problemStatus[slug] ?? 'untouched') === 'untouched') {
        next = withStatus(next, slug, 'learning');
      }
      break;
    }
    case 'recall':
    case 'rebuild': {
      if (activity.daily) {
        // The one redo of the daily: no retry, no further review.
        next = withStatus(next, slug, outcome === 'solo' ? 'reviewed' : 'consolidating');
        break;
      }
      if (isFailure(outcome)) {
        schedule('retry', 1);
        next = withStatus(next, slug, 'consolidating');
      } else if (activity.type === 'rebuild' && (isBonusProblem(slug) || next.extraProblems?.[slug] !== undefined) && outcome === 'solo' &&
        !hasPlanned(activities, slug, 'rebuild') && next.problemStatus[slug] !== 'mastered') {
        // The last rebuild of a bonus problem, done solo: the problem counts as reviewed.
        next = withStatus(next, slug, 'reviewed');
      }
      break;
    }
    case 'retry': {
      if (isFailure(outcome)) next = withStatus(next, slug, 'consolidating');
      break;
    }
    case 'resolve': {
      if (next.extraProblems?.[slug] !== undefined) {
        // A repeated daily is optional practice: it adds no further reviews.
        next = withStatus(next, slug, outcome === 'solo' ? 'reviewed' : 'consolidating');
      } else if (outcome === 'solo') {
        if (next.problemStatus[slug] !== 'mastered') next = withStatus(next, slug, 'reviewed');
        if (next.problemStatus[slug] !== 'mastered' && !hasPlanned(activities, slug, 'blind')) {
          // resolve-day + 14: blind stays 21 days after the original `new`.
          schedule('blind', 14);
        }
      } else {
        activities = skipPlanned(activities, slug, (a) =>
          a.type === 'rebuild' || a.type === 'resolve' || a.type === 'blind',
        );
        schedule('rebuild', 3);
        schedule('resolve', 7);
        schedule('blind', 21);
        next = withStatus(next, slug, 'consolidating');
      }
      break;
    }
    case 'blind': {
      if (outcome === 'solo') {
        next = withStatus(next, slug, 'mastered');
      } else {
        activities = skipPlanned(activities, slug, (a) => a.type === 'resolve');
        schedule('resolve', 7);
        next = withStatus(next, slug, 'consolidating');
      }
      break;
    }
  }

  return { ...next, activities };
}

/** Done benchmarks whose problem never entered the review cycle (completed before benchmarks were reviewed). */
function benchmarksToBackfill(state: AppState): Activity[] {
  const seen = new Set<string>();
  return state.activities.filter((a) => {
    if (a.type !== 'benchmark' || a.status !== 'done' || !a.completedAt || seen.has(a.slug)) return false;
    const inCycle = state.activities.some(
      (b) => b.slug === a.slug && ((CYCLE_TYPES as readonly ActivityType[]).includes(b.type) || b.type === 'new'),
    );
    if (inCycle) return false;
    seen.add(a.slug);
    return true;
  });
}

export function needsBenchmarkBackfill(state: AppState): boolean {
  return benchmarksToBackfill(state).length > 0;
}

/** Puts already-completed benchmark problems into the review cycle, counted from their completion date. */
export function backfillBenchmarkReviews(state: AppState): AppState {
  let next = state;
  for (const benchmark of benchmarksToBackfill(state)) {
    const completedDate = benchmark.completedAt!;
    let activities = next.activities;
    const schedule = (type: ReviewType, days: number): void => {
      activities = scheduleReview(activities, {
        type,
        slug: benchmark.slug,
        dueDate: addDays(completedDate, days),
        createdAt: completedDate,
      });
    };
    schedule('recall', REVIEW_OFFSETS.recall);
    schedule('rebuild', REVIEW_OFFSETS.rebuild);
    schedule('resolve', REVIEW_OFFSETS.resolve);
    schedule('blind', REVIEW_OFFSETS.blind);
    next = { ...next, activities };
    if ((next.problemStatus[benchmark.slug] ?? 'untouched') === 'untouched') {
      next = withStatus(next, benchmark.slug, 'learning');
    }
  }
  return next;
}

const FULL_CYCLE_ONLY: readonly ActivityType[] = ['recall', 'resolve', 'blind'];

/** Finished bonus problems that still have the old full review cycle planned (recall, resolve or blind). */
function bonusProblemsToSimplify(state: AppState): string[] {
  const slugs = new Set<string>();
  for (const a of state.activities) {
    if (a.status !== 'planned' || a.extra || !FULL_CYCLE_ONLY.includes(a.type) || !isBonusProblem(a.slug)) continue;
    if (state.activities.some((b) => b.slug === a.slug && b.type === 'new' && b.status === 'done' && !isPromotedBonusActivity(b))) slugs.add(a.slug);
  }
  return [...slugs];
}

export function needsBonusSimplify(state: AppState): boolean {
  return bonusProblemsToSimplify(state).length > 0;
}

/**
 * Moves bonus problems finished under the old rule (recall, rebuild, resolve, blind) to the two-rebuild rule:
 * the planned recall, resolve and blind are retired (marked skipped, never deleted) and the rebuilds are topped
 * up to two, counted from the completion date. Rebuilds already planned or done are kept.
 */
export function simplifyBonusReviews(state: AppState): AppState {
  let activities = state.activities;
  for (const slug of bonusProblemsToSimplify(state)) {
    const completed = activities
      .filter((a) => a.slug === slug && a.type === 'new' && a.status === 'done' && a.completedAt !== undefined)
      .map((a) => a.completedAt!)
      .sort()
      .at(-1)!;
    activities = skipPlanned(activities, slug, (a) => !a.extra && FULL_CYCLE_ONLY.includes(a.type));
    const have = activities.filter((a) => a.slug === slug && a.type === 'rebuild' && !a.extra &&
      (a.status === 'planned' || a.status === 'in_progress' || (a.status === 'done' && (a.completedAt ?? '') >= completed))).length;
    for (const days of BONUS_REBUILD_OFFSETS.slice(have)) {
      activities = scheduleReview(activities, { type: 'rebuild', slug, dueDate: addDays(completed, days), createdAt: completed });
    }
  }
  return activities === state.activities ? state : { ...state, activities };
}
