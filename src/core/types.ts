/** Data model shared by the pure core, the background worker and the UI (SPEC §5). */
import type { DrillSessionRecord, InterviewPrep, SimulationRecord } from './practiceTypes';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';

/** Static NeetCode 150 problem record (src/data/neetcode150.ts). Facts only. */
export interface Problem {
  slug: string;
  title: string;
  difficulty: Difficulty;
  category: string;
  url: string;
  neetcodeOrder: number;
}

export type ActivityType =
  | 'new'
  | 'recall'
  | 'rebuild'
  | 'resolve'
  | 'blind'
  | 'retry'
  | 'benchmark';

/** Activity types that are spaced reviews of an already-learned problem. */
export type ReviewType = 'recall' | 'rebuild' | 'resolve' | 'blind' | 'retry';

export type Outcome = 'solo' | 'hint' | 'solution' | 'stuck';

/** Fixed quick tags for the optional mistake journal on completed activities. */
export const MISTAKE_TAGS = [
  'pattern',
  'algorithm',
  'data-structure',
  'implementation',
  'edge-case',
  'complexity',
  'off-by-one',
  'debugging',
  'time',
  'other',
] as const;

export type MistakeTag = (typeof MISTAKE_TAGS)[number];

/** Stable presentation labels for mistake tags; IDs are used in persisted data and reports. */
export const MISTAKE_TAG_LABELS: Record<MistakeTag, string> = {
  pattern: 'Pattern',
  algorithm: 'Algorithm',
  'data-structure': 'Data structure',
  implementation: 'Implementation',
  'edge-case': 'Edge case',
  complexity: 'Complexity',
  'off-by-one': 'Off-by-one',
  debugging: 'Debugging',
  time: 'Time pressure',
  other: 'Other',
};

export type ActivityStatus = 'planned' | 'in_progress' | 'done' | 'skipped';

export type ProblemStatus =
  | 'untouched'
  | 'learning'
  | 'consolidating'
  | 'reviewed'
  | 'mastered';

/** Timer derived from timestamps (ms since epoch), never from tick counting. */
export interface TimerState {
  startedAt: number | null;
  accumulatedMs: number;
  running: boolean;
}

export interface ResultCorrection {
  /** Actual edit timestamp; the original values are retained for audit in JSON backups. */
  at: number;
  previousDate: string;
  previousTotalMs?: number;
  previousOutcome?: Outcome;
}

export interface Activity {
  id: string;
  slug: string;
  type: ActivityType;
  /** Local calendar date, YYYY-MM-DD. */
  dueDate: string;
  status: ActivityStatus;
  timer: TimerState;
  approachMs?: number;
  totalMs?: number;
  outcome?: Outcome;
  /** Credited training date (YYYY-MM-DD); new completions use the local 04:00 boundary. */
  completedAt?: string;
  /** Actual save timestamp, independent of the credited date; absent on legacy records. Never changed by corrections. */
  completedAtMs?: number;
  /** Optional correction audit; absent on records saved before result editing existed. */
  corrections?: ResultCorrection[];
  /** Local calendar date (YYYY-MM-DD) on which the activity was created. */
  createdAt: string;
  /**
   * Optional practice the planner added for the day it is due (consolidation-day blind practice).
   * If it is not done it goes stale instead of becoming overdue debt.
   */
  extra?: boolean;
  /**
   * Part of the optional LeetCode daily (its first attempt or its one redo). Shown in the daily card only: the
   * planner, pace, cap and Today's activities never see it.
   */
  daily?: boolean;
  /**
   * How many hints (1-3, in order: nudge, insight, sketch) were revealed during this attempt.
   * Absent means none. Additive: older saved data simply lacks it.
   */
  hintsUsed?: number;
  /** Optional quick mistake-journal tags selected when this activity was completed. */
  mistakeTags?: MistakeTag[];
  /**
   * Set on a skipped `new` activity that was postponed: the problem moved back in the queue and is
   * planned again later, unlike a plain skip which drops it from the program.
   */
  postponed?: boolean;
}

export interface Note {
  slug: string;
  /** Short recognition cue, e.g. "Click". */
  trigger: string;
  principle: string;
  pitfall: string;
  complexity: string;
  /** Python snippet. */
  code?: string;
  updatedAt: string;
}

export interface Settings {
  /** Local calendar date of program day 1, YYYY-MM-DD. */
  startDate: string;
  /**
   * The bootcamp is paused until this date (YYYY-MM-DD, the first training day back). While today is earlier the
   * planner plans nothing. Pausing already moved `startDate` and the planned work forward by the paused days, so the
   * program picks up on the same day it stopped. Absent means not paused.
   */
  pausedUntil?: string;
  dailyTargetMin: number;
  dailyCapMin: number;
  /** "HH:MM", 24h. */
  morningNotify: string;
  /** "HH:MM", 24h. */
  eveningNotify: string;
  language: 'python';
  /** Roadmap layout. Optional so data saved before it existed stays valid; absent means `tree`. */
  roadmapView?: RoadmapViewMode;
  /** Problem catalog the roadmap is filtered by. Optional so older saved data stays valid; absent means `neetcode150`. */
  roadmapCatalog?: RoadmapCatalog;
  /** All layout row density; absent means compact. */
  roadmapDetail?: 'compact' | 'detailed';
  /** How the List layout groups problems; absent means category. */
  roadmapGroup?: 'category' | 'company';
  /** Hide technique/data-structure hints in All; absent means visible in Detailed. */
  roadmapHideTechniques?: boolean;
  /** Side-panel presentation only; absent means off. */
  sidePanelFocus?: boolean;
  /**
   * Evening reminder only while today's core plan still has open activities. Absent means on; `false`
   * sends the evening summary whenever today has planned activities, even if all are done.
   */
  eveningOnlyIfOpen?: boolean;
  /**
   * Time budget overrides in minutes per activity type and difficulty (partial: a missing entry uses the
   * default, see `DEFAULT_BUDGETS`). Optional so data saved before it existed stays valid.
   */
  budgets?: BudgetOverrides;
}

/** Activity types whose budget depends on the problem difficulty (benchmarks keep a flat budget). */
export type BudgetedType = Exclude<ActivityType, 'benchmark'>;

export type BudgetOverrides = { [T in BudgetedType]?: Partial<Record<Difficulty, number>> };

export type RoadmapViewMode = 'tree' | 'grid' | 'all';

/** Catalogs the roadmap can show (see `CatalogId` in catalog.ts); Blind 75 is a subset of the NeetCode 150. */
export type RoadmapCatalog = 'neetcode150' | 'blind75';

/** Presentation-only All filters. Saved filters apply to the currently selected catalog. */
export interface RoadmapFilters {
  search: string;
  category: string;
  difficulty: '' | Difficulty;
  status: '' | ProblemStatus;
  access: '' | 'free' | 'premium';
  scope: '' | 'program' | 'bonus' | 'outside';
  technique: string;
  structure: string;
  company: string;
  favoritesOnly: boolean;
}

export interface SavedRoadmapFilter {
  name: string;
  filters: RoadmapFilters;
}

/**
 * A problem outside the NeetCode 150 that the user chose to practice (today: the LeetCode daily). Its own title,
 * difficulty and LeetCode topic tags are stored, so every screen can show it like a catalog problem. It is never
 * part of a roadmap catalog, the program queue or the bonus pool.
 */
export interface ExtraProblem {
  title: string;
  difficulty: Difficulty;
  /** LeetCode's own topic tags, shown as labels only (never mapped to the 18 NeetCode categories). */
  tags: string[];
  /** Where it came from. */
  source: 'daily';
  /** LeetCode's date (UTC, YYYY-MM-DD) of the daily it was taken from. */
  date: string;
}

export interface AppState {
  version: 1;
  settings: Settings;
  /** Append-only history: activities are never deleted. */
  activities: Activity[];
  notes: Record<string, Note>;
  problemStatus: Record<string, ProblemStatus>;
  checked: Record<string, boolean>;
  /** Slug-keyed shortlist; false retains an explicit unstar for record-level sync. */
  favorites?: Record<string, boolean>;
  /** Stable ID-keyed named filters, independent of catalog and scheduled work. */
  savedRoadmapFilters?: Record<string, SavedRoadmapFilter>;
  /** Immutable completed voluntary sessions, merged by record ID; never scheduled work. */
  simulations?: Record<string, SimulationRecord>;
  drillSessions?: Record<string, DrillSessionRecord>;
  /** Optional pre-interview preparation; informational only, merged as one value. Absent means none. */
  interviewPrep?: InterviewPrep;
  /**
   * Order of the new-problem queue after the user postponed problems (slugs, see `programQueue`).
   * Absent means the default `PROGRAM_QUEUE` order.
   */
  queue?: string[];
  /** Problems outside the NeetCode 150 the user practiced, keyed by slug (see `ExtraProblem`). Absent means none. */
  extraProblems?: Record<string, ExtraProblem>;
}
