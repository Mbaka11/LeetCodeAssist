import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { materializePlan, planDay, type DayPlan } from '../core/planner';
import { day, newState, simulateDay } from '../core/testing';
import type { AppState } from '../core/types';
import { getProblem } from '../data/neetcode150';
import type { AppActions } from '../lib/actions';
import { startExtraPractice } from '../lib/commands';
import { BonusOffers } from './BonusOffers';

const actions = new Proxy({}, { get: () => () => Promise.resolve() }) as AppActions;
const NOW = new Date(2025, 0, 6, 10).getTime();

function render(plan: DayPlan): string {
  return renderToStaticMarkup(
    <BonusOffers plan={plan} now={NOW} actions={actions} budgets={undefined} />,
  );
}

const count = (html: string, needle: string): number => html.split(needle).length - 1;

describe('BonusOffers', () => {
  it('renders both optional offers with the optional / not-in-core-time / reviews hint', () => {
    const plan = planDay(newState(), day(1));
    const html = render(plan);
    expect(html).toContain('Optional bonus problems (2 offered)');
    expect(count(html, 'class="bonus-offer"')).toBe(2);
    expect(count(html, '>Optional</span>')).toBe(0); // the card title already says optional
    expect(html).toContain('not included in today&#x27;s core plan time');
    expect(html).toContain('comes back twice as a rebuild');
    for (const offer of plan.bonuses) {
      expect(html).toContain(getProblem(offer.activity.slug)!.title);
    }
    // Both offers can be started.
    expect(count(html, '>Start</button>')).toBe(2);
  });

  it('shows no time warning next to the offers', () => {
    const html = render(planDay(newState(), day(1)));
    expect(count(html, 'bonus-impact')).toBe(0);
  });

  it('lists finished bonus problems in one line and offers two new ones', () => {
    const first = simulateDay(newState(), day(1), { bonus: true });
    const finished = first.plan.bonuses.map((b) => b.activity.slug);
    const plan = planDay(first.state, day(1));
    expect(plan.completedBonuses).toHaveLength(2);
    const html = render(plan);
    expect(html).toContain('Finished today (2):');
    expect(html).toContain('Logs and the Calendar');
    expect(count(html, 'class="bonus-offer"')).toBe(2);
    for (const slug of finished) {
      expect(plan.bonuses.some((b) => b.activity.slug === slug)).toBe(false);
    }
    // Finished work is not a card: no Done activity is rendered in the offers.
    expect(html).not.toContain('activity-done');
  });

  it('shows the hold message when fewer than two offers are possible', () => {
    const plan = planDay(newState(), day(1));
    const hold = { reason: 'locked' as const, message: 'More bonus problems unlock after Backtracking.' };
    const html = render({ ...plan, bonuses: plan.bonuses.slice(0, 1), bonusHold: hold });
    expect(count(html, 'class="bonus-offer"')).toBe(1);
    expect(html).toContain('More bonus problems unlock after Backtracking.');
  });

  it('renders nothing without offers, hold or finished problems', () => {
    const plan = planDay(newState(), day(1));
    expect(render({ ...plan, bonuses: [], completedBonuses: [], bonusHold: null })).toBe('');
  });
});
