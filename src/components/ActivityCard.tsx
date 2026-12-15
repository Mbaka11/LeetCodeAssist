import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { estimatedMinutes, isReviewType } from '../core/activities';
import { addDays, trainingDateFromTimestamp } from '../core/dates';
import { elapsedMs, formatElapsed } from '../core/timer';
import type { Activity, BudgetOverrides } from '../core/types';
import { isLongReview, isPromotedBonusActivity } from '../core/training';
import { isBonusProblem } from '../data/bonus';
import { getProblem, problemUrl } from '../data/neetcode150';
import type { AppActions } from '../lib/actions';
import { MAX_MOVE_DAYS } from '../lib/commands';
import { formatDate, formatMinutes, formatMs } from '../lib/format';
import { ACTIVITY_INSTRUCTIONS, ACTIVITY_LABELS, OUTCOME_LABELS, difficultyTone } from '../lib/instructions';
import { acceptedPromptText, formatClockTime, languageLabel, type AcceptedPrompt } from '../lib/leetcodeSubmissions';
import { usePanelShortcuts } from '../lib/panelShortcuts';
import { problemHref } from '../lib/route';
import { Badge } from './Badge';
import { hintsLabel } from './AttemptHistory';
import { Button } from './Button';
import { LeetCodeLink } from './LeetCodeLink';
import { MoveForm } from './MoveForm';
import { OutcomeForm } from './OutcomeForm';
import { TimerBadge } from './TimerBadge';

export type CardVariant = 'planned' | 'bonus' | 'carried';

export function ActivityCard({
  activity,
  now,
  actions,
  variant = 'planned',
  compact = false,
  grouped = false,
  attemptNumber,
  openProblemSheet,
  budgets,
  inOptionalSection = false,
  accepted,
  autoOpenAccepted = false,
  hidden = false,
  focused = false,
  shortcuts = false,
}: {
  activity: Activity;
  now: number;
  actions: AppActions;
  variant?: CardVariant;
  /** Side panel layout: no category and no LeetCode link (the problem is already open). */
  compact?: boolean;
  /** Render as a borderless attempt row beneath a shared problem heading. */
  grouped?: boolean;
  attemptNumber?: number;
  /** Replaces the default in-page link to the problem sheet (the side panel opens the dashboard). */
  openProblemSheet?: (slug: string) => void;
  /** `settings.budgets`, so the shown estimate follows the user's overrides. */
  budgets?: BudgetOverrides | undefined;
  /** Inside a section already titled as optional: the Optional badge would repeat it. */
  inOptionalSection?: boolean;
  /** A detected Accepted verdict for this problem (side panel); never saves a result by itself. */
  accepted?: AcceptedPrompt | undefined;
  /** Only the selected side-panel activity may auto-open for a fresh verdict. Other cards consume it too. */
  autoOpenAccepted?: boolean;
  hidden?: boolean;
  focused?: boolean;
  /** Side panel only, for the selected activity: Alt+T timer, Alt+R Finish, and the Finish form's Alt keys. */
  shortcuts?: boolean;
}) {
  const [finishing, setFinishing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = getProblem(activity.slug);
  const url = problem?.url ?? problemUrl(activity.slug);
  const elapsed = elapsedMs(activity.timer, now);
  const budgetMin = estimatedMinutes(activity.type, activity.slug, budgets);
  const running = activity.timer.running;
  const inProgress = activity.status === 'in_progress';
  const open = activity.status === 'planned' || inProgress;
  // A bonus-pool problem is extra work outside the program: it is labelled and can only be skipped (it
  // returns to the pool).
  const bonus = variant === 'bonus' || (activity.type === 'new' && isBonusProblem(activity.slug) && !isPromotedBonusActivity(activity));
  // New problems are postponed (back in the queue, never dropped); planned reviews are moved to another
  // day; benchmarks, optional practice and bonus problems can only be skipped.
  const postponable = activity.type === 'new' && !activity.extra && !isBonusProblem(activity.slug);
  const movable = isReviewType(activity.type) && !activity.extra && activity.status === 'planned';
  const today = trainingDateFromTimestamp(now);
  const acceptedAt = accepted?.acceptedAt;
  // Observe only fresh events while this particular started activity is on screen. Loading saved events,
  // switching activities or re-opening the panel must not pause a new attempt because of an older Accepted.
  const detectionCursor = useRef({ id: activity.id, inProgress, since: now, acceptedAt });
  useEffect(() => {
    const previous = detectionCursor.current;
    if (previous.id !== activity.id || previous.inProgress !== inProgress) {
      detectionCursor.current = { id: activity.id, inProgress, since: now, acceptedAt };
      return;
    }
    if (acceptedAt === undefined || acceptedAt <= (previous.acceptedAt ?? -Infinity)) return;
    // Consume before opening: pause/storage rerenders and Cancel cannot re-open the same event.
    previous.acceptedAt = acceptedAt;
    if (
      !autoOpenAccepted || !inProgress || finishing || acceptedAt < previous.since ||
      (activity.timer.startedAt !== null && acceptedAt < activity.timer.startedAt)
    ) return;
    setError(null);
    if (running) {
      actions.pause(activity.id).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    }
    setFinishing(true);
  }, [acceptedAt, activity.id, activity.timer.startedAt, autoOpenAccepted, inProgress, running, finishing, actions, now]);

  const startFinishing = (): void => {
    if (running) run(actions.pause(activity.id));
    setFinishing(true);
  };

  const run = (task: Promise<void>): void => {
    setError(null);
    task.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  // Keyboard twins of the Start/Pause/Resume and Finish buttons. While the Finish form is open the timer
  // keys do nothing, so an open form and its pause are never disturbed.
  usePanelShortcuts((shortcut) => {
    if (finishing || submitting) return false;
    if (shortcut === 'timer') {
      run(!inProgress ? actions.startActivity(activity.id) : running ? actions.pause(activity.id) : actions.resume(activity.id));
      return true;
    }
    if (shortcut === 'finish' && inProgress) {
      startFinishing();
      return true;
    }
    return false;
  }, shortcuts && open);

  const classes = ['activity', `activity-${activity.status}`];
  if (grouped) classes.push('activity-attempt');
  if (running) classes.push('running');

  return (
    <article hidden={hidden} className={classes.join(' ')} aria-label={grouped ? `Attempt ${attemptNumber}: ${ACTIVITY_LABELS[activity.type]}` : undefined}>
      <div className={`activity-head${!compact && !grouped ? ' has-leetcode-link' : ''}`}>
        {grouped && !focused ? <span className="muted attempt-number">#{attemptNumber}</span> : null}
        <Badge tone={activity.type}>{ACTIVITY_LABELS[activity.type]}</Badge>
        {!focused && isLongReview(activity) ? <Badge>Long-term review</Badge> : null}
        {!focused && bonus ? <Badge tone="warn">Bonus</Badge> : null}
        {!focused && bonus && open && !inOptionalSection ? <Badge>Optional</Badge> : null}
        {!focused && activity.extra && !bonus ? <Badge>Extra practice</Badge> : null}
        {!focused && variant === 'carried' ? (
          <Badge tone="bad">{`Due ${formatDate(activity.dueDate)}`}</Badge>
        ) : null}
        {!grouped && !focused ? <a
          className="activity-title"
          href={problemHref(activity.slug)}
          {...(openProblemSheet
            ? {
                onClick: (event: MouseEvent<HTMLAnchorElement>) => {
                  event.preventDefault();
                  openProblemSheet(activity.slug);
                },
              }
            : {})}
        >
          {problem?.title ?? activity.slug}
        </a> : null}
        {problem && !grouped && !focused ? (
          <Badge tone={difficultyTone(problem.difficulty)}>
            {problem.difficulty}
          </Badge>
        ) : null}
        {problem && !compact && !grouped ? <span className="muted">{problem.category}</span> : null}
        {grouped && activity.status === 'done' ? <span className="attempt-result muted">
          {`Done · ${activity.outcome ? OUTCOME_LABELS[activity.outcome] : ''} · ${formatMs(activity.totalMs ?? 0)}`}
          {activity.approachMs !== undefined ? ` · approach at ${formatElapsed(activity.approachMs)}` : ''}
          {activity.hintsUsed ? ` · ${hintsLabel(activity.hintsUsed)}` : ''}
        </span> : null}
        {grouped && activity.status === 'skipped' ? <span className="muted">Skipped</span> : null}
        <span className="spacer" />
        {!focused && (!grouped || open) ? <span className="muted">~{formatMinutes(budgetMin)}</span> : null}
        {compact || grouped ? null : (
          <a className="link-out activity-leetcode" href={url} target="_blank" rel="noreferrer">
            LeetCode ↗
          </a>
        )}
      </div>

      {open ? (
        inProgress || focused ? (
          <p className="instruction">{ACTIVITY_INSTRUCTIONS[activity.type]}</p>
        ) : (
          <InstructionSummary text={ACTIVITY_INSTRUCTIONS[activity.type]} />
        )
      ) : null}

      {activity.status === 'done' && !grouped ? (
        <p className="muted">
          {`Done · ${activity.outcome ? OUTCOME_LABELS[activity.outcome] : ''} · ${formatMs(activity.totalMs ?? 0)}`}
          {activity.approachMs !== undefined
            ? ` · approach at ${formatElapsed(activity.approachMs)}`
            : ''}
          {activity.hintsUsed ? ` · ${hintsLabel(activity.hintsUsed)}` : ''}
        </p>
      ) : null}
      {activity.status === 'skipped' && !grouped ? <p className="muted">Skipped</p> : null}

      {open && !finishing ? (
        <div className="row">
          {inProgress ? (
            <TimerBadge
              elapsedMs={elapsed}
              budgetMin={budgetMin}
              running={running}
              showHelpLadder={activity.type === 'new'}
            />
          ) : null}
          {!inProgress ? (
            <Button variant="primary" onClick={() => run(actions.startActivity(activity.id))}>
              {variant === 'carried' ? 'Do now' : 'Start'}
            </Button>
          ) : running ? (
            <Button onClick={() => run(actions.pause(activity.id))}>Pause</Button>
          ) : (
            <Button variant="primary" onClick={() => run(actions.resume(activity.id))}>
              Resume
            </Button>
          )}
          {inProgress && activity.approachMs === undefined ? (
            <Button onClick={() => run(actions.markApproachFound(activity.id))}>Approach found</Button>
          ) : null}
          {inProgress && activity.approachMs !== undefined ? (
            <span className="muted">Approach found at {formatElapsed(activity.approachMs)}</span>
          ) : null}
          {inProgress ? (
            <Button onClick={startFinishing}>Finish</Button>
          ) : null}
          <span className="spacer" />
          {focused ? null : postponable ? (
            <Button
              variant="ghost"
              title="Moves this problem back in the queue, behind the next two. It stays in the program."
              onClick={() => run(actions.postpone(activity.id))}
            >
              Postpone
            </Button>
          ) : movable ? (
            <Button variant="ghost" aria-expanded={moving} onClick={() => setMoving(!moving)}>
              Move…
            </Button>
          ) : (
            <Button
              variant="ghost"
              {...(bonus ? { title: 'Skips this optional problem; another one is offered. It can come back later.' } : {})}
              onClick={() => run(actions.skip(activity.id))}
            >
              {isReviewType(activity.type) && !activity.extra ? 'Stop, redo tomorrow' : 'Skip'}
            </Button>
          )}
        </div>
      ) : null}

      {inProgress && accepted && !finishing ? (
        <div className="accepted-prompt" role="status">
          <p>
            <strong>{acceptedPromptText(accepted)}</strong>
            {accepted.attemptsBefore > 0
              ? ` After ${accepted.attemptsBefore} other ${accepted.attemptsBefore === 1 ? 'attempt' : 'attempts'}.`
              : ''}
          </p>
          {accepted.python ? null : (
            <p className="muted">
              This program is meant to be practised in Python. You may want to re-solve it in Python
              before you finish, but that is up to you.
            </p>
          )}
          <div className="row">
            <Button variant="primary" onClick={startFinishing}>
              Finish this activity…
            </Button>
          </div>
        </div>
      ) : null}

      {moving && movable && !finishing ? (
        <MoveForm
          minDate={today}
          maxDate={addDays(today, MAX_MOVE_DAYS)}
          initialDate={addDays(today, 1)}
          onMove={(date) => actions.moveReview(activity.id, date)}
          onCancel={() => setMoving(false)}
        />
      ) : null}

      {finishing && accepted ? (
        <p className="muted" role="status">
          LeetCode reported Accepted at {formatClockTime(accepted.acceptedAt)} ({languageLabel(accepted.lang)}).
          {accepted.attemptsBefore > 0 ? ` Earlier unsuccessful attempts: ${accepted.attemptsBefore}.` : ''}
          {!accepted.python ? ' This program is meant to be practised in Python.' : ''}
          {' Confirm your outcome and time below. Nothing is saved until you choose Save result.'}
        </p>
      ) : null}

      {finishing ? (
        <OutcomeForm
          initialMinutes={Math.round(elapsed / 60_000)}
          today={today}
          submitting={submitting}
          shortcuts={shortcuts}
          hintsUsed={activity.hintsUsed}
          {...(accepted && !activity.hintsUsed
            ? {
                initialOutcome: 'solo' as const,
                detectedNote: `Accepted was detected at ${formatClockTime(accepted.acceptedAt)}, and you used no hints, so “Solo” is pre-selected. Change it if that is not how it went.`,
              }
            : {})}
          onCancel={() => setFinishing(false)}
          onSubmit={(outcome, totalMs, completedDate, mistakeTags) => {
            setError(null);
            setSubmitting(true);
            const completion = mistakeTags && mistakeTags.length > 0
              ? actions.completeActivity(activity.id, outcome, totalMs, completedDate, mistakeTags)
              : actions.completeActivity(activity.id, outcome, totalMs, completedDate);
            completion.then(
                () => setFinishing(false),
                (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
              )
              .finally(() => setSubmitting(false));
          }}
        />
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </article>
  );
}

/**
 * A planned card shows the gist of its instruction (up to the first colon or sentence end) and keeps the rest one
 * click away; a started card shows the whole instruction.
 */
export function splitInstruction(text: string): [string, string] {
  const colon = text.indexOf(':');
  const stop = text.indexOf('. ');
  const cut = [colon, stop].filter((i) => i > 0 && i < 80).sort((x, y) => x - y)[0] ?? -1;
  if (cut < 0) return [text, ''];
  return [text.slice(0, cut + 1).replace(/:$/, '.'), text.slice(cut + 1).trim()];
}

function InstructionSummary({ text }: { text: string }) {
  const [head, rest] = splitInstruction(text);
  if (!rest) return <p className="instruction">{text}</p>;
  return (
    <details className="instruction instruction-toggle">
      <summary>{head}</summary>
      <span>{rest}</span>
    </details>
  );
}
