import { isLongReview } from './training';
import { isPremiumProblem } from '../data/premium';
import { BENCHMARKS } from '../data/program';
import { getProblem, NEETCODE_150 } from '../data/neetcode150';
import { getProblemMetadata } from './problemMetadata';
import { isReviewType } from './activities';
import { isValidDateString, trainingDateFromTimestamp } from './dates';
import type { Activity, AppState } from './types';
import type { SimulationRecord } from './practiceTypes';

/** A readiness view is descriptive evidence from the user's finished history, not a forecast. */
export interface ReadinessMetric {
  total: number;
  rated: number;
  solo: number;
  missing: number;
  soloRate: number | null;
}

export interface ReadinessSpeed {
  attemptsWithTime: number;
  medianMinutes: number | null;
  approachAttempts: number;
  medianApproachMinutes: number | null;
  approachRate: number | null;
}

export interface ReadinessCategory extends ReadinessMetric {
  category: string;
  problems: number;
}

export interface ReadinessWeakness extends ReadinessMetric {
  category: string;
  recommendation: string;
}

export interface ReadinessSuggestion {
  slug: string;
  title: string;
  category: string;
  relation: string;
  rationale: string;
  fromProblem: string;
}

export interface ReadinessStatusCounts {
  learned: number;
  reviewed: number;
  mastered: number;
  retained: number;
}

export interface ReadinessSummary {
  asOf: string;
  /** Non-reserved, non-benchmark completed activities used in the personal-history metrics. */
  attempts: number;
  distinctProblems: number;
  solo: ReadinessMetric;
  speed: ReadinessSpeed;
  familiarity: { unfamiliar: ReadinessMetric; repeat: ReadinessMetric };
  /** First logged attempts at related problems after an earlier training day. */
  transfer: ReadinessMetric;
  retention: ReadinessMetric & { blindAttempts: number; retainedProblems: number };
  /** Voluntary interview simulations; `solo` means the user's Solved self-rating, not a forecast. */
  mocks: ReadinessMetric & { completed: number; solved: number; medianMinutes: number | null };
  statuses: ReadinessStatusCounts;
  categories: ReadinessCategory[];
  weaknesses: ReadinessWeakness[];
  suggestions: ReadinessSuggestion[];
  missingData: string[];
}

const RESERVED_BENCHMARK_SLUGS = new Set(BENCHMARKS.flatMap((b) => [b.easy, b.medium]));
const categoryOf = (slug: string): string => getProblem(slug)?.category ?? 'Other / uncatalogued';

/** Hints are evidence of help even when an older or corrected outcome says Solo. */
export function readinessUsedHelp(activity: Activity): boolean {
  return (activity.hintsUsed ?? 0) > 0 || activity.outcome === 'hint' || activity.outcome === 'solution';
}

/** A solo result is counted only when it is explicitly rated and no hint was recorded. */
export function readinessIsSolo(activity: Activity): boolean {
  return activity.outcome === 'solo' && !readinessUsedHelp(activity);
}

function metric(items: readonly Activity[]): ReadinessMetric {
  const rated = items.filter((a) => a.outcome !== undefined || readinessUsedHelp(a));
  const solo = rated.filter(readinessIsSolo).length;
  return {
    total: items.length,
    rated: rated.length,
    solo,
    missing: items.length - rated.length,
    soloRate: rated.length > 0 ? solo / rated.length : null,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[middle]! : (values[middle - 1]! + values[middle]!) / 2;
}

function completedBefore(activity: Activity, today: string): boolean {
  return activity.status === 'done' && activity.completedAt !== undefined && activity.completedAt <= today;
}

function historyOrder(a: Activity, b: Activity): number {
  return a.completedAt!.localeCompare(b.completedAt!) || (a.completedAtMs ?? 0) - (b.completedAtMs ?? 0) || a.id.localeCompare(b.id);
}

function mockMetric(items: readonly SimulationRecord[]): ReadinessMetric & { solved: number } {
  const solved = items.filter((record) => record.outcome === 'solved').length;
  return {
    total: items.length,
    rated: items.length,
    solo: solved,
    solved,
    missing: 0,
    soloRate: items.length > 0 ? solved / items.length : null,
  };
}

function speed(items: readonly Activity[]): ReadinessSpeed {
  const timed = items.filter((a) => a.totalMs !== undefined && a.totalMs > 0);
  const approached = items.filter((a) => a.approachMs !== undefined && a.approachMs >= 0);
  return {
    attemptsWithTime: timed.length,
    medianMinutes: median(timed.map((a) => a.totalMs! / 60_000)),
    approachAttempts: approached.length,
    medianApproachMinutes: median(approached.map((a) => a.approachMs! / 60_000)),
    approachRate: timed.length > 0 ? approached.length / timed.length : null,
  };
}

/**
 * Computes the Readiness view from append-only activity history. Reserved benchmark slugs are omitted from every
 * problem/category recommendation; mock results are aggregated without exposing their identities.
 */
export function readinessSummary(state: AppState, today: string): ReadinessSummary {
  if (!isValidDateString(today)) throw new Error('Choose a valid readiness date.');
  const finished = state.activities.filter((a) => completedBefore(a, today));
  // Reserved benchmark activities are deliberately not exposed here. Voluntary simulations are the mock evidence.
  const mockItems = Object.values(state.simulations ?? {}).filter(
    (record) => trainingDateFromTimestamp(record.endedAt) <= today,
  );
  const regular = finished.filter((a) => a.type !== 'benchmark' && !RESERVED_BENCHMARK_SLUGS.has(a.slug));
  const byProblem = new Map<string, Activity[]>();
  for (const activity of regular) {
    const items = byProblem.get(activity.slug) ?? [];
    items.push(activity);
    byProblem.set(activity.slug, items);
  }
  for (const items of byProblem.values()) items.sort(historyOrder);

  const unfamiliar: Activity[] = [];
  const repeat: Activity[] = [];
  for (const items of byProblem.values()) {
    items.forEach((activity, index) => (index === 0 ? unfamiliar : repeat).push(activity));
  }

  const blind = regular.filter((a) => a.type === 'blind' && !a.extra);
  const relatedSince = new Map<string, string>();
  for (const first of unfamiliar) {
    for (const link of getProblemMetadata(first.slug)?.similarProblems ?? []) {
      if (link.relation !== 'same-pattern' && link.relation !== 'next-challenge') continue;
      if (first.completedAt! < (relatedSince.get(link.slug) ?? '9999-12-31')) relatedSince.set(link.slug, first.completedAt!);
    }
  }
  const transfer = unfamiliar.filter(a => a.type === 'new' && (relatedSince.get(a.slug) ?? '9999-12-31') < a.completedAt!);
  const learnedProblems = new Set(
    regular.filter((a) => a.type === 'new').map((a) => a.slug),
  );
  const reviewedProblems = new Set(
    regular.filter((a) => isReviewType(a.type)).map((a) => a.slug),
  );
  const masteredProblems = new Set(
    blind.filter(readinessIsSolo).map((a) => a.slug),
  );
  const retainedProblems = new Set<string>();
  for (const [slug, items] of byProblem) {
    const blindItems = items.filter((a) => a.type === 'blind' && !a.extra);
    const latest = blindItems.at(-1);
    if (latest && isLongReview(latest) && readinessIsSolo(latest)) retainedProblems.add(slug);
  }

  const categoryNames = new Set(regular.map((activity) => categoryOf(activity.slug)));
  const categories = [...categoryNames].sort().map((category): ReadinessCategory => {
    const items = regular.filter((a) => categoryOf(a.slug) === category);
    return { category, problems: new Set(items.map((a) => a.slug)).size, ...metric(items) };
  });
  const weaknesses = categories
    .filter((c) => c.rated >= 2 && c.soloRate !== null && c.soloRate < 0.75)
    .sort((a, b) => (a.soloRate! - b.soloRate!) || (b.rated - a.rated) || a.category.localeCompare(b.category))
    .slice(0, 5)
    .map((c): ReadinessWeakness => ({
      ...c,
      recommendation: c.soloRate! < 0.5
        ? `Rebuild one ${c.category} problem from notes, then take a blind review before adding another new problem.`
        : `Alternate a timed ${c.category} review with a blind review; wait for two rated solo results before calling this stable.`,
    }));

  const weakProblems = [...byProblem.entries()]
    .map(([slug, items]) => ({ slug, items, last: items.at(-1)! }))
    .filter(({ last, items }) => items.some((a) => a.outcome !== undefined || readinessUsedHelp(a)) && !readinessIsSolo(last))
    .sort((a, b) => historyOrder(b.last, a.last) || a.slug.localeCompare(b.slug));
  const suggestions: ReadinessSuggestion[] = [];
  const seenSuggestions = new Set<string>();
  for (const weak of weakProblems) {
    const metadata = getProblemMetadata(weak.slug);
    if (!metadata) continue;
    for (const similar of metadata.similarProblems) {
      if (RESERVED_BENCHMARK_SLUGS.has(similar.slug) || similar.slug === weak.slug || seenSuggestions.has(similar.slug)) continue;
      const problem = getProblem(similar.slug);
      if (!problem || isPremiumProblem(similar.slug)) continue;
      seenSuggestions.add(similar.slug);
      suggestions.push({
        slug: similar.slug,
        title: problem.title,
        category: problem.category,
        relation: similar.relation,
        rationale: similar.rationale,
        fromProblem: getProblem(weak.slug)?.title ?? weak.slug,
      });
      if (suggestions.length >= 6) break;
    }
    if (suggestions.length >= 6) break;
  }

  const missingData: string[] = [];
  if (regular.length === 0) missingData.push('Complete a problem and record an outcome to establish a personal solo rate.');
  else if (regular.some((a) => a.outcome === undefined && !readinessUsedHelp(a))) missingData.push('Some completed attempts have no outcome; they are shown in denominators but not solo rates.');
  if (speed(regular).attemptsWithTime === 0) missingData.push('Finish an attempt with the timer running to show speed evidence.');
  if (blind.length === 0) missingData.push('Complete a scheduled blind review to measure recall without a category label.');
  else if (blind.filter((a) => a.outcome === undefined && !readinessUsedHelp(a)).length > 0) missingData.push('Some blind reviews have no outcome, so their retention evidence is incomplete.');
  if (mockItems.length === 0) missingData.push('No interview simulation is available yet; this view does not estimate interview performance.');

  return {
    asOf: today,
    attempts: regular.length,
    distinctProblems: byProblem.size,
    solo: metric(regular),
    speed: speed(regular),
    familiarity: { unfamiliar: metric(unfamiliar), repeat: metric(repeat) },
    transfer: metric(transfer),
    retention: { ...metric(blind), blindAttempts: blind.length, retainedProblems: retainedProblems.size },
    mocks: { ...mockMetric(mockItems), completed: mockItems.length, medianMinutes: median(mockItems.map((record) => record.durationMs / 60_000)) },
    statuses: { learned: learnedProblems.size, reviewed: reviewedProblems.size, mastered: masteredProblems.size, retained: retainedProblems.size },
    categories,
    weaknesses,
    suggestions,
    missingData: [...new Set(missingData)],
  };
}

/** Alias named for callers that prefer a calculation verb. */
export const calculateReadiness = readinessSummary;

/** Reserved benchmark slugs are intentionally not part of the public readiness data. */
export function isReadinessBenchmark(slug: string): boolean {
  return RESERVED_BENCHMARK_SLUGS.has(slug);
}

/** Exported for focused tests and views that need the catalog's stable category order. */
export const READINESS_CATEGORIES = NEETCODE_150.map((p) => p.category).filter((category, index, all) => all.indexOf(category) === index);