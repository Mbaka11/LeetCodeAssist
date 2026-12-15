import { describe, expect, it } from 'vitest';
import { problemStats, defaultState, validateState } from './state';
import { planDay } from './planner';
import { catalogProblems } from './catalog';
import { getProblem } from '../data/neetcode150';
import { registerExtraProblems } from '../data/extraProblems';
import { createActivity } from './activities';
import { completeActivity, needsDailyRepair, repairDailyActivities, startDaily } from '../lib/commands';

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
  it('keeps the daily and its one redo out of the plan, and adds no further review', () => {
    const { id, state } = finishDaily(base, 'hint');
    const a = state.activities.find((x) => x.id === id)!;
    expect(a.daily).toBe(true);
    // Neither the finished daily nor its redo ever show in Today's plan, carried items or bonus offers.
    const redo = state.activities.find((x) => x.type === 'rebuild' && x.slug === DAILY.slug)!;
    expect(redo).toMatchObject({ daily: true, extra: true, dueDate: '2026-12-05', status: 'planned' });
    for (const date of ['2026-12-02', '2026-12-05', '2026-12-06']) {
      const plan = planDay(state, date);
      const all = [...plan.items, ...plan.carriedOver, ...plan.bonuses, ...plan.completedBonuses];
      expect(all.some((i) => i.activity.slug === DAILY.slug)).toBe(false);
    }
    // Failing the redo again schedules nothing else.
    const when = day('2026-12-05');
    const started = { ...state, activities: state.activities.map((x) => (x.id === redo.id ? { ...x, status: 'in_progress' as const } : x)) };
    const after = completeActivity(started, redo.id, { outcome: 'stuck' }, when);
    expect(after.activities.filter((x) => x.slug === DAILY.slug && x.status === 'planned')).toEqual([]);
  });

  it('solved alone it is finished: no redo is scheduled', () => {
    const { state } = finishDaily(base, 'solo');
    expect(state.activities.filter((x) => x.slug === DAILY.slug && x.status === 'planned')).toEqual([]);
  });
  it('moves a daily saved by an earlier build into the daily card', () => {
    const legacy = defaultState(start);
    const mk = (type: 'new' | 'rebuild', extra: boolean, dueDate: string, status: 'done' | 'planned') => ({
      ...createActivity([], { type, slug: DAILY.slug, dueDate, createdAt: dueDate, ...(extra ? { extra: true } : {}) }), status,
      ...(status === 'done' ? { completedAt: dueDate, outcome: 'hint' as const, totalMs: 600_000 } : {}) });
    const state = { ...legacy, activities: [mk('new', true, '2026-12-01', 'done'), mk('rebuild', false, '2026-12-04', 'planned')] };
    expect(needsDailyRepair(state)).toBe(true);
    const fixed = repairDailyActivities(state);
    expect(fixed.activities.every((a) => a.daily === true && a.extra === true)).toBe(true);
    expect(fixed.extraProblems?.[DAILY.slug]).toMatchObject({ title: 'Smallest String With Swaps', source: 'daily' });
    expect(needsDailyRepair(fixed)).toBe(false);
    const plan = planDay(fixed, '2026-12-04');
    expect([...plan.items, ...plan.carriedOver].some((i) => i.activity.slug === DAILY.slug)).toBe(false);
  });
});
