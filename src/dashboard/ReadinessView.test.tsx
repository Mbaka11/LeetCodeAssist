import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultState } from '../core/state';
import { ReadinessView } from './ReadinessView';
import type { Activity } from '../core/types';
import type { SimulationRecord } from '../core/practiceTypes';

const timer = { startedAt: null, accumulatedMs: 0, running: false };
function activity(slug: string, type: Activity['type'], outcome: Activity['outcome']): Activity {
  return {
    id: `${type}-${slug}`,
    slug,
    type,
    dueDate: '2025-01-01',
    status: 'done',
    timer,
    createdAt: '2025-01-01',
    completedAt: '2025-01-01',
    ...(outcome === undefined ? {} : { outcome }),
  };
}

describe('ReadinessView', () => {
  it('explains missing evidence without inventing a readiness score', () => {
    const html = renderToStaticMarkup(<ReadinessView state={defaultState('2025-01-01')} today="2025-01-01" />);
    expect(html).toContain('Readiness evidence');
    expect(html).toContain('No rated data');
    expect(html).toContain('not a predictive interview score');
    expect(html).toContain('No interview simulation is available yet');
  });

  it('renders rates with denominators, actionable weaknesses and aggregate mocks only', () => {
    const state = defaultState('2025-01-01');
    state.activities = [
      activity('group-anagrams', 'new', 'solution'),
      activity('group-anagrams', 'recall', 'hint'),
      activity('two-sum', 'new', 'solo'),
    ];
    const mock: SimulationRecord = {
      id: 'mock-1', createdAt: Date.parse('2025-01-01T10:00:00Z'), endedAt: Date.parse('2025-01-01T10:30:00Z'),
      slug: 'contains-duplicate', mode: 'global', outcome: 'solved', durationMs: 30 * 60_000, targetMinutes: 35,
      reflection: '', checklist: { clarify: true, examples: true, bruteForce: true, optimize: true, complexity: true, code: true, test: true, communicate: true },
    };
    state.simulations = { [mock.id]: mock };
    const html = renderToStaticMarkup(<ReadinessView state={state} today="2025-01-02" />);
    expect(html).toContain('1/3 solo');
    expect(html).toContain('Actionable weaknesses');
    expect(html).toContain('Similar practice suggestions');
    expect(html).toContain('Mocks');
    expect(html).toContain('1 completed');
    expect(html).not.toContain('Contains Duplicate');
  });
});
