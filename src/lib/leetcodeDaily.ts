/**
 * The optional "LeetCode daily" feature (see docs/leetcode-api.md, section 4): reads today's daily challenge
 * (slug, title, difficulty, topic tags) anonymously from the background worker, like the profile calendar, and
 * caches it under its own storage key. The page never asks LeetCode itself.
 */
import {
  BLOCK_MS,
  MANUAL_COOLDOWN_MS,
  isBlockingError,
  postGraphql,
  profileError,
  type FetchCalendarOptions,
  type ProfileError,
  type ProfileErrorKind,
} from './leetcodeProfile';
import type { Difficulty } from '../core/types';

export const DAILY_QUERY =
  'query questionOfToday { activeDailyCodingChallengeQuestion { date link question { titleSlug title difficulty isPaidOnly topicTags { name } } } }';

/** After any attempt (also a failed one) an automatic refresh waits this long, so an error never becomes a retry loop. */
export const DAILY_RETRY_MS = 10 * 60 * 1000;

export interface DailyChallenge {
  /** LeetCode's date for the daily, UTC (YYYY-MM-DD). */
  date: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  /** LeetCode's topic tags (at most 12). */
  tags: string[];
  /** Premium problems are shown but cannot be started. */
  paidOnly: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DIFFICULTIES: readonly string[] = ['Easy', 'Medium', 'Hard'];

/** Validates one daily; null for anything unexpected (fail closed). Only these fields are ever kept. */
export function normalizeDaily(raw: unknown): DailyChallenge | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const { date, slug, title, difficulty } = r;
  if (typeof date !== 'string' || !DATE_PATTERN.test(date)) return null;
  if (typeof slug !== 'string' || slug.length > 100 || !SLUG_PATTERN.test(slug)) return null;
  if (typeof title !== 'string' || title.trim() === '' || title.length > 150) return null;
  if (typeof difficulty !== 'string' || !DIFFICULTIES.includes(difficulty)) return null;
  const tags = (Array.isArray(r.tags) ? r.tags : [])
    .filter((t): t is string => typeof t === 'string' && t.trim() !== '' && t.length <= 40)
    .slice(0, 12);
  return { date, slug, title: title.trim(), difficulty: difficulty as Difficulty, tags, paidOnly: r.paidOnly === true };
}

export type DailyParse = { ok: true; daily: DailyChallenge } | { ok: false; error: ProfileError };

/** Reads `data.activeDailyCodingChallengeQuestion`: `date`, and `question.{titleSlug,title,difficulty,isPaidOnly,topicTags[].name}`. */
export function parseDailyResponse(payload: unknown): DailyParse {
  const bad: DailyParse = { ok: false, error: profileError('bad-response') };
  if (typeof payload !== 'object' || payload === null) return bad;
  const entry = (payload as { data?: { activeDailyCodingChallengeQuestion?: unknown } }).data?.activeDailyCodingChallengeQuestion;
  if (typeof entry !== 'object' || entry === null) return bad;
  const { date, question } = entry as { date?: unknown; question?: unknown };
  if (typeof question !== 'object' || question === null) return bad;
  const q = question as Record<string, unknown>;
  const tags = Array.isArray(q.topicTags)
    ? q.topicTags.map((t) => (typeof t === 'object' && t !== null ? (t as { name?: unknown }).name : undefined))
    : [];
  const daily = normalizeDaily({
    date,
    slug: q.titleSlug,
    title: q.title,
    difficulty: q.difficulty,
    tags,
    paidOnly: q.isPaidOnly,
  });
  return daily ? { ok: true, daily } : bad;
}

export type FetchDailyResult = DailyParse;

/** One anonymous request; never retries. */
export async function fetchDaily(options: FetchCalendarOptions = {}): Promise<FetchDailyResult> {
  const result = await postGraphql(DAILY_QUERY, {}, options);
  return result.ok ? parseDailyResponse(result.json) : result;
}

export interface DailyCache {
  /** When the daily was last fetched successfully. */
  fetchedAt: number | null;
  /** When a request was last attempted (successful or not). */
  attemptedAt: number;
  daily?: DailyChallenge;
  error?: ProfileError;
  /** No request is made before this time (set after a 429 / 401 / 403). */
  blockedUntil?: number;
}

const ERROR_KINDS: ReadonlySet<string> = new Set<ProfileErrorKind>([
  'rate-limited', 'forbidden', 'server', 'http', 'network', 'timeout', 'too-large', 'bad-response',
]);

export function normalizeDailyCache(raw: unknown): DailyCache | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.attemptedAt !== 'number' || !Number.isFinite(r.attemptedAt)) return null;
  const cache: DailyCache = {
    fetchedAt: typeof r.fetchedAt === 'number' && Number.isFinite(r.fetchedAt) ? r.fetchedAt : null,
    attemptedAt: r.attemptedAt,
  };
  const daily = normalizeDaily(r.daily);
  if (daily) cache.daily = daily;
  const kind = typeof r.error === 'object' && r.error !== null ? (r.error as { kind?: unknown }).kind : undefined;
  if (typeof kind === 'string' && ERROR_KINDS.has(kind)) cache.error = profileError(kind as ProfileErrorKind);
  if (typeof r.blockedUntil === 'number' && Number.isFinite(r.blockedUntil)) cache.blockedUntil = r.blockedUntil;
  return cache;
}

/** LeetCode's day (UTC) as YYYY-MM-DD. */
export function utcDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Whether the cached daily is today's (LeetCode changes it at 00:00 UTC). */
export function isCurrentDaily(cache: DailyCache | null, now: number): boolean {
  return cache?.daily?.date === utcDateString(now);
}

/**
 * Whether a request may be made now. Automatic: only when today's daily is not cached yet, at most every
 * `DAILY_RETRY_MS`. The Refresh button waits a minute after the last attempt. A 429 / 401 / 403 blocks both.
 */
export function shouldRefreshDaily(cache: DailyCache | null, force: boolean, now: number): boolean {
  if (cache === null) return true;
  if (cache.blockedUntil !== undefined && now < cache.blockedUntil) return false;
  if (force) return now - cache.attemptedAt >= MANUAL_COOLDOWN_MS;
  return !isCurrentDaily(cache, now) && now - cache.attemptedAt >= DAILY_RETRY_MS;
}

export interface DailyRefreshDeps {
  read(): Promise<DailyCache | null>;
  write(cache: DailyCache): Promise<void>;
  fetchDaily(): Promise<FetchDailyResult>;
  now(): number;
}

/** Fetches when allowed and stores the outcome; returns the cache as it is afterwards. */
export async function refreshDaily(deps: DailyRefreshDeps, force: boolean): Promise<DailyCache | null> {
  const cache = await deps.read();
  const now = deps.now();
  if (!shouldRefreshDaily(cache, force, now)) return cache;
  const result = await deps.fetchDaily();
  const next: DailyCache = result.ok
    ? { fetchedAt: now, attemptedAt: now, daily: result.daily }
    : {
        fetchedAt: cache?.fetchedAt ?? null,
        attemptedAt: now,
        // The old daily stays visible next to the error.
        ...(cache?.daily ? { daily: cache.daily } : {}),
        error: result.error,
        ...(isBlockingError(result.error) ? { blockedUntil: now + BLOCK_MS } : {}),
      };
  await deps.write(next);
  return next;
}
