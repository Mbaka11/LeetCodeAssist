import { Card } from '../components/Card';
import { Stat } from '../components/Stat';
import { readinessSummary, type ReadinessMetric } from '../core/readiness';
import type { AppState } from '../core/types';
import { formatMinutes } from '../lib/format';
import { problemHref } from '../lib/route';

function percent(metric: ReadinessMetric): string {
  return metric.soloRate === null ? 'No rated data' : `${Math.round(metric.soloRate * 100)}%`;
}

function denominator(metric: ReadinessMetric): string {
  return metric.rated > 0 ? `${metric.solo}/${metric.rated} solo` : `0/${metric.total} rated`;
}

function metricHint(metric: ReadinessMetric): string {
  return `${denominator(metric)} · ${metric.missing} missing outcome${metric.missing === 1 ? '' : 's'}`;
}

function relationLabel(relation: string): string {
  return relation.replace(/-/g, ' ');
}

export function ReadinessView({ state, today }: { state: AppState; today: string }) {
  const summary = readinessSummary(state, today);
  const speedHint = summary.speed.attemptsWithTime > 0
    ? `median ${formatMinutes(summary.speed.medianMinutes ?? 0)} · ${summary.speed.attemptsWithTime} timed`
    : 'No completed attempts with time';
  const approachHint = summary.speed.approachAttempts > 0
    ? `median ${formatMinutes(summary.speed.medianApproachMinutes ?? 0)} · ${summary.speed.approachAttempts} recorded`
    : 'No approach timestamps recorded';
  return (
    <div className="stack readiness-page">
      <Card title="Readiness evidence">
        <p className="readiness-intro">
          A conservative view of your completed history through <strong>{summary.asOf}</strong>. It reports evidence and
          denominators, not a predictive interview score.
        </p>
        <div className="stats readiness-stats">
          <Stat label="Solo rate" value={percent(summary.solo)} hint={`${metricHint(summary.solo)} · ${summary.distinctProblems} problems`} />
          <Stat label="Speed" value={summary.speed.medianMinutes === null ? '–' : formatMinutes(summary.speed.medianMinutes)} hint={speedHint} />
          <Stat label="Approach found" value={summary.speed.approachRate === null ? '–' : `${Math.round(summary.speed.approachRate * 100)}%`} hint={approachHint} />
          <Stat label="Related first attempts" value={percent(summary.transfer)} hint={`${metricHint(summary.transfer)} · after a similar problem`}  />
          <Stat label="Mocks" value={`${summary.mocks.solved}/${summary.mocks.rated}`} hint={`${summary.mocks.completed} completed · solved self-rating · ${summary.mocks.missing} missing outcome`} />
        </div>
        <p className="muted readiness-note">
          Solo means an explicit Solo result with no recorded hint. Missing outcomes stay in attempt denominators where
          applicable, but cannot be treated as success.
        </p>
      </Card>

      <div className="readiness-grid">
        <Card title="Evidence ladder">
          <div className="readiness-ladder">
            <div><strong>Learned</strong><span>{summary.statuses.learned}</span><small>completed first work</small></div>
            <div><strong>Reviewed</strong><span>{summary.statuses.reviewed}</span><small>completed spaced review</small></div>
            <div><strong>Mastered</strong><span>{summary.statuses.mastered}</span><small>at least one blind Solo</small></div>
            <div><strong>Retained</strong><span>{summary.statuses.retained}</span><small>latest blind was a solo long-term review</small></div>
          </div>
          <p className="muted readiness-note">These are distinct problems, not a single score. A status is not upgraded by an unrated attempt.</p>
        </Card>
        <Card title="Unfamiliar vs repeat">
          <div className="readiness-compare">
            <div><strong>Unfamiliar</strong><span>{percent(summary.familiarity.unfamiliar)}</span><small>{metricHint(summary.familiarity.unfamiliar)}</small></div>
            <div><strong>Repeat</strong><span>{percent(summary.familiarity.repeat)}</span><small>{metricHint(summary.familiarity.repeat)}</small></div>
          </div>
          <p className="muted readiness-note">The first completed attempt for each problem is unfamiliar; later attempts are repeat evidence.</p>
        </Card>
      </div>

      <Card title="Blind retention">
        <div className="readiness-retention">
          <Stat label="Blind attempts" value={summary.retention.blindAttempts} hint={metricHint(summary.retention)} />
          <Stat label="Blind solo rate" value={percent(summary.retention)} hint="Rated blind attempts only" />
          <Stat label="Retained problems" value={summary.retention.retainedProblems} hint="Solo at the latest long-term blind check" />
        </div>
        <p className="muted readiness-note">Blind reviews test recall. To estimate transfer, related first attempts count a new problem only after an earlier day with a linked pattern or a problem that lists it as the next challenge. First logged does not guarantee unseen.</p>
      </Card>

      <Card title="Category breakdown">
        {summary.categories.length === 0 ? <p className="muted">No completed, non-benchmark attempts yet.</p> : (
          <div className="table-scroll">
            <table className="table readiness-table">
              <thead><tr><th>Category</th><th>Problems</th><th>Solo rate</th><th>Evidence</th></tr></thead>
              <tbody>
                {summary.categories.map((category) => (
                  <tr key={category.category}>
                    <th scope="row">{category.category}</th>
                    <td>{category.problems}</td>
                    <td>{percent(category)} <span className="muted">({denominator(category)})</span></td>
                    <td>{category.missing > 0 ? `${category.missing} missing` : 'complete outcomes'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="readiness-grid">
        <Card title="Actionable weaknesses">
          {summary.weaknesses.length === 0 ? (
            <p className="muted">No category has at least two rated attempts below 75% solo. That is not proof that every category is strong.</p>
          ) : (
            <ul className="readiness-list">
              {summary.weaknesses.map((weakness) => (
                <li key={weakness.category}>
                  <strong>{weakness.category}</strong> <span className="muted">{percent(weakness)} ({denominator(weakness)})</span>
                  <div>{weakness.recommendation}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Similar practice suggestions">
          {summary.suggestions.length === 0 ? (
            <p className="muted">Finish a rated attempt that needs help to unlock targeted, catalog-based suggestions.</p>
          ) : (
            <ul className="readiness-list">
              {summary.suggestions.map((suggestion) => (
                <li key={suggestion.slug}>
                  <a href={problemHref(suggestion.slug)}>{suggestion.title}</a>
                  <span className="muted"> · {relationLabel(suggestion.relation)} · from {suggestion.fromProblem}</span>
                  <div>{suggestion.rationale}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Data limits">
        <ul className="readiness-list readiness-limits">
          {summary.missingData.map((note) => <li key={note}>{note}</li>)}
        </ul>
        <p className="muted readiness-note">Mock results are aggregated only; reserved benchmark problem identities are intentionally not shown here.</p>
      </Card>
    </div>
  );
}