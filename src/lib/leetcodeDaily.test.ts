import { describe, expect, it, vi } from 'vitest';
import {
  DAILY_RETRY_MS,
  fetchDaily,
  normalizeDailyCache,
  parseDailyResponse,
  refreshDaily,
  shouldRefreshDaily,
  type DailyCache,
  type DailyChallenge,
} from './leetcodeDaily';
import { createLeetCodeBackground, REFRESH_DAILY_KIND } from './leetcodeBackground';
import { createLeetCodeStorage } from './leetcodeStorage';
import { BLOCK_MS, MANUAL_COOLDOWN_MS, profileError } from './leetcodeProfile';

const payload = (over: Record<string, unknown> = {}) => ({
  data: {
    activeDailyCodingChallengeQuestion: {
      date: '2026-12-02',
      link: '/problems/smallest-string-with-swaps/',
      question: {
        titleSlug: 'smallest-string-with-swaps',
        title: 'Smallest String With Swaps',
        difficulty: 'Medium',
        isPaidOnly: false,
        topicTags: [{ name: 'Array' }, { name: 'Union-Find' }],
        ...over,
      },
    },
  },
});
const DAILY: DailyChallenge = { date: '2026-12-02', slug: 'smallest-string-with-swaps', title: 'Smallest String With Swaps', difficulty: 'Medium', tags: ['Array', 'Union-Find'], paidOnly: false };
const NOW = Date.parse('2026-12-02T10:00:00Z');

describe('parseDailyResponse', () => {
  it('keeps only the whitelisted fields', () => {
    expect(parseDailyResponse(payload({ secret: 'x' }))).toEqual({ ok: true, daily: DAILY });
  });

  it('fails closed on unexpected shapes', () => {
    for (const bad of [null, {}, { data: null }, payload({ titleSlug: '../evil' }), payload({ titleSlug: 'UPPER' }), payload({ difficulty: 'Nightmare' }),
      payload({ title: '' }), { data: { activeDailyCodingChallengeQuestion: { date: 'x', question: {} } } }]) {
      expect(parseDailyResponse(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it('drops invalid tags and caps their number', () => {
    const tags = [...Array.from({ length: 20 }, (_, i) => ({ name: `T${i}` })), { name: 5 }, { name: 'x'.repeat(41) }];
    const r = parseDailyResponse(payload({ topicTags: tags }));
    expect(r.ok && r.daily.tags).toHaveLength(12);
  });
});

describe('fetchDaily', () => {
  it('makes one anonymous request and parses it', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 }));
    const result = await fetchDaily({ fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result).toEqual({ ok: true, daily: DAILY });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = (fetchImpl.mock.calls[0] as unknown) as [string, RequestInit];
    expect(url).toBe('https://leetcode.com/graphql');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
    expect(String(init.body)).toContain('activeDailyCodingChallengeQuestion');
  });

  it('maps HTTP failures to errors', async () => {
    const r = await fetchDaily({ fetchImpl: (async () => new Response('', { status: 429 })) as unknown as typeof fetch });
    expect(r).toMatchObject({ ok: false, error: { kind: 'rate-limited' } });
  });
});

describe('refresh policy', () => {
  const cached = (over: Partial<DailyCache> = {}): DailyCache => ({ fetchedAt: NOW - 1000, attemptedAt: NOW - 1000, daily: DAILY, ...over });

  it('fetches only when today\'s daily is not cached (UTC), after a retry delay', () => {
    expect(shouldRefreshDaily(null, false, NOW)).toBe(true);
    expect(shouldRefreshDaily(cached(), false, NOW)).toBe(false);
    const tomorrow = Date.parse('2026-12-03T00:30:00Z');
    expect(shouldRefreshDaily(cached(), false, tomorrow)).toBe(true);
    expect(shouldRefreshDaily(cached({ attemptedAt: tomorrow - 1000 }), false, tomorrow)).toBe(false);
    expect(shouldRefreshDaily(cached({ attemptedAt: tomorrow - DAILY_RETRY_MS }), false, tomorrow)).toBe(true);
  });

  it('lets Refresh through after a minute, never while blocked', () => {
    expect(shouldRefreshDaily(cached(), true, NOW)).toBe(false);
    expect(shouldRefreshDaily(cached({ attemptedAt: NOW - MANUAL_COOLDOWN_MS }), true, NOW)).toBe(true);
    expect(shouldRefreshDaily(cached({ attemptedAt: NOW - MANUAL_COOLDOWN_MS, blockedUntil: NOW + 1 }), true, NOW)).toBe(false);
  });

  it('stores the daily, keeps the old one next to an error and blocks after a 429', async () => {
    let stored: DailyCache | null = null;
    const deps = (fetchResult: Awaited<ReturnType<typeof fetchDaily>>) => ({
      read: async () => stored,
      write: async (c: DailyCache) => { stored = c; },
      fetchDaily: async () => fetchResult,
      now: () => NOW,
    });
    await refreshDaily(deps({ ok: true, daily: DAILY }), false);
    expect(stored).toMatchObject({ daily: DAILY, fetchedAt: NOW });
    stored = { ...(stored as unknown as DailyCache), attemptedAt: NOW - MANUAL_COOLDOWN_MS };
    await refreshDaily(deps({ ok: false, error: profileError('rate-limited') }), true);
    expect(stored).toMatchObject({ daily: DAILY, error: { kind: 'rate-limited' }, blockedUntil: NOW + BLOCK_MS });
  });

  it('normalizes a stored cache and rejects junk', () => {
    expect(normalizeDailyCache({ attemptedAt: 5, fetchedAt: 5, daily: DAILY, extra: 1 })).toEqual({ attemptedAt: 5, fetchedAt: 5, daily: DAILY });
    expect(normalizeDailyCache({ attemptedAt: 5, daily: { ...DAILY, slug: 'BAD SLUG' } })).toEqual({ attemptedAt: 5, fetchedAt: null });
    expect(normalizeDailyCache('x')).toBeNull();
  });
});

describe('background daily message', () => {
  function setup(showDaily: boolean) {
    const data: Record<string, unknown> = {};
    const area = {
      get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
      set: async (items: Record<string, unknown>) => { Object.assign(data, items); },
      remove: async (key: string) => { delete data[key]; },
    };
    const storage = createLeetCodeStorage(area as never);
    const fetchDailyMock = vi.fn(async () => ({ ok: true as const, daily: DAILY }));
    const bg = createLeetCodeBackground({
      storage, extensionId: 'me', extensionUrlPrefix: 'chrome-extension://me/', fetchDaily: fetchDailyMock, now: () => NOW,
    });
    return { storage, bg, fetchDailyMock, ready: showDaily ? storage.updatePrefs({ showDaily: true }) : Promise.resolve() };
  }
  const msg = { kind: REFRESH_DAILY_KIND, force: false };
  const page = { id: 'me', url: 'chrome-extension://me/dashboard.html' };

  it('requests nothing until the user turned the daily on', async () => {
    const { bg, fetchDailyMock, ready } = setup(false);
    await ready;
    expect(await bg.handleMessage(msg, page)).toEqual({ ok: true, cache: null });
    expect(fetchDailyMock).not.toHaveBeenCalled();
  });

  it('fetches once for concurrent callers and caches the result', async () => {
    const { bg, storage, fetchDailyMock, ready } = setup(true);
    await ready;
    const [a, b] = await Promise.all([bg.handleMessage(msg, page), bg.handleMessage(msg, page)]);
    expect(fetchDailyMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect((await storage.readDaily())?.daily).toEqual(DAILY);
    await bg.handleMessage(msg, page);
    expect(fetchDailyMock).toHaveBeenCalledTimes(1);
  });

  it('ignores messages from other senders and pages', async () => {
    const { bg, ready } = setup(true);
    await ready;
    expect(bg.handleMessage(msg, { id: 'other', url: 'chrome-extension://me/dashboard.html' })).toBeNull();
    expect(bg.handleMessage(msg, { id: 'me', url: 'https://leetcode.com/problems/two-sum/' })).toBeNull();
  });
});
