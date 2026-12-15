import { describe, expect, it } from 'vitest';
import { createActivity } from './activities';
import { reportMistakeTags } from './mistakes';
import { defaultState, deserializeState, serializeState, validateState } from './state';
import type { AppState } from './types';

const done = (id: string, date: string, mistakeTags?: AppState['activities'][number]['mistakeTags']) => ({
  ...createActivity([], { slug: 'two-sum', type: 'new', dueDate: date, createdAt: date }),
  id,
  status: 'done' as const,
  completedAt: date,
  totalMs: 60_000,
  ...(mistakeTags ? { mistakeTags } : {}),
});

describe('optional mistake journal', () => {
  it('round-trips tagged completed activities and keeps untagged legacy records unchanged', () => {
    const state = {
      ...defaultState('2025-01-01'),
      activities: [
        done('tagged', '2025-01-02', ['pattern', 'edge-case']),
        done('legacy', '2025-01-03'),
      ],
    };
    const roundTrip = deserializeState(serializeState(state));
    expect(roundTrip.activities[0]?.mistakeTags).toEqual(['pattern', 'edge-case']);
    expect(roundTrip.activities[1]?.mistakeTags).toBeUndefined();
  });

  it('rejects unknown and duplicate journal tags', () => {
    const state = defaultState('2025-01-01');
    const activity = done('tagged', '2025-01-02', ['pattern']);
    expect(() => validateState({ ...state, activities: [{ ...activity, mistakeTags: ['unknown'] }] })).toThrow(/mistakeTags/);
    expect(() => validateState({ ...state, activities: [{ ...activity, mistakeTags: ['pattern', 'pattern'] }] })).toThrow(/duplicate/);
  });

  it('reports completed tags by credited training date and leaves missing tags at zero', () => {
    const state = {
      ...defaultState('2025-01-01'),
      activities: [
        done('a', '2025-01-02', ['pattern', 'edge-case']),
        done('b', '2025-01-03', ['pattern']),
        { ...done('open', '2025-01-03', ['other']), status: 'planned' as const, completedAt: undefined },
      ],
    };
    expect(reportMistakeTags(state, { from: '2025-01-03', to: '2025-01-03' })).toEqual({
      pattern: 1, algorithm: 0, 'data-structure': 0, implementation: 0, 'edge-case': 0,
      complexity: 0, 'off-by-one': 0, debugging: 0, time: 0, other: 0,
    });
  });
});
