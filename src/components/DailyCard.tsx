import { useEffect, useState } from 'react';
import { trainingDateFromTimestamp } from '../core/dates';
import type { AppState } from '../core/types';
import type { AppActions } from '../lib/actions';
import { effectiveBudgets } from '../core/activities';
import { formatDate, formatMinutes } from '../lib/format';
import { difficultyTone, OUTCOME_LABELS } from '../lib/instructions';
import { isCurrentDaily, utcDateString } from '../lib/leetcodeDaily';
import { chromeLeetCodeStorage } from '../lib/leetcodeStorage';
import { requestDailyRefresh, useDailyCache, useLeetCodePrefs } from '../lib/useLeetCodeData';
import { problemUrlOf } from '../data/extraProblems';
import { ActivityCard } from './ActivityCard';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';

const NOTE =
  'Optional: not part of your plan, pace, cap or the 100 program problems. Solved alone, it is finished; with a hint, the ' +
  'solution or when stuck, it comes back once as a rebuild 3 days later.';

/**
 * Today's LeetCode daily challenge as optional extra practice. It is off until the user turns it on (one anonymous
 * request to leetcode.com when today's daily is not cached yet). The daily is usually outside the NeetCode 150, so it
 * carries LeetCode's own difficulty and topic tags instead of a roadmap category.
 */
export function DailyCard({ state, now, actions }: { state: AppState; now: number; actions: AppActions }) {
  const prefs = useLeetCodePrefs();
  const cache = useDailyCache();
  const [error, setError] = useState<string | null>(null);
  const enabled = prefs.showDaily === true;

  useEffect(() => {
    if (enabled) requestDailyRefresh(false).catch(() => undefined);
  }, [enabled]);

  const setEnabled = (value: boolean): void => {
    setError(null);
    chromeLeetCodeStorage()
      .updatePrefs({ showDaily: value })
      .then(() => (value ? requestDailyRefresh(false) : undefined))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  if (!enabled) {
    return (
      <Card title="LeetCode daily" className="daily-card">
        <p className="muted">
          Practice LeetCode&apos;s problem of the day as an optional extra. Turning it on asks leetcode.com once a day for
          the problem&apos;s name and topics (anonymous, no account data).
        </p>
        <Button onClick={() => setEnabled(true)}>Show the LeetCode daily</Button>
        {error ? <p className="error">{error}</p> : null}
      </Card>
    );
  }

  const daily = cache?.daily;
  const today = trainingDateFromTimestamp(now);
  const open = daily ? state.activities.find((a) => a.slug === daily.slug && a.status === 'in_progress') : undefined;
  const doneToday = daily
    ? state.activities.find((a) => a.slug === daily.slug && a.status === 'done' && a.completedAt === today)
    : undefined;
  const hide = <Button variant="ghost" onClick={() => setEnabled(false)} title="Stop asking LeetCode for the daily">Hide</Button>;

  return (
    <Card title="LeetCode daily" className="daily-card" actions={hide}>
      {!daily ? (
        cache?.error ? (
          <div className="stack-tight">
            <p className="error">{cache.error.message}</p>
            <Button onClick={() => requestDailyRefresh(true).catch(() => undefined)}>Try again</Button>
          </div>
        ) : (
          <p className="muted">Loading today&apos;s daily…</p>
        )
      ) : (
        <div className="stack-tight">
          <div className="daily-head">
            <a href={problemUrlOf(daily.slug)} target="_blank" rel="noreferrer" className="daily-title">{daily.title}</a>
            <Badge tone={difficultyTone(daily.difficulty)}>{daily.difficulty}</Badge>
            {daily.paidOnly ? <Badge tone="neutral">Premium</Badge> : null}
            <span className="muted">{formatDate(daily.date)}</span>
          </div>
          {daily.tags.length > 0 ? <p className="muted daily-tags">{daily.tags.join(' · ')}</p> : null}
          {!isCurrentDaily(cache, now) ? (
            <p className="muted">
              This is the daily of {formatDate(daily.date)}; today&apos;s ({formatDate(utcDateString(now))}) could not be read yet.
            </p>
          ) : null}
          {open ? (
            <ActivityCard activity={open} now={now} actions={actions} variant="bonus" inOptionalSection
              budgets={state.settings.budgets} />
          ) : doneToday ? (
            <p className="tone-good">
              Done today{doneToday.outcome ? ` (${OUTCOME_LABELS[doneToday.outcome]})` : ''}.
              {doneToday.outcome && doneToday.outcome !== 'solo' ? ' It comes back once as a rebuild in 3 days.' : ''}
            </p>
          ) : (
            <div className="row">
              <Button
                variant="primary"
                disabled={daily.paidOnly}
                title={daily.paidOnly ? 'This problem needs LeetCode Premium.' : undefined}
                onClick={() => {
                  setError(null);
                  actions.startDaily(daily).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
                }}
              >
                Start the daily
              </Button>
              <span className="muted">~{formatMinutes(effectiveBudgets(state.settings.budgets).new[daily.difficulty])}</span>
            </div>
          )}
          {error ? <p className="error">{error}</p> : null}
          <p className="muted small">{NOTE}</p>
        </div>
      )}
    </Card>
  );
}
