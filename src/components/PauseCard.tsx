import { useState } from 'react';
import { addDays, trainingDateFromTimestamp } from '../core/dates';
import type { Settings } from '../core/types';
import type { AppActions } from '../lib/actions';
import { isPaused } from '../lib/commands';
import { formatDate } from '../lib/format';
import { useNow } from '../lib/useNow';
import { Button } from './Button';
import { Card } from './Card';

/** Pause the bootcamp until a return date, or resume it early. The LeetCode daily keeps working while paused. */
export function PauseCard({ settings, actions }: { settings: Settings; actions: AppActions }) {
  const now = useNow(60_000);
  const today = trainingDateFromTimestamp(now);
  const paused = isPaused(settings, today);
  const [until, setUntil] = useState(() => addDays(today, 7));
  const [error, setError] = useState<string | null>(null);

  const run = (task: Promise<void>): void => {
    setError(null);
    task.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <Card title="Pause the bootcamp">
      {paused ? (
        <div className="stack-tight">
          <p>
            Paused until <strong>{formatDate(settings.pausedUntil!)}</strong>. Nothing is planned and nothing falls
            behind: the program picks up on the day it stopped.
          </p>
          <div className="row">
            <Button variant="primary" onClick={() => run(actions.resumeProgram())}>
              Resume today
            </Button>
          </div>
        </div>
      ) : (
        <div className="stack-tight">
          <p className="muted">
            Exams or a trip? Pausing plans nothing until the return date and moves the whole program forward by the
            paused days, so you do not fall behind. Today&apos;s started attempts restart on the return day. The
            LeetCode daily and optional practice stay available.
          </p>
          <div className="row">
            <label className="field">
              <span>First day back</span>
              <input type="date" min={addDays(today, 1)} value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <Button onClick={() => run(actions.pauseProgram(until))}>Pause until this date</Button>
          </div>
        </div>
      )}
      {error ? <p className="error">{error}</p> : null}
    </Card>
  );
}
