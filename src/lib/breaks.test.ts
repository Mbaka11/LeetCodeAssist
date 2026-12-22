import { describe, expect, it } from 'vitest';
import { calendarDays } from '../core/calendar';
import { addDays, dateFromDayIndex, dayIndex } from '../core/dates';
import { planDay } from '../core/planner';
import { START, day, newState } from '../core/testing';
import * as commands from './commands';

function at(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 10).getTime();
}

/** Day 3 with the day's plan persisted and its first new problem started. */
function startedDay3() {
  const today = day(3);
  let state = commands.materializeToday(newState(), at(today));
  const id = planDay(state, today).items.find((i) => i.activity.type === 'new')!.activity.id;
  state = commands.startActivity(state, id, at(today));
  return { state, today, id };
}

describe('breaks', () => {
  it('does not count break days, and past days keep their number', () => {
    const { state, today, id } = startedDay3();
    const back = addDays(today, 6);
    const next = commands.startBreak(state, at(today), today, back);
    const { startDate, breaks } = next.settings;

    expect(startDate).toBe(START);
    expect(dayIndex(startDate, day(2), breaks)).toBe(2);
    expect(dayIndex(startDate, back, breaks)).toBe(3);
    expect(dateFromDayIndex(startDate, 3, breaks)).toBe(back);
    expect(planDay(next, addDays(today, 2)).items).toHaveLength(0);
    expect(planDay(next, back).items.some((i) => i.activity.id === id)).toBe(true);
    expect(next.activities.find((a) => a.id === id)!.status).toBe('planned');

    const calendar = calendarDays(next, back);
    expect(calendar.filter((d) => d.isBreak)).toHaveLength(6);
    expect(calendar.find((d) => d.date === back)!.dayIndex).toBe(3);
  });

  it('runs until it is ended, then goes on with the same day', () => {
    const { state, today, id } = startedDay3();
    const open = commands.startBreak(state, at(today), today);
    const back = addDays(today, 4);
    expect(planDay(open, back).items).toHaveLength(0);
    expect(calendarDays(open, addDays(today, 2)).filter((d) => d.isBreak)).toHaveLength(3);

    const ended = commands.endBreak(open, at(back));
    expect(ended.settings.breaks).toEqual([{ from: today, until: back }]);
    expect(dayIndex(ended.settings.startDate, back, ended.settings.breaks)).toBe(3);
    expect(planDay(ended, back).items.some((i) => i.activity.id === id)).toBe(true);
  });

  it('can be added after the fact and ended early', () => {
    const { state, today } = startedDay3();
    const later = addDays(today, 7);
    const past = commands.startBreak(state, at(later), today, later);
    expect(dayIndex(past.settings.startDate, later, past.settings.breaks)).toBe(3);
    expect(planDay(past, later).items.some((i) => i.activity.type === 'new')).toBe(true);

    const planned = commands.startBreak(state, at(today), today, later);
    const early = commands.endBreak(planned, at(addDays(today, 2)));
    expect(planDay(early, addDays(today, 2)).items.some((i) => i.activity.type === 'new')).toBe(true);
  });

  it('rejects a future start and overlapping breaks', () => {
    const { state, today } = startedDay3();
    expect(() => commands.startBreak(state, at(today), addDays(today, 1))).toThrow();
    const open = commands.startBreak(state, at(today), today);
    expect(() => commands.startBreak(open, at(today), today)).toThrow(/overlaps/);
  });
});
