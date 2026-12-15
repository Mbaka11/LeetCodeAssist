// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../core/state';
import type { AppActions } from '../lib/actions';
import type { DailyCache } from '../lib/leetcodeDaily';
import { startDaily } from '../lib/commands';
import { DailyCard } from './DailyCard';

const hooks = vi.hoisted(() => ({ prefs: {} as { showDaily?: boolean }, cache: null as unknown, refresh: vi.fn(async () => undefined), update: vi.fn(async () => ({})) }));
vi.mock('../lib/useLeetCodeData', () => ({
  useLeetCodePrefs: () => hooks.prefs,
  useDailyCache: () => hooks.cache,
  requestDailyRefresh: hooks.refresh,
}));
vi.mock('../lib/leetcodeStorage', () => ({ chromeLeetCodeStorage: () => ({ updatePrefs: hooks.update }) }));

const NOW = new Date('2026-12-02T12:00:00').getTime();
const daily = { date: '2026-12-02', slug: 'smallest-string-with-swaps', title: 'Smallest String With Swaps', difficulty: 'Medium' as const, tags: ['Union-Find', 'Sorting'], paidOnly: false };
const cache = (over: Partial<DailyCache> = {}): DailyCache => ({ fetchedAt: NOW, attemptedAt: NOW, daily, ...over });
const makeActions = () => {
  const startDailyMock = vi.fn(async () => undefined);
  return { actions: new Proxy({ startDaily: startDailyMock }, { get: (t, k) => (k in t ? (t as never)[k] : () => Promise.resolve()) }) as unknown as AppActions, startDailyMock };
};
const state = defaultState('2026-12-01');
// The activity timestamps follow the real clock in the training-day helpers, so build "now" from the same source.
beforeEach(() => { hooks.prefs = {}; hooks.cache = null; hooks.refresh.mockClear(); hooks.update.mockClear(); });
afterEach(cleanup);

describe('DailyCard', () => {
  it('is off by default: one button, no request', () => {
    const { actions } = makeActions();
    render(<DailyCard state={state} now={NOW} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show the LeetCode daily' }));
    expect(hooks.update).toHaveBeenCalledWith({ showDaily: true });
    expect(hooks.refresh).not.toHaveBeenCalled();
  });

  it('shows the daily with LeetCode\'s difficulty and tags (no NeetCode category) and starts it', () => {
    hooks.prefs = { showDaily: true };
    hooks.cache = cache();
    const { actions, startDailyMock } = makeActions();
    render(<DailyCard state={state} now={NOW} actions={actions} />);
    expect(hooks.refresh).toHaveBeenCalledWith(false);
    expect(screen.getByRole('link', { name: 'Smallest String With Swaps' }).getAttribute('href')).toBe('https://leetcode.com/problems/smallest-string-with-swaps/');
    expect(screen.getByText('Medium')).toBeTruthy();
    expect(screen.getByText('Union-Find · Sorting')).toBeTruthy();
    expect(screen.getByText(/Optional: not part of Today's activities/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start the daily' }));
    expect(startDailyMock).toHaveBeenCalledWith(daily);
  });

  it('shows the running activity once started, and a note once done', () => {
    hooks.prefs = { showDaily: true };
    hooks.cache = cache();
    const { actions } = makeActions();
    const started = startDaily(state, daily, NOW).state;
    const view = render(<DailyCard state={started} now={NOW} actions={actions} />);
    expect(screen.queryByRole('button', { name: 'Start the daily' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeTruthy();
    view.unmount();
    const done = { ...started, activities: started.activities.map((a) => ({ ...a, status: 'done' as const, outcome: 'hint' as const, completedAt: '2026-12-02' })) };
    render(<DailyCard state={done} now={NOW} actions={actions} />);
    expect(screen.getByText(/Done today \(Hint\)/)).toBeTruthy();
    expect(screen.getByText(/comes back once as a rebuild in 3 days/)).toBeTruthy();
  });

  it('explains a failed fetch with a retry, disables Premium and says when the daily is old', () => {
    hooks.prefs = { showDaily: true };
    const { actions } = makeActions();
    hooks.cache = { fetchedAt: null, attemptedAt: NOW, error: { kind: 'network', message: 'Could not reach leetcode.com.' } };
    const view = render(<DailyCard state={state} now={NOW} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(hooks.refresh).toHaveBeenCalledWith(true);
    view.unmount();
    hooks.cache = cache({ daily: { ...daily, paidOnly: true, date: '2026-12-01' } });
    render(<DailyCard state={state} now={NOW} actions={actions} />);
    expect((screen.getByRole('button', { name: 'Start the daily' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/could not be read yet/)).toBeTruthy();
  });
});
