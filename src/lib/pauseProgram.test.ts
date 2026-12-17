import { describe, expect, it } from 'vitest';
import { addDays, dayIndex } from '../core/dates';
import { planDay } from '../core/planner';
import { START, day, newState } from '../core/testing';
import * as commands from './commands';

function at(date: string, hour = 10): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, 0, 0).getTime();
}

/** Day 3 with the day's plan persisted and its first new problem started. */
function startedDay3() {
  const today = day(3);
  const now = at(today);
  let state = commands.materializeToday(newState(), now);
  const firstNew = planDay(state, today).items.find((i) => i.activity.type === 'new')!.activity.id;
  state = commands.startActivity(state, firstNew, now);
  return { state, today, now, firstNew };
}

describe('pauseProgram', () => {
  it('plans nothing while paused and restarts the same program day on return', () => {
    const { state, today, now } = startedDay3();
    const until = addDays(today, 5);
    const paused = commands.pauseProgram(state, now, until);

    expect(paused.settings.pausedUntil).toBe(until);
    expect(planDay(paused, addDays(today, 2)).items).toHaveLength(0);
    expect(commands.isPaused(paused.settings, addDays(today, 4))).toBe(true);
    expect(commands.isPaused(paused.settings, until)).toBe(false);
    // Day 3 comes back on the return date, with the same problems.
    expect(dayIndex(paused.settings.startDate, until)).toBe(3);
    expect(planDay(paused, until).items.some((i) => i.activity.type === 'new')).toBe(true);
  });

  it('resets started attempts to planned on the return day, with a fresh timer', () => {
    const { state, today, now, firstNew } = startedDay3();
    const until = addDays(today, 5);
    const paused = commands.pauseProgram(state, now + 60_000, until);
    const a = paused.activities.find((x) => x.id === firstNew)!;
    expect(a.status).toBe('planned');
    expect(a.dueDate).toBe(until);
    expect(a.timer).toEqual({ startedAt: null, accumulatedMs: 0, running: false });
  });

  it('rejects a past return date and a second pause', () => {
    const { state, today, now } = startedDay3();
    expect(() => commands.pauseProgram(state, now, today)).toThrow();
    const paused = commands.pauseProgram(state, now, addDays(today, 3));
    expect(() => commands.pauseProgram(paused, now, addDays(today, 6))).toThrow(/already paused/);
  });

  it('resumes early by undoing the unused days', () => {
    const { state, today, now } = startedDay3();
    const paused = commands.pauseProgram(state, now, addDays(today, 5));
    const resumeNow = at(addDays(today, 2));
    const back = commands.resumeProgram(paused, resumeNow);
    expect(back.settings.pausedUntil).toBeUndefined();
    expect(dayIndex(back.settings.startDate, addDays(today, 2))).toBe(3);
    expect(planDay(back, addDays(today, 2)).items.some((i) => i.activity.type === 'new')).toBe(true);
    expect(START).toBeDefined();
  });
});
