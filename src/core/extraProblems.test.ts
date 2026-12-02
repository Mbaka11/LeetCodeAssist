import { describe, expect, it } from 'vitest';
import { problemStats, defaultState, validateState } from './state';
import { planDay } from './planner';
import { catalogProblems } from './catalog';
import { getProblem } from '../data/neetcode150';
import { registerExtraProblems } from '../data/extraProblems';
import { completeActivity, startDaily } from '../lib/commands';

const DAILY = { slug: 'smallest-string-with-swaps', title: 'Smallest String With Swaps', difficulty: 'Medium' as const, tags: ['Union-Find', 'Sorting'], date: '2026-12-02' };
const day = (d: string, h = 12): number => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();
const start = '2026-12-01';

function finishDaily(state: ReturnType<typeof defaultState>, outcome: 'solo' | 'hint', when = day('2026-12-02')) {
  const started = startDaily(state, DAILY, when);
  return { id: started.activityId, state: completeActivity(started.state, started.activityId, { outcome }, when + 60_000) };
}

describe('the LeetCode daily outside the NeetCode 150', () => {
  const base = defaultState(start);

  it('is stored with the problem, looked up like a catalog problem, and never enters a catalog', () => {
    const { state } = startDaily(base, DAILY, day('2026-12-02'));
    expect(state.extraProblems?.[DAILY.slug]).toMatchObject({ title: DAILY.title, difficulty: 'Medium', source: 'daily' });
    expect(getProblem(DAILY.slug)).toMatchObject({ title: DAILY.title, difficulty: 'Medium', category: 'LeetCode daily' });
    expect(catalogProblems('neetcode150').some((p) => p.slug === DAILY.slug)).toBe(false);
    expect(problemStats(state).overall.total).toBe(150);
    // The started activity is optional extra practice of today.
    const a = state.activities.find((x) => x.slug === DAILY.slug)!;
    expect(a).toMatchObject({ type: 'new', extra: true, status: 'in_progress' });
  });

  it('does not touch the plan, pace or the program counter', () => {
    const before = planDay(base, '2026-12-02');
    const { state } = finishDaily(base, 'solo');
    const after = planDay(state, '2026-12-02');
    expect(after.pace.actual).toBe(before.pace.actual);
    expect(after.items.map((i) => i.activity.slug)).toEqual(before.items.map((i) => i.activity.slug));
  });

  it('is finished for good when solved alone: no review is scheduled', () => {
    const { state } = finishDaily(base, 'solo');
    expect(state.activities.filter((a) => a.slug === DAILY.slug && a.status === 'planned')).toEqual([]);
    expect(state.problemStatus[DAILY.slug]).toBe('reviewed');
  });

  it('comes back once as a rebuild 3 days later when it needed help, and no more after a solo rebuild', () => {
    const { state } = finishDaily(base, 'hint');
    const planned = state.activities.filter((a) => a.slug === DAILY.slug && a.status === 'planned');
    expect(planned.map((a) => [a.type, a.dueDate])).toEqual([['rebuild', '2026-12-05']]);
    const rebuild = planned[0]!;
    const done = completeActivity(state, rebuild.id, { outcome: 'solo' }, day('2026-12-05'));
    expect(done.activities.filter((a) => a.slug === DAILY.slug && a.status === 'planned')).toEqual([]);
    expect(done.problemStatus[DAILY.slug]).toBe('reviewed');
  });

  it('starting a daily that is a NeetCode 150 problem stores nothing extra', () => {
    const { state } = startDaily(base, { ...DAILY, slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy' }, day('2026-12-02'));
    expect(state.extraProblems).toBeUndefined();
  });
});

describe('extraProblems validation', () => {
  const base = defaultState(start);
  const ok = { title: 'T', difficulty: 'Easy', tags: ['Array'], source: 'daily', date: '2026-12-02' };

  it('round-trips and refreshes the registry', () => {
    registerExtraProblems(undefined);
    expect(getProblem('some-problem')).toBeUndefined();
    const valid = validateState({ ...base, extraProblems: { 'some-problem': ok } });
    expect(valid.extraProblems?.['some-problem']).toEqual(ok);
    expect(getProblem('some-problem')?.title).toBe('T');
    expect(validateState(JSON.parse(JSON.stringify(valid))).extraProblems).toEqual(valid.extraProblems);
    registerExtraProblems(undefined);
  });

  it('rejects malformed entries', () => {
    for (const bad of [
      { 'Not A Slug': ok },
      { x: { ...ok, difficulty: 'Impossible' } },
      { x: { ...ok, title: '' } },
      { x: { ...ok, tags: ['a'.repeat(41)] } },
      { x: { ...ok, date: 'yesterday' } },
      { x: { ...ok, source: 'other' } },
    ]) expect(() => validateState({ ...base, extraProblems: bad })).toThrow();
  });
});
