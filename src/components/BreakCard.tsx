import { useState } from 'react';
import { trainingDateFromTimestamp } from '../core/dates';
import type { Settings } from '../core/types';
import type { AppActions } from '../lib/actions';
import { formatDate } from '../lib/format';
import { useNow } from '../lib/useNow';
import { Button } from './Button';
import { Card } from './Card';

/** Start a break (from today or an earlier date), and list the breaks taken. */
export function BreakCard({ settings, actions }: { settings: Settings; actions: AppActions }) {
  const today = trainingDateFromTimestamp(useNow(60_000));
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState('');
  const [error, setError] = useState<string | null>(null);
  const breaks = settings.breaks ?? [];

  const run = (task: Promise<void>): void => {
    setError(null);
    task.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <Card title="Break">
      <div className="stack-tight">
        <p className="muted">
          Days off do not count: after the break you go on with the next program day. Leave the second date empty to
          end the break yourself from Today.
        </p>
        <div className="row">
          <label className="field">
            <span>Break from</span>
            <input type="date" max={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>First day back (optional)</span>
            <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </label>
          <Button onClick={() => run(actions.startBreak(from, until || undefined))}>Add break</Button>
        </div>
        {breaks.map((b) => (
          <div className="row" key={b.from}>
            <span>
              {formatDate(b.from)} → {b.until ? `back ${formatDate(b.until)}` : 'still going'}
            </span>
            {b.from <= today && (b.until === undefined || today < b.until) ? (
              <Button variant="primary" onClick={() => run(actions.endBreak())}>
                End break
              </Button>
            ) : null}
            <Button onClick={() => run(actions.removeBreak(b.from))}>Remove</Button>
          </div>
        ))}
        {error ? <p className="error">{error}</p> : null}
      </div>
    </Card>
  );
}
