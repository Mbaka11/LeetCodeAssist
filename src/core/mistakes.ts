import { MISTAKE_TAGS } from './types';
import type { Activity, AppState, MistakeTag } from './types';

/** Stable counts for every journal tag, including tags with no recorded mistakes. */
export type MistakeTagCounts = Record<MistakeTag, number>;

export interface MistakeTagDateRange {
  from?: string;
  to?: string;
}

export function emptyMistakeTagCounts(): MistakeTagCounts {
  return Object.fromEntries(MISTAKE_TAGS.map((tag) => [tag, 0])) as MistakeTagCounts;
}

/**
 * Reports mistake tags from completed activities. The optional date range uses credited training dates and is
 * intentionally read-only so Weekly can consume the same journal without changing scheduling or state.
 */
export function reportMistakeTags(
  state: Pick<AppState, 'activities'>,
  range: MistakeTagDateRange = {},
): MistakeTagCounts {
  const counts = emptyMistakeTagCounts();
  for (const activity of state.activities) {
    if (activity.status !== 'done' || activity.completedAt === undefined) continue;
    if (range.from !== undefined && activity.completedAt < range.from) continue;
    if (range.to !== undefined && activity.completedAt > range.to) continue;
    for (const tag of activity.mistakeTags ?? []) counts[tag] += 1;
  }
  return counts;
}

/** Same report for a selected set of completed activity rows, used by Logs after filtering. */
export function countMistakeTags(activities: readonly Pick<Activity, 'mistakeTags'>[]): MistakeTagCounts {
  const counts = emptyMistakeTagCounts();
  for (const activity of activities) {
    for (const tag of activity.mistakeTags ?? []) counts[tag] += 1;
  }
  return counts;
}
