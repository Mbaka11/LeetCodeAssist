import { describe, expect, it } from 'vitest';
import { needsBonusSimplify } from './reviews';
import { PROGRAM_QUEUE } from '../data/program';
import { createActivity } from './activities';
import {
  isLongReview,
  isPromotedBonusActivity,
  materializePlan,
  planDay,
  promotedBonusId,
  promotedBonusSlugs,
} from './planner';
import { day, newState, complete, simulateDay } from './testing';
import { validateState } from './state';
import type { Activity, AppState } from './types';

function finished(state: AppState, slug: string, date: string, outcome: Activity['outcome'] = 'solo'): Activity {
  const activity = createActivity(state.activities, { type: 'new', slug, dueDate: date, createdAt: date });
  return { ...activity, status: 'done', completedAt: date, outcome, totalMs: 20 * 60_000 };
}

function queueFinished(extra: Activity[] = []): AppState {
  const base = newState();
  const activities: Activity[] = [...extra];
  for (const slug of PROGRAM_QUEUE) {
    const activity = createActivity(activities, { type: 'new', slug, dueDate: day(1), createdAt: day(1) });
    activities.push({ ...activity, status: 'done', completedAt: day(1), outcome: 'solo', totalMs: 20 * 60_000 });
  }
  return { ...base, activities };
}

describe('post-program training', () => {
  it('round-trips a 60-day history and keeps planning through day 200 without duplicating reviews', () => {
    let state = newState();
    for (let n = 1; n <= 60; n++) state = simulateDay(state, day(n)).state;
    const history = state.activities.filter(a => a.status === 'done');
    state = validateState(JSON.parse(JSON.stringify(state)));
    for (let n = 61; n <= 200; n++) {
      const result = simulateDay(state, day(n));
      state = result.state;
      expect(needsBonusSimplify(state)).toBe(false);
      const refreshed = planDay(state, day(n));
      expect(refreshed.items.filter(i => isLongReview(i.activity)).length).toBeLessThanOrEqual(1);
      expect(refreshed.bonuses.some(b => refreshed.items.some(i => i.activity.slug === b.activity.slug))).toBe(false);
    }
    const restored = validateState(JSON.parse(JSON.stringify(state)));
    expect(restored.activities.filter(a => a.status === 'done' && a.completedAt! <= day(60))).toEqual(history);
    expect(restored.activities.some(isPromotedBonusActivity)).toBe(true);
    expect(restored.activities.some(isLongReview)).toBe(true);
  });
  it('finishes the original queue before promoting free pool work, and keeps open offers separate', () => {
    const active = createActivity([], { type: 'new', slug: 'trapping-rain-water', dueDate: day(61), createdAt: day(61) });
    const state = queueFinished([active]);
    const pool = ['trapping-rain-water', 'largest-rectangle-in-histogram'];
    const plan = planDay(state, day(61), undefined, { bonusPool: pool });
    const promoted = plan.items.filter((item) => item.activity.type === 'new');
    expect(promoted.map((item) => item.activity.slug)).toEqual(['largest-rectangle-in-histogram']);
    expect(promoted.every((item) => isPromotedBonusActivity(item.activity))).toBe(true);
    expect(plan.bonuses.map((item) => item.activity.slug)).toEqual(['trapping-rain-water']);
  });

  it('orders promoted work by weak category history and excludes paid or benchmark slugs', () => {
    const weak = finished(newState(), 'best-time-to-buy-and-sell-stock', day(1), 'solution');
    const state = queueFinished([weak]);
    expect(promotedBonusSlugs(state, ['trapping-rain-water', 'minimum-window-substring'])).toEqual([
      'minimum-window-substring',
      'trapping-rain-water',
    ]);
    expect(promotedBonusSlugs(state, ['contains-duplicate', 'meeting-rooms', 'trapping-rain-water'])).toEqual([
      'trapping-rain-water',
    ]);
  });

  it('marks a promoted pool attempt as regular new work for the normal review cycle', () => {
    const base = newState();
    const activity = { ...createActivity([], { type: 'new', slug: 'trapping-rain-water', dueDate: day(61), createdAt: day(61) }), id: promotedBonusId('trapping-rain-water', day(61)) };
    const done = complete({ ...base, activities: [activity] }, activity.id, 'solo', day(61));
    expect(needsBonusSimplify(done)).toBe(false);
    expect(planDay(done, day(63), undefined, { queue: [], bonusPool: [activity.slug] }).bonuses).toHaveLength(0);
    expect(done.activities.filter((item) => item.slug === activity.slug && item.type === 'recall' && item.status === 'planned').map((item) => item.dueDate)).toEqual([day(62)]);
  });

  it('derives at most one long retention blind, identifies it, and uses blind outcome logic', () => {
    const source = finished(newState(), 'two-sum', day(1));
    const second = finished(newState(), 'valid-anagram', day(2));
    const state: AppState = { ...newState(), activities: [source, second] };
    expect(planDay(state, day(61)).items.some(i => isLongReview(i.activity))).toBe(false);
    state.problemStatus = { 'two-sum': 'mastered', 'valid-anagram': 'mastered' };
    const plan = planDay(state, day(61), undefined, { queue: [], bonusPool: [] });
    const long = plan.items.filter((item) => isLongReview(item.activity));
    expect(long).toHaveLength(1);
    expect(long[0]!.activity.id).toBe(`blind:two-sum:retention-45:${day(46)}`);
    expect(long[0]!.activity.type).toBe('blind');

    const persisted = materializePlan(state, plan);
    expect(long[0]!.activity.dueDate).toBe(day(61));
    const replan = (s: AppState) => planDay(s, day(61), undefined, { queue: [], bonusPool: [] }).items.filter(i => isLongReview(i.activity));
    expect(replan(persisted)).toHaveLength(1);
    expect(replan({ ...state, settings: { ...state.settings, dailyCapMin: 1 } })).toHaveLength(0);
    const failed = complete(persisted, long[0]!.activity.id, 'solution', day(61));
    expect(failed.activities.some((activity) => activity.type === 'resolve' && activity.slug === 'two-sum' && activity.dueDate === day(68))).toBe(true);

    const fresh = materializePlan(state, plan);
    const successful = complete(fresh, long[0]!.activity.id, 'solo', day(61));
    expect(replan(successful)).toHaveLength(1);
    expect(successful.problemStatus['two-sum']).toBe('mastered');
  });

  it('does not duplicate a represented blind or re-offer promoted work as a bonus', () => {
    const existing = finished(newState(), 'two-sum', day(1));
    const blind = createActivity([existing], { type: 'blind', slug: 'two-sum', dueDate: day(46), createdAt: day(46) });
    const state = queueFinished([existing, blind]);
    const plan = planDay(state, day(61), undefined, { bonusPool: [] });
    expect(plan.items.filter((item) => isLongReview(item.activity) && item.activity.slug === 'two-sum')).toHaveLength(0);
    expect(plan.items.some((item) => item.activity.id === blind.id)).toBe(true);
  });
});