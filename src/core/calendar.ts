/** Day-by-day view of the program for the Calendar (SPEC §6): planned, done and carried work per day. */
import { isPromotedBonusActivity } from './training';
import { isBonusProblem } from '../data/bonus';
import { COMPANIES } from '../data/companies';
import {
  BENCHMARKS,
  NEW_PROBLEMS_PER_DAY,
  PROGRAM_LENGTH_DAYS,
  PROGRAM_QUEUE,
  programGoal,
  isConsolidationDay,
} from '../data/program';
import { estimatedMinutes, expectedNewMinutes, isReviewType } from './activities';
import { isBreakDay, addDays, compareDates, dateFromDayIndex, dayIndex } from './dates';
import { coreNewCount, planDay } from './planner';
import { dailyTargetMinutes, dayProgress, isPlanDone } from './state';
import type { Activity, ActivityType, AppState, BudgetOverrides, Outcome } from './types';

/**
 * - `done`: completed on this day.
 * - `open`: still to do (today or later).
 * - `carried`: a review that was not finished on its day; it is planned again later.
 * - `missed`: a new problem, benchmark or optional practice that was not finished on its day.
 * - `skipped`: skipped by the user.
 * - `expected`: not created yet (future benchmark pair and new problems).
 */
export type EntryState = 'done' | 'open' | 'carried' | 'missed' | 'skipped' | 'expected';

export interface CalendarEntry {
  /** Activity id, or a synthetic id for `expected` entries. */
  id: string;
  type: ActivityType;
  /** Undefined for an expected new problem: the queue decides which one it will be. */
  slug?: string;
  state: EntryState;
  /** Budgeted minutes. */
  minutes: number;
  /** Logged minutes of a completed activity. */
  loggedMinutes?: number;
  outcome?: Outcome;
  /** A planned, not yet started review that can be moved to another day. */
  movable: boolean;
  /** A new problem from the queue that is not finished and can be postponed (when it is today's). */
  postponable: boolean;
  /** A bonus-pool problem: optional, not part of the program, not counted in pace. */
  bonus?: boolean;
}

export interface CalendarAppointment {
  id: string;
  kind: 'interview';
  title: string;
  date: string;
  /** Existing Practice route; appointments never create or save a session. */
  href: '#/practice';
}

export interface CalendarDay {
  date: string;
  /** 1-based program day. */
  dayIndex: number;
  /** A day of a break: it has no program day of its own. */
  isBreak: boolean;
  kind: 'past' | 'today' | 'future';
  /** Beyond day 60. Kept for callers that distinguish program work from later reviews. */
  overflow: boolean;
  isConsolidation: boolean;
  isBenchmark: boolean;
  /** Activities planned for this day (including ones that were carried or finished later). */
  plannedCount: number;
  plannedMinutes: number;
  /** Activities completed on this day (including carried-in reviews from earlier days). */
  doneCount: number;
  /** Optional practice (extra attempts) finished on this day; included in `doneCount`, never in the plan. */
  extraCount: number;
  loggedMinutes: number;
  /** Reviews that were not finished on their day and moved on. */
  carriedCount: number;
  targetMinutes: number;
  /** >= 1 activity done and >= 30 minutes logged. */
  streakQualified: boolean;
  /** Core activities due this day: not optional practice, bonus or postponed. 0 on future days. */
  coreCount: number;
  /** Core activities of this day that were completed on it. */
  coreDoneCount: number;
  /** At least 80% of the day's core activities are done (see `isPlanDone`). Never on future days. */
  planDone: boolean;
  entries: CalendarEntry[];
  /** Read-only links to voluntary Practice sessions; never part of the activity plan. */
  appointments: readonly CalendarAppointment[];
}

interface Draft {
  entry: CalendarEntry;
  /** Counts towards the day's planned total. */
  planned: boolean;
  /** Counts towards the day's plan-done ratio: planned, due this day, and not optional practice, postponed or the bonus. */
  core: boolean;
}

function isCoreActivity(a: Activity, date: string): boolean {
  return a.dueDate === date && !a.extra && !a.postponed;
}

function entryOf(a: Activity, state: EntryState, budgets: BudgetOverrides | undefined): CalendarEntry {
  return {
    id: a.id,
    type: a.type,
    slug: a.slug,
    state,
    minutes: estimatedMinutes(a.type, a.slug, budgets),
    ...(a.status === 'done' ? { loggedMinutes: (a.totalMs ?? 0) / 60_000 } : {}),
    ...(a.outcome ? { outcome: a.outcome } : {}),
    movable: isReviewType(a.type) && !a.extra && a.status === 'planned',
    postponable:
      a.type === 'new' &&
      !a.extra &&
      !isBonusProblem(a.slug) &&
      (a.status === 'planned' || a.status === 'in_progress'),
    ...(isBonusActivity(a) ? { bonus: true } : {}),
  };
}

/** Days before a skipped review's due date in which a finished twin counts as the reason it was retired. */
const REVIEW_TWIN_WINDOW_DAYS = 7;

/** State of a stored activity as seen from `date` (<= today), or null when it does not belong there. */
function stateOnDate(
  a: Activity,
  date: string,
  today: string,
  carriedIds: ReadonlySet<string>,
  retired: ReadonlySet<string>,
): EntryState | null {
  if (a.status === 'done') {
    if (a.completedAt === date) return 'done';
    // Due here but finished later: carried. Finished before its due date: it belongs to that earlier day.
    return a.completedAt !== undefined && compareDates(a.completedAt, date) > 0 ? 'carried' : null;
  }
  const review = isReviewType(a.type) && !a.extra;
  // A review retired because the same review was already done (or is planned again) is not a carried one.
  if (a.status === 'skipped') return review && !retired.has(a.id) ? 'carried' : 'skipped';
  if (date < today) return review ? 'carried' : 'missed';
  return carriedIds.has(a.id) ? 'carried' : 'open';
}

/** A bonus-pool problem: optional work offered by the planner (see `DayPlan.bonuses`), never debt. */
function isBonusActivity(a: Activity): boolean {
  return a.type === 'new' && isBonusProblem(a.slug) && !isPromotedBonusActivity(a);
}

/**
 * Where a bonus-pool activity shows in the calendar: a finished one on the day it was completed, a started one
 * today, a skipped one on its due date. Planned offers are not history: today's come from the plan.
 */
function bonusEntryState(a: Activity, date: string, today: string): EntryState | null {
  if (a.status === 'done') return a.completedAt === date ? 'done' : null;
  if (a.status === 'in_progress') return date === today ? 'open' : null;
  if (a.status === 'skipped') return a.dueDate === date ? 'skipped' : null;
  return null;
}

/**
 * Ids of persisted, unstarted queue problems beyond the daily two (saved by an older version as the bonus). Not
 * finishing one is not a miss, so it neither counts as planned nor as missed. Bonus-pool problems are handled
 * by `isBonusActivity`.
 */
function overflowBonusIds(state: AppState, date: string): Set<string> {
  const queued = state.activities.filter(
    (a) => a.type === 'new' && !a.extra && a.dueDate === date && !isBonusActivity(a),
  );
  const committed = queued.filter((a) => a.status !== 'planned' && !a.postponed).length;
  const unstarted = queued.filter((a) => a.status === 'planned');
  const coreCount = coreNewCount(queued.filter((a) => !a.postponed).map((a) => a.slug));
  return new Set(unstarted.slice(Math.max(0, coreCount - committed)).map((a) => a.id));
}

/** Days up to and including today: the stored history, plus today's not yet persisted plan. */
function draftsUpToToday(state: AppState, date: string, today: string): Draft[] {
  const budgets = state.settings.budgets;
  const drafts = new Map<string, Draft>();
  const plan = date === today ? planDay(state, date) : null;
  const carriedIds = new Set(plan?.carriedOver.map((i) => i.activity.id));
  const bonus = overflowBonusIds(state, date);

  // Legacy midnight-based builds could create a second unopened queue card. If it was finished
  // for this earlier day, it fulfills the old unopened slot instead of showing both "done" and "missed".
  // This is presentation only: keep every stored record, and never fold an attempt that was started.
  const backdatedNew = new Map(state.activities
    .filter((a) => a.type === 'new' && !a.extra && !isBonusActivity(a) && a.status === 'done' &&
      a.completedAt === date && a.dueDate > date)
    .map((a) => [a.slug, a]));
  const fulfilledPlans = new Set<string>();
  const fulfillsCore = new Set<string>();
  for (const a of state.activities) {
    if (a.type !== 'new' || a.status !== 'planned' || a.dueDate !== date || a.extra || a.postponed) continue;
    const completion = backdatedNew.get(a.slug);
    if (!completion) continue;
    fulfilledPlans.add(a.id);
    if (!bonus.has(a.id)) fulfillsCore.add(completion.id);
  }

  const committedNewSlugs = new Set(state.activities.filter((a) => a.type === 'new' && !a.extra &&
    ((a.status === 'done' && a.completedAt !== undefined && a.completedAt <= date) ||
      (date === today && a.status === 'in_progress'))).map((a) => a.slug));
  const supersededNewPlans = new Set(state.activities.filter((a) => a.type === 'new' && a.status === 'planned' &&
    !a.extra && committedNewSlugs.has(a.slug)).map((a) => a.id));

  // Skipped reviews whose twin (same problem and type) was finished within the week before their due date: the
  // planner retired them as duplicates, so they are not "carried over".
  const retired = new Set<string>();
  for (const a of state.activities) {
    if (a.status !== 'skipped' || a.extra || !isReviewType(a.type)) continue;
    // The recall, resolve and blind of a bonus problem were retired when bonuses moved to two rebuilds.
    if (isBonusProblem(a.slug) && (a.type === 'recall' || a.type === 'resolve' || a.type === 'blind')) {
      retired.add(a.id);
      continue;
    }
    const from = addDays(a.dueDate, -REVIEW_TWIN_WINDOW_DAYS);
    const twinDone = state.activities.some((b) => b.id !== a.id && b.slug === a.slug && b.type === a.type &&
      b.status === 'done' && b.completedAt !== undefined && compareDates(b.completedAt, from) >= 0);
    if (twinDone) retired.add(a.id);
  }

  for (const a of state.activities) {
    if (fulfilledPlans.has(a.id) || supersededNewPlans.has(a.id)) continue;
    if (isBonusActivity(a)) {
      const bonusState = bonusEntryState(a, date, today);
      if (bonusState !== null) {
        drafts.set(a.id, { entry: entryOf(a, bonusState, budgets), planned: false, core: false });
      }
      continue;
    }
    const dueHere = a.dueDate === date;
    if (!dueHere && !(a.status === 'done' && a.completedAt === date)) continue;
    if (a.extra && a.status === 'planned') continue; // optional practice that was never started
    // A retired duplicate is not work of any day: leave it out of the lists (Logs shows it as Replaced).
    if (retired.has(a.id)) continue;
    const entryState = stateOnDate(a, date, today, carriedIds, retired);
    if (entryState === null) continue;
    const isBonus = bonus.has(a.id);
    drafts.set(a.id, {
      entry: entryOf(a, isBonus && date < today && a.status !== 'done' ? 'skipped' : entryState, budgets),
      // Optional practice (extra) is never planned work: it is counted apart (`extraCount`).
      planned: fulfillsCore.has(a.id) || (dueHere && !isBonus && !a.postponed && !a.extra),
      core: fulfillsCore.has(a.id) || (dueHere && !isBonus && isCoreActivity(a, date)),
    });
  }
  if (plan) {
    for (const item of plan.items) {
      const existing = drafts.get(item.activity.id);
      if (existing) {
        existing.planned = !bonus.has(item.activity.id);
        existing.core = existing.planned && isCoreActivity(item.activity, date);
      } else {
        drafts.set(item.activity.id, {
          entry: entryOf(item.activity, 'open', budgets),
          planned: true,
          core: isCoreActivity(item.activity, date),
        });
      }
    }
    for (const item of plan.carriedOver) {
      const existing = drafts.get(item.activity.id);
      if (!existing) drafts.set(item.activity.id, { entry: entryOf(item.activity, 'carried', budgets), planned: false, core: false });
    }
    // Today's stored open offers are listed (flagged `bonus`) but never planned, core, carried or missed.
    for (const item of plan.bonuses) {
      if (item.persisted && !drafts.has(item.activity.id)) {
        drafts.set(item.activity.id, { entry: entryOf(item.activity, 'open', budgets), planned: false, core: false });
      }
    }
  }
  return [...drafts.values()];
}

/** Future days: the reviews already scheduled plus the fixed program (benchmark pair, new problems). */
function draftsAfterToday(state: AppState, date: string, index: number): Draft[] {
  const budgets = state.settings.budgets;
  const entries: CalendarEntry[] = state.activities
    .filter((a) => a.dueDate === date && a.status === 'planned' && !a.extra && !isBonusActivity(a))
    .map((a) => entryOf(a, 'open', budgets));
  const benchmark = BENCHMARKS.find((b) => b.day === index);
  if (benchmark) {
    for (const slug of [benchmark.easy, benchmark.medium]) {
      if (entries.some((e) => e.slug === slug && e.type === 'benchmark')) continue;
      entries.push({
        id: `expected:benchmark:${slug}:${date}`,
        type: 'benchmark',
        slug,
        state: 'expected',
        minutes: estimatedMinutes('benchmark', slug, budgets),
        movable: false,
        postponable: false,
      });
    }
  }
  if (index <= PROGRAM_LENGTH_DAYS && !isConsolidationDay(index)) {
    const stored = entries.filter((e) => e.type === 'new').length;
    for (let n = stored; n < NEW_PROBLEMS_PER_DAY; n += 1) {
      entries.push({
        id: `expected:new:${n}:${date}`,
        type: 'new',
        state: 'expected',
        minutes: expectedNewMinutes(budgets),
        movable: false,
        postponable: false,
      });
    }
  }
  return entries.map((entry) => ({ entry, planned: true, core: false }));
}

const FIRST_POST_PROGRAM_DAY = PROGRAM_LENGTH_DAYS + 1;
const CALENDAR_BLOCK_DAYS = 30;

/** The 30-day block containing a post-program day. Day 61 starts the first rolling block. */
export function calendarBlock(day: number): { start: number; end: number } {
  if (day <= PROGRAM_LENGTH_DAYS) return { start: 1, end: PROGRAM_LENGTH_DAYS };
  const start = FIRST_POST_PROGRAM_DAY + Math.floor((day - FIRST_POST_PROGRAM_DAY) / CALENDAR_BLOCK_DAYS) * CALENDAR_BLOCK_DAYS;
  return { start, end: start + CALENDAR_BLOCK_DAYS - 1 };
}

/** Read-only weekly Practice links after the original program, optionally ending at the prep date. */
export function calendarAppointments(state: AppState, throughDay: number): CalendarAppointment[] {
  const prepDay = state.interviewPrep ? dayIndex(state.settings.startDate, state.interviewPrep.date, state.settings.breaks) : undefined;
  const lastDay = Math.min(throughDay, prepDay ?? throughDay);
  if (lastDay < FIRST_POST_PROGRAM_DAY) return [];
  const company = state.interviewPrep?.companyId;
  const title = company
    ? `${COMPANIES.find((item) => item.id === company)?.name ?? company} interview simulation`
    : 'Weekly interview simulation';
  const appointments: CalendarAppointment[] = [];
  for (let day = FIRST_POST_PROGRAM_DAY; day <= lastDay; day += 7) {
    appointments.push({
      id: `interview:${day}`,
      kind: 'interview',
      title,
      date: dateFromDayIndex(state.settings.startDate, day, state.settings.breaks),
      href: '#/practice',
    });
  }
  return appointments;
}

function buildDay(
  state: AppState,
  date: string,
  today: string,
  appointments: readonly CalendarAppointment[] = [],
): CalendarDay {
  const index = dayIndex(state.settings.startDate, date, state.settings.breaks);
  const isBreak = isBreakDay(state.settings.breaks, date);
  const kind = date < today ? 'past' : date === today ? 'today' : 'future';
  const drafts =
    isBreak ? draftsUpToToday(state, date, today).filter((d) => d.entry.state === 'done')
      : kind === 'future' ? draftsAfterToday(state, date, index) : draftsUpToToday(state, date, today);
  const planned = drafts.filter((d) => d.planned);
  const progress = dayProgress(state, date);
  const core = drafts.filter((d) => d.core);
  const coreDoneCount = core.filter((d) => d.entry.state === 'done').length;

  return {
    date,
    dayIndex: index,
    kind,
    isBreak,
    overflow: index > PROGRAM_LENGTH_DAYS,
    isConsolidation: !isBreak && isConsolidationDay(index),
    isBenchmark: !isBreak && BENCHMARKS.some((b) => b.day === index),
    plannedCount: planned.length,
    plannedMinutes: planned.reduce((sum, d) => sum + d.entry.minutes, 0),
    doneCount: progress.doneCount,
    extraCount: state.activities.filter((a) => a.extra && a.status === 'done' && a.completedAt === date).length,
    loggedMinutes: progress.loggedMs / 60_000,
    carriedCount: drafts.filter((d) => d.entry.state === 'carried').length,
    targetMinutes: dailyTargetMinutes(state.settings, date),
    streakQualified: progress.streakQualified,
    coreCount: core.length,
    coreDoneCount,
    planDone: isPlanDone(coreDoneCount, core.length),
    entries: drafts.map((d) => d.entry),
    appointments,
  };
}

/**
 * Days 1-60 are retained permanently. After day 60, show complete rolling 30-day blocks: the next block is
 * days 61-90, then 91-120, and so on. Scheduled activity dates can extend the visible range to their block.
 */
export function calendarDays(input: AppState, today: string): CalendarDay[] {
  // A break still going is shown up to today; the days after it are drawn as training days.
  const breaks = input.settings.breaks?.map((b) => (b.until === undefined ? { ...b, until: addDays(today, 1) } : b));
  const state = breaks ? { ...input, settings: { ...input.settings, breaks } } : input;
  const start = state.settings.startDate;
  let lastDay = calendarBlock(FIRST_POST_PROGRAM_DAY).end;
  const consider = (date: string | undefined): void => {
    if (date === undefined) return;
    const index = dayIndex(start, date, breaks);
    if (index > lastDay) lastDay = index;
  };
  for (const a of state.activities) {
    if (a.extra && a.status === 'planned') continue;
    if (isBonusActivity(a)) {
      // Offers are not scheduled work: only a finished bonus puts a day on the calendar.
      if (a.status === 'done') consider(a.completedAt);
      continue;
    }
    if (a.status === 'planned' || a.status === 'in_progress') consider(a.dueDate);
    if (a.status === 'done') {
      consider(a.completedAt);
      consider(a.dueDate);
    }
  }
  consider(today);
  if (state.interviewPrep) consider(state.interviewPrep.date);
  lastDay = calendarBlock(lastDay).end;

  const appointments = calendarAppointments(state, lastDay);
  const byDate = new Map<string, CalendarAppointment[]>();
  for (const appointment of appointments) {
    const list = byDate.get(appointment.date) ?? [];
    list.push(appointment);
    byDate.set(appointment.date, list);
  }
  const dates: string[] = [];
  const end = dateFromDayIndex(start, lastDay, breaks);
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);
  return dates.map((date) => buildDay(state, date, today, byDate.get(date)));
}

export interface ProgramProgress {
  /** Program problems with a completed `new` activity. */
  learned: number;
  totalProblems: number;
  /** Program days elapsed including today, between 0 and `totalDays`. */
  daysElapsed: number;
  totalDays: number;
}

/** Overall progress through the 60-day program (shown at the top of the Calendar). */
export function programProgress(state: AppState, today: string): ProgramProgress {
  const inProgram = new Set(PROGRAM_QUEUE);
  const learned = new Set(
    state.activities
      .filter((a) => a.type === 'new' && a.status === 'done' && inProgram.has(a.slug))
      .map((a) => a.slug),
  );
  const index = dayIndex(state.settings.startDate, today, state.settings.breaks);
  return {
    learned: learned.size,
    totalProblems: programGoal(),
    daysElapsed: Math.min(Math.max(index, 0), PROGRAM_LENGTH_DAYS),
    totalDays: PROGRAM_LENGTH_DAYS,
  };
}
