/**
 * Pure state transitions behind the UI actions. Each takes the current `AppState` (and the
 * current timestamp where time matters) and returns the next one; storage lives in `storage.ts`.
 */
import {
  REVIEW_STRENGTH,
  createActivity,
  findActivity,
  isReviewType,
  markApproachFound,
  updateActivity,
} from '../core/activities';
import { addDays, compareDates, diffDays, isValidDateString, localDateFromTimestamp, trainingDateFromTimestamp } from '../core/dates';
import { materializePlan, planDay } from '../core/planner';
import { isBonusProblem } from '../data/bonus';
import { getCatalogProblem, getProblem } from '../data/neetcode150';
import { postponeInQueue, programQueue } from '../core/queue';
import { applyOutcome, backfillBenchmarkReviews, scheduleReview, simplifyBonusReviews } from '../core/reviews';
import { MAX_HINTS, validateState } from '../core/state';
import { createTimer, pauseTimer, resumeTimer, startTimer } from '../core/timer';
import { MISTAKE_TAGS } from '../core/types';
import type { Activity, AppState, Difficulty, MistakeTag, Note, Outcome, ReviewType, Settings } from '../core/types';

/**
 * One-time repair of the 0.21.0 "pause", which moved `startDate` a week forward (16 to 23 October 2026) and planned
 * work with it. Puts the start back and records the week off as a break. Work finished before the stored start date
 * is what shows the date was moved.
 */
export function needsPauseRepair(state: AppState): boolean {
  return state.settings.startDate === '2026-10-23' && state.settings.breaks === undefined &&
    state.activities.some((a) => a.status === 'done' && a.completedAt !== undefined && a.completedAt < '2026-10-23');
}

export function repairPauseShift(state: AppState): AppState {
  if (!needsPauseRepair(state)) return state;
  const activities = state.activities.map((a) => {
    if (a.daily || a.status !== 'planned' || a.dueDate < '2026-12-16') return a;
    if ((a.type === 'new' || a.type === 'benchmark') && a.dueDate <= '2026-12-23') return { ...a, dueDate: '2026-12-22' };
    // The pause added 7 days; the break is 6.
    return a.dueDate >= '2026-12-23' ? { ...a, dueDate: addDays(a.dueDate, -1) } : a;
  });
  return validateState({
    ...state,
    activities: withoutDuplicateCards(activities),
    settings: { ...state.settings, startDate: '2026-10-16', breaks: [{ from: '2026-12-16', until: '2026-12-22' }] },
  });
}

/** Persists the activities of today's plan (new problems, benchmarks, bonus) so timers can persist. */
export function materializeToday(state: AppState, now: number): AppState {
  const backfilled = simplifyBonusReviews(backfillBenchmarkReviews(repairDailyActivities(repairPauseShift(state))));
  return materializePlan(backfilled, planDay(backfilled, trainingDateFromTimestamp(now)));
}

/** Slugs of daily attempts saved before activities were flagged `daily`: outside every catalog, started as extra practice. */
function unflaggedDailySlugs(state: AppState): Set<string> {
  const slugs = new Set<string>();
  for (const a of state.activities) {
    if (a.type === 'new' && a.extra && !a.daily && !getCatalogProblem(a.slug)) slugs.add(a.slug);
  }
  return slugs;
}

export function needsDailyRepair(state: AppState): boolean {
  const slugs = unflaggedDailySlugs(state);
  return slugs.size > 0 && state.activities.some((a) => slugs.has(a.slug) && !a.daily);
}

/**
 * Moves the attempts of a daily saved by an earlier build (0.19.0 / 0.19.1: they were plain extra practice and the
 * redo a normal review) into the daily card: every activity of the problem gets the `daily` flag.
 */
export function repairDailyActivities(state: AppState): AppState {
  if (!needsDailyRepair(state)) return state;
  const slugs = unflaggedDailySlugs(state);
  const known = state.extraProblems ?? {};
  const orphans = [...slugs].filter((slug) => known[slug] === undefined);
  const withInfo = orphans.length === 0 ? state : validateState({
    ...state,
    extraProblems: {
      ...known,
      ...Object.fromEntries(orphans.map((slug) => {
        const first = state.activities.find((a) => a.slug === slug)!;
        const title = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        return [slug, { title, difficulty: 'Medium' as const, tags: [], source: 'daily' as const, date: first.createdAt }];
      })),
    },
  });
  return {
    ...withInfo,
    activities: withInfo.activities.map((a) => (slugs.has(a.slug) && !a.daily ? { ...a, daily: true, extra: true } : a)),
  };
}

function requireOpen(state: AppState, id: string): Activity {
  const activity = findActivity(state, id);
  if (!activity) throw new Error(`Unknown activity: ${id}`);
  if (activity.status === 'done' || activity.status === 'skipped') {
    throw new Error(`Activity ${id} is already ${activity.status}`);
  }
  return activity;
}

/** Starts (or resumes) an activity. Only one timer runs at a time: others are paused. */
export function startActivity(state: AppState, id: string, now: number): AppState {
  requireOpen(state, id);
  const paused: AppState = {
    ...state,
    activities: state.activities.map((a) =>
      a.id !== id && a.timer.running ? { ...a, timer: pauseTimer(a.timer, now) } : a,
    ),
  };
  return updateActivity(paused, id, (a) => ({
    ...a,
    status: 'in_progress',
    timer: startTimer(a.timer, now),
  }));
}

export function pauseActivity(state: AppState, id: string, now: number): AppState {
  requireOpen(state, id);
  return updateActivity(state, id, (a) => ({ ...a, timer: pauseTimer(a.timer, now) }));
}

export function resumeActivity(state: AppState, id: string, now: number): AppState {
  const activity = requireOpen(state, id);
  if (activity.status !== 'in_progress') throw new Error(`Activity ${id} was not started`);
  return startActivity(state, id, now);
}

export function recordApproachFound(state: AppState, id: string, now: number): AppState {
  const activity = requireOpen(state, id);
  if (activity.status !== 'in_progress') throw new Error(`Activity ${id} was not started`);
  return updateActivity(state, id, (a) => markApproachFound(a, now));
}

export interface CompletionInput {
  outcome: Outcome;
  /** Overrides the timer-derived time (for example after forgetting to pause). */
  totalMs?: number;
  /** Optional expected training date (race guard). Cannot override the automatic 04:00 rule. */
  completedDate?: string;
  /** Optional fixed-vocabulary mistake tags selected in the finish form. */
  mistakeTags?: readonly MistakeTag[];
}

export function completeActivity(
  state: AppState,
  id: string,
  input: CompletionInput,
  now: number,
): AppState {
  requireOpen(state, id);
  const completedDate = trainingDateFromTimestamp(now);
  if (input.completedDate !== undefined && input.completedDate !== completedDate) {
    throw new Error('The training day changed at 04:00. Please save again; dates are assigned automatically.');
  }
  const mistakeTags = input.mistakeTags === undefined ? undefined : [...new Set(input.mistakeTags)];
  if (mistakeTags?.some((tag) => !(MISTAKE_TAGS as readonly string[]).includes(tag))) {
    throw new Error('Unknown mistake tag');
  }
  const completed = applyOutcome(state, id, {
    outcome: input.outcome,
    completedDate,
    now,
    ...(input.totalMs !== undefined ? { totalMs: input.totalMs } : {}),
  });
  return updateActivity(completed, id, (a) => ({
    ...a,
    completedAtMs: now,
    ...(mistakeTags && mistakeTags.length > 0 ? { mistakeTags } : {}),
  }));
}

/**
 * Skips an activity. A skipped review is never dropped (SPEC §4): unless it was optional practice,
 * the same review is planned again for tomorrow, following the one-review-per-problem-per-day merge rule.
 * Skipping a bonus offer postpones it (the planner suggests it again only behind the problems never skipped)
 * and also retires planned duplicates of that problem stored by older versions, so it is not offered again
 * through them.
 */
export function skipActivity(state: AppState, id: string, now: number): AppState {
  const activity = requireOpen(state, id);
  const today = trainingDateFromTimestamp(now);
  const retireTwins = activity.type === 'new' && isBonusProblem(activity.slug);
  // A skipped bonus is dated to the day it is skipped (not the day it was offered), so the Calendar and Logs do
  // not rewrite an earlier day. Bonus problems are never debt, so their due date has no other meaning.
  const skippedOne = updateActivity(state, id, (a) => ({
    ...a,
    status: 'skipped',
    timer: pauseTimer(a.timer, now),
    ...(retireTwins ? { dueDate: today } : {}),
  }));
  const skipped: AppState = retireTwins
    ? {
        ...skippedOne,
        activities: skippedOne.activities.map((a) =>
          a.type === 'new' && a.slug === activity.slug && a.status === 'planned'
            ? { ...a, status: 'skipped' as const, dueDate: today }
            : a,
        ),
      }
    : skippedOne;
  if (!isReviewType(activity.type) || activity.extra) return skipped;
  return {
    ...skipped,
    activities: scheduleReview(skipped.activities, {
      type: activity.type,
      slug: activity.slug,
      dueDate: addDays(today, 1),
      createdAt: today,
    }),
  };
}

/**
 * Records that hint number `level` (1 = nudge, 2 = insight, 3 = sketch) was revealed during an open
 * activity. Revealing a hint also counts the lower ones; revealing an earlier hint again changes nothing.
 */
export function revealHint(state: AppState, id: string, level: number): AppState {
  if (!Number.isInteger(level) || level < 1 || level > MAX_HINTS) {
    throw new Error(`Hint level must be an integer from 1 to ${MAX_HINTS}`);
  }
  const activity = requireOpen(state, id);
  if ((activity.hintsUsed ?? 0) >= level) return state;
  return updateActivity(state, id, (a) => ({ ...a, hintsUsed: level }));
}

/** How far ahead (in days from today) a review can be moved. */
export const MAX_MOVE_DAYS = 60;

/**
 * Moves a planned review to another day (today up to `MAX_MOVE_DAYS` ahead). The review keeps its type
 * and history; only its due date changes. If the problem already has a planned review on that day the
 * stronger one is kept (SPEC §3 merge rule) and the weaker one is marked skipped. A day on which that
 * problem's review is already in progress is rejected.
 */
export function rescheduleReview(state: AppState, id: string, newDate: string, now: number): AppState {
  const activity = findActivity(state, id);
  if (!activity) throw new Error(`Unknown activity: ${id}`);
  if (!isReviewType(activity.type) || activity.extra) {
    throw new Error('Only scheduled reviews can be moved to another day');
  }
  if (activity.status !== 'planned') throw new Error(`Activity ${id} is already ${activity.status}`);
  if (!isValidDateString(newDate)) throw new Error(`Invalid date: "${newDate}"`);
  const today = trainingDateFromTimestamp(now);
  if (compareDates(newDate, today) < 0) throw new Error('A review cannot be moved to a day in the past');
  if (compareDates(newDate, addDays(today, MAX_MOVE_DAYS)) > 0) {
    throw new Error(`A review can be moved at most ${MAX_MOVE_DAYS} days ahead`);
  }
  if (newDate === activity.dueDate) return state;
  const inProgress = state.activities.some(
    (a) =>
      a.id !== id &&
      a.slug === activity.slug &&
      a.status === 'in_progress' &&
      !a.extra &&
      isReviewType(a.type) &&
      a.dueDate === newDate,
  );
  if (inProgress) throw new Error('This problem already has a review in progress on that day');

  const moved: Activity = { ...activity, dueDate: newDate };
  const clash = state.activities.find(
    (a) =>
      a.id !== id &&
      a.slug === activity.slug &&
      a.status === 'planned' &&
      !a.extra &&
      isReviewType(a.type) &&
      a.dueDate === newDate,
  );
  const strength = (a: Activity): number => REVIEW_STRENGTH[a.type as ReviewType];
  const loserId = clash ? (strength(clash) >= strength(moved) ? moved.id : clash.id) : null;
  return {
    ...state,
    activities: state.activities.map((a) => {
      const next = a.id === id ? moved : a;
      return next.id === loserId ? { ...next, status: 'skipped' as const } : next;
    }),
  };
}

/**
 * Postpones a new problem: it is skipped for now (history is kept, marked `postponed`) and moved back in
 * the queue behind the next two problems, so the planner offers it again later. It never leaves the program.
 */
export function postponeNew(state: AppState, id: string, now: number): AppState {
  const activity = requireOpen(state, id);
  if (activity.type !== 'new' || activity.extra || isBonusProblem(activity.slug)) {
    throw new Error('Only new problems from the queue can be postponed');
  }
  const finished = new Set(
    state.activities
      .filter((a) => a.type === 'new' && (a.status === 'done' || (a.status === 'skipped' && !a.postponed)))
      .map((a) => a.slug),
  );
  finished.delete(activity.slug);
  const queue = postponeInQueue(programQueue(state), activity.slug, finished);
  const postponed = updateActivity(state, id, (a) => ({
    ...a,
    status: 'skipped',
    postponed: true,
    timer: pauseTimer(a.timer, now),
  }));
  return { ...postponed, queue };
}

/**
 * Starts practice on a problem that is not part of today's plan (for example one opened on LeetCode).
 * A problem that was never completed becomes an extra `new` (finishing it starts its review cycle);
 * a learned one becomes an extra `resolve`. Extra practice is optional: skipping it never plans a
 * follow-up. Returns the id of the started activity, which is the plan's own activity when the
 * problem is already planned today.
 */
export function startExtraPractice(
  state: AppState,
  slug: string,
  now: number,
): { state: AppState; activityId: string } {
  if (!getProblem(slug)) throw new Error(`"${slug}" is not in the NeetCode 150 list`);
  const today = trainingDateFromTimestamp(now);
  const materialized = materializeToday(state, now);
  const todayPlan = planDay(materialized, today);
  const planned = [...todayPlan.items, ...todayPlan.bonuses, ...todayPlan.missedBenchmarks].find(
    (item) =>
      item.activity.slug === slug &&
      (item.activity.status === 'planned' || item.activity.status === 'in_progress'),
  );
  if (planned) {
    return { state: startActivity(materialized, planned.activity.id, now), activityId: planned.activity.id };
  }
  const learned = materialized.activities.some(
    (a) => a.slug === slug && a.type === 'new' && a.status === 'done',
  );
  const activity = createActivity(materialized.activities, {
    type: learned ? 'resolve' : 'new',
    slug,
    dueDate: today,
    createdAt: today,
    extra: true,
  });
  const withActivity = { ...materialized, activities: [...materialized.activities, activity] };
  return { state: startActivity(withActivity, activity.id, now), activityId: activity.id };
}

/** A LeetCode daily as read from LeetCode (`parseDailyResponse`). */
export interface DailyInput {
  slug: string;
  title: string;
  difficulty: Difficulty;
  tags: readonly string[];
  /** LeetCode's date, UTC (YYYY-MM-DD). */
  date: string;
}

/**
 * Starts the LeetCode daily as optional extra practice. A daily that is already a NeetCode 150 problem simply
 * starts that problem. Any other one is stored in `state.extraProblems` first (its title, difficulty and tags), so
 * the timer, Finish form, Logs and Calendar can show it. It never changes the plan, pace or program counter; see
 * `applyOutcome` for its light review.
 */
export function startDaily(state: AppState, daily: DailyInput, now: number): { state: AppState; activityId: string } {
  let next = state;
  if (!getCatalogProblem(daily.slug)) {
    next = validateState({
      ...state,
      extraProblems: {
        ...state.extraProblems,
        [daily.slug]: { title: daily.title, difficulty: daily.difficulty, tags: [...daily.tags], source: 'daily', date: daily.date },
      },
    });
  }
  if (getCatalogProblem(daily.slug)) return startExtraPractice(next, daily.slug, now);
  // Outside the NeetCode 150: a daily attempt, kept out of Today's activities (it shows in the daily card).
  const today = trainingDateFromTimestamp(now);
  const open = next.activities.find((a) => a.daily && a.slug === daily.slug && a.status === 'in_progress');
  if (open) return { state: next, activityId: open.id };
  const repeated = next.activities.some((a) => a.daily && a.slug === daily.slug && a.type === 'new' && a.status === 'done');
  const activity = createActivity(next.activities, {
    type: repeated ? 'rebuild' : 'new',
    slug: daily.slug,
    dueDate: today,
    createdAt: today,
    daily: true,
  });
  const withActivity = { ...next, activities: [...next.activities, activity] };
  return { state: startActivity(withActivity, activity.id, now), activityId: activity.id };
}

export interface NoteFields {
  trigger: string;
  principle: string;
  pitfall: string;
  complexity: string;
  code: string;
}

export function saveNote(state: AppState, slug: string, fields: NoteFields, now: number): AppState {
  const note: Note = {
    slug,
    trigger: fields.trigger,
    principle: fields.principle,
    pitfall: fields.pitfall,
    complexity: fields.complexity,
    updatedAt: localDateFromTimestamp(now),
    ...(fields.code.trim() !== '' ? { code: fields.code } : {}),
  };
  return { ...state, notes: { ...state.notes, [slug]: note } };
}

export function toggleChecked(state: AppState, slug: string): AppState {
  const checked = { ...state.checked };
  if (checked[slug]) delete checked[slug];
  else checked[slug] = true;
  return { ...state, checked };
}

/** Applies a settings change; throws `StateValidationError` when the result is invalid. */
/** Unopened new or benchmark cards of several days can land on the same day: keep one per problem. */
function withoutDuplicateCards(activities: Activity[]): Activity[] {
  const seen = new Set<string>();
  return activities.filter((a) => {
    if (a.daily || a.status !== 'planned' || (a.type !== 'new' && a.type !== 'benchmark')) return true;
    const key = `${a.type}:${a.slug}:${a.dueDate}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Moves the unfinished work out of a break of `days` days that starts on `from`: reviews keep their spacing (they move
 * by the length of the break) and unopened new problems and benchmarks come back on `back`, the first day after it.
 */
function moveWork(activities: Activity[], from: string, days: number, back: string): Activity[] {
  return withoutDuplicateCards(activities.map((a) => {
    if (a.daily || a.status !== 'planned' || a.dueDate < from) return a;
    const dueDate = a.type === 'new' || a.type === 'benchmark' ? back : addDays(a.dueDate, days);
    return { ...a, dueDate };
  }));
}

/** Attempts still running restart from scratch after a break. */
function resetStarted(activities: Activity[]): Activity[] {
  return activities.map((a) => {
    if (a.daily || a.status !== 'in_progress') return a;
    const { approachMs: _approach, hintsUsed: _hints, ...rest } = a;
    return { ...rest, status: 'planned', timer: createTimer() };
  });
}

/**
 * Takes a break from `from` (today or earlier) until `until`, the first day back (absent: until `endBreak`). Break
 * days do not count: program day numbers go on where they stopped, and past days keep theirs.
 */
export function startBreak(state: AppState, now: number, from: string, until?: string): AppState {
  const today = trainingDateFromTimestamp(now);
  if (!isValidDateString(from) || from > today || from < state.settings.startDate) {
    throw new Error('A break starts today or on an earlier day of the program.');
  }
  if (until !== undefined && (!isValidDateString(until) || until <= from)) {
    throw new Error('The first day back must be after the start of the break.');
  }
  const breaks = state.settings.breaks ?? [];
  if (breaks.some((b) => (b.until === undefined || from < b.until) && (until === undefined || b.from < until))) {
    throw new Error('This overlaps another break.');
  }
  let activities = resetStarted(state.activities);
  // The length of an open break is only known when it ends.
  if (until !== undefined) {
    activities = moveWork(activities, from, diffDays(from, until), until > today ? until : today);
  }
  return validateState({
    ...state,
    activities,
    settings: { ...state.settings, breaks: [...breaks, until === undefined ? { from } : { from, until }] },
  });
}

/** Ends the break covering today: today counts again. */
export function endBreak(state: AppState, now: number): AppState {
  const today = trainingDateFromTimestamp(now);
  const breaks = state.settings.breaks ?? [];
  const current = breaks.find((b) => today >= b.from && (b.until === undefined || today < b.until));
  if (current === undefined) return state;
  const others = breaks.filter((b) => b !== current);
  // A break ended on its first day never happened.
  const next = current.from === today ? others : [...others, { from: current.from, until: today }];
  const activities = current.until === undefined
    ? moveWork(state.activities, current.from, diffDays(current.from, today), today)
    : moveWork(state.activities, current.until, -diffDays(today, current.until), today);
  return validateState({ ...state, activities, settings: { ...state.settings, breaks: next } });
}

/** Forgets a break entered by mistake: its days count again. Due dates already moved stay where they are. */
export function removeBreak(state: AppState, from: string): AppState {
  const breaks = (state.settings.breaks ?? []).filter((b) => b.from !== from);
  return validateState({ ...state, settings: { ...state.settings, breaks } });
}

export function updateSettings(state: AppState, change: Partial<Settings>): AppState {
  return validateState({ ...state, settings: { ...state.settings, ...change } });
}

export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2);
}
