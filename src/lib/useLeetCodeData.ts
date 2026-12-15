import { useSyncExternalStore } from 'react';
import { normalizeProfileCache, type ProfileCache } from './leetcodeProfile';
import { REFRESH_DAILY_KIND, REFRESH_PROFILE_KIND, type DailyRefreshResponse } from './leetcodeBackground';
import { normalizeDailyCache, type DailyCache } from './leetcodeDaily';
import {
  DAILY_CACHE_KEY,
  DEFAULT_PREFS,
  LEETCODE_PREFS_KEY,
  PROFILE_CACHE_KEY,
  SUBMISSION_EVENTS_KEY,
  createWatchedValue,
  normalizePrefs,
  type LeetCodePrefs,
  type WatchedValue,
} from './leetcodeStorage';
import { normalizeEvents, type SubmissionEvent } from './leetcodeSubmissions';

/** Each value is shared by every component of an extension page and follows `chrome.storage` changes. */
const prefsValue = createWatchedValue<LeetCodePrefs>(LEETCODE_PREFS_KEY, normalizePrefs, DEFAULT_PREFS);
const NO_EVENTS: readonly SubmissionEvent[] = [];
const eventsValue = createWatchedValue<readonly SubmissionEvent[]>(SUBMISSION_EVENTS_KEY, normalizeEvents, NO_EVENTS);
const profileValue = createWatchedValue<ProfileCache | null>(PROFILE_CACHE_KEY, normalizeProfileCache, null);

const dailyValue = createWatchedValue<DailyCache | null>(DAILY_CACHE_KEY, normalizeDailyCache, null);

function useWatched<T>(value: WatchedValue<T>): T {
  return useSyncExternalStore(value.subscribe, value.getSnapshot, value.getSnapshot);
}

export const useLeetCodePrefs = (): LeetCodePrefs => useWatched(prefsValue);
export const useSubmissionEvents = (): readonly SubmissionEvent[] => useWatched(eventsValue);
export const useProfileCache = (): ProfileCache | null => useWatched(profileValue);
export const useDailyCache = (): DailyCache | null => useWatched(dailyValue);

/** Asks the background worker for today's daily (it decides whether a request is allowed and whether it is turned on). */
export async function requestDailyRefresh(force: boolean): Promise<void> {
  const reply = (await chrome.runtime.sendMessage({ kind: REFRESH_DAILY_KIND, force })) as DailyRefreshResponse | undefined;
  // No answer usually means the background worker is an older build: reloading the extension fixes it.
  if (reply === undefined) throw new Error('The extension background did not answer. Reload the extension in chrome://extensions and try again.');
  if (!reply.ok) throw new Error(reply.message);
}

/** Asks the background worker to refresh the streak data (it decides whether a request is allowed). */
export function requestProfileRefresh(force: boolean): Promise<void> {
  return chrome.runtime.sendMessage({ kind: REFRESH_PROFILE_KIND, force }).then(() => undefined);
}
