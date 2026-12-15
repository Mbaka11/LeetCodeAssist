import { SIMILAR_PROBLEMS, type SimilarRelation } from '../data/similarProblems';
import { getProblem } from '../data/neetcode150';
import { isPremiumProblem } from '../data/premium';
import { isBonusProblem } from '../data/bonus';
import { BENCHMARKS } from '../data/program';
import { addDays, compareDates } from './dates';
import type { Activity, AppState } from './types';

/** Long-term retention checkpoints, measured from the first completed learning attempt. */
export const LONG_REVIEW_OFFSETS = [45, 90, 180] as const;

export type LongReviewOffset = (typeof LONG_REVIEW_OFFSETS)[number];

/** Stable ID stem for a retention blind; the marker makes it distinguishable without a schema field. */
export function retentionReviewId(slug: string, dueDate: string, offset: LongReviewOffset): string {
  return `blind:${slug}:retention-${offset}:${dueDate}`;
}

/** True for a blind activity created by the long-term retention planner. */
export function isLongReview(activity: Pick<Activity, 'id' | 'type' | 'slug' | 'dueDate'>): boolean {
  if (activity.type !== 'blind') return false;
  const prefix = `blind:${activity.slug}:retention-`;
  if (!activity.id.startsWith(prefix)) return false;
  const rest = activity.id.slice(prefix.length);
  return /^(45|90|180):\d{4}-\d{2}-\d{2}(?:#\d+)?$/.test(rest);
}

/** Stable ID stem for a bonus-pool problem promoted to regular program work. */
export function promotedBonusId(slug: string, dueDate: string): string {
  return `new:${slug}:${dueDate}:program`;
}

/** True for a pool problem that is being worked as regular (not optional-offer) new work. */
export function isPromotedBonusActivity(activity: Pick<Activity, 'id' | 'type' | 'slug' | 'dueDate'>): boolean {
  if (activity.type !== 'new' || !isBonusProblem(activity.slug)) return false;
  const base = promotedBonusId(activity.slug, activity.dueDate);
  return activity.id === base || activity.id.startsWith(`${base}#`);
}

/** Open optional offers that must not be duplicated by post-program regular work. */
export function activeBonusOfferSlugs(state: AppState, pool: ReadonlySet<string>): Set<string> {
  return new Set(
    state.activities
      .filter(
        (a) =>
          a.type === 'new' &&
          pool.has(a.slug) &&
          !isPromotedBonusActivity(a) &&
          (a.status === 'planned' || a.status === 'in_progress'),
      )
      .map((a) => a.slug),
  );
}

interface CategoryPerformance {
  attempts: number;
  failures: number;
}

const BENCHMARK_SLUGS = new Set(BENCHMARKS.flatMap((benchmark) => [benchmark.easy, benchmark.medium]));

const SIMILARITY_RANK: Record<SimilarRelation, number> = {
  'same-pattern': 4,
  'next-challenge': 3,
  prerequisite: 2,
  'useful-contrast': 1,
};

function performanceByCategory(state: AppState): Map<string, CategoryPerformance> {
  const byCategory = new Map<string, CategoryPerformance>();
  for (const activity of state.activities) {
    if (activity.status !== 'done' || activity.outcome === undefined || activity.extra || activity.daily) continue;
    const category = getProblem(activity.slug)?.category;
    if (category === undefined) continue;
    const stat = byCategory.get(category) ?? { attempts: 0, failures: 0 };
    stat.attempts += 1;
    if (activity.outcome !== 'solo') stat.failures += 1;
    byCategory.set(category, stat);
  }
  return byCategory;
}

function similarityByCandidate(state: AppState): Map<string, { rank: number; latest: string }> {
  const result = new Map<string, { rank: number; latest: string }>();
  for (const activity of state.activities) {
    if (activity.status !== 'done' || activity.completedAt === undefined) continue;
    const links = (SIMILAR_PROBLEMS as Record<string, readonly { slug: string; relation: SimilarRelation }[]>)[activity.slug] ?? [];
    for (const link of links) {
      const previous = result.get(link.slug);
      const rank = SIMILARITY_RANK[link.relation];
      if (previous === undefined || rank > previous.rank || (rank === previous.rank && compareDates(activity.completedAt, previous.latest) > 0)) {
        result.set(link.slug, { rank, latest: activity.completedAt });
      }
    }
  }
  return result;
}

/**
 * Remaining free pool problems in deterministic post-program priority order. Weak categories lead; a problem related
 * to historical work breaks ties, then the source pool order does. Open persisted offers are excluded.
 */
export function promotedBonusSlugs(
  state: AppState,
  pool: readonly string[],
  exclude: ReadonlySet<string> = new Set(),
): string[] {
  const poolSet = new Set(pool);
  const worked = new Set(state.activities.filter((a) => a.status === 'done').map((a) => a.slug));
  const activeOffers = activeBonusOfferSlugs(state, poolSet);
  const performance = performanceByCategory(state);
  const similar = similarityByCandidate(state);
  const candidates = pool
    .map((slug, order) => ({ slug, order, problem: getProblem(slug), stat: performance.get(getProblem(slug)?.category ?? ''), relation: similar.get(slug) }))
    .filter(
      ({ slug, problem }) =>
        problem !== undefined &&
        !isPremiumProblem(slug) &&
        !BENCHMARK_SLUGS.has(slug) &&
        !worked.has(slug) &&
        !activeOffers.has(slug) &&
        !exclude.has(slug),
    );
  return candidates
    .sort((a, b) => {
      const aRate = a.stat && a.stat.attempts > 0 ? a.stat.failures / a.stat.attempts : 0;
      const bRate = b.stat && b.stat.attempts > 0 ? b.stat.failures / b.stat.attempts : 0;
      const aFailures = a.stat?.failures ?? 0;
      const bFailures = b.stat?.failures ?? 0;
      if ((aFailures > 0) !== (bFailures > 0)) return aFailures > 0 ? -1 : 1;
      if (aRate !== bRate) return bRate - aRate;
      if (aFailures !== bFailures) return bFailures - aFailures;
      const aRelation = a.relation?.rank ?? 0;
      const bRelation = b.relation?.rank ?? 0;
      if (aRelation !== bRelation) return bRelation - aRelation;
      const aLatest = a.relation?.latest ?? '';
      const bLatest = b.relation?.latest ?? '';
      if (aLatest !== bLatest) return bLatest < aLatest ? -1 : 1;
      const aAttempts = a.stat?.attempts ?? 0;
      const bAttempts = b.stat?.attempts ?? 0;
      if (aAttempts !== bAttempts) return bAttempts - aAttempts;
      return a.order - b.order;
    })
    .map(({ slug }) => slug);
}

/** First completed learning attempt for each slug, preserving the append-only history as the source of truth. */
function firstLearningDates(state: AppState): Map<string, string> {
  const first = new Map<string, string>();
  for (const activity of state.activities) {
    if (
      activity.status !== 'done' ||
      activity.completedAt === undefined ||
      activity.extra ||
      activity.daily ||
      (activity.type !== 'new' && activity.type !== 'benchmark')
    ) continue;
    const previous = first.get(activity.slug);
    if (previous === undefined || compareDates(activity.completedAt, previous) < 0) first.set(activity.slug, activity.completedAt);
  }
  return first;
}

export interface LongReviewCandidate {
  slug: string;
  dueDate: string;
  offset: LongReviewOffset;
}

/** Due retention checkpoints, with existing blind activities and skipped work treated as already represented. */
export function dueLongReviews(state: AppState, date: string): LongReviewCandidate[] {
  // A refresh, completion or carry-over must not open another slot today.
  if (state.activities.some(a => isLongReview(a) && (a.createdAt === date || a.completedAt === date ||
    a.status === 'in_progress' || (a.status === 'planned' && a.dueDate <= date)))) return [];
  const first = firstLearningDates(state);
  const candidates: LongReviewCandidate[] = [];
  for (const [slug, learned] of first) {
    if (state.problemStatus[slug] !== 'mastered') continue;
    // A late return gets only the latest elapsed milestone, never three stacked catch-ups.
    const offset = LONG_REVIEW_OFFSETS.findLast(days => addDays(learned, days) <= date);
    if (!offset) continue;
    const dueDate = addDays(learned, offset);
    const represented = state.activities.some(a => a.slug === slug && a.type === 'blind' && !a.extra &&
      (a.dueDate >= dueDate || (a.completedAt !== undefined && a.completedAt >= dueDate)));
    if (!represented) candidates.push({ slug, dueDate, offset });
  }
  return candidates.sort((a, b) => compareDates(a.dueDate, b.dueDate) || a.slug.localeCompare(b.slug) || a.offset - b.offset);
}