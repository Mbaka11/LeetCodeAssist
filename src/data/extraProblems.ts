/**
 * Problems outside the NeetCode 150 (see `ExtraProblem`), looked up by `getProblem` after the catalog. The registry
 * mirrors `state.extraProblems`: `validateState` and the commands that add a problem refresh it, so screens that only
 * know a slug can still show its title and difficulty.
 */
import type { ExtraProblem, Problem } from '../core/types';

export const EXTRA_CATEGORY = 'LeetCode daily';

let registry = new Map<string, Problem>();

export function problemUrlOf(slug: string): string {
  return `https://leetcode.com/problems/${slug}/`;
}

export function registerExtraProblems(extra: Readonly<Record<string, ExtraProblem>> | undefined): void {
  registry = new Map(
    Object.entries(extra ?? {}).map(([slug, p]) => [
      slug,
      { slug, title: p.title, difficulty: p.difficulty, category: EXTRA_CATEGORY, url: problemUrlOf(slug), neetcodeOrder: 0 },
    ]),
  );
}

export function getExtraProblem(slug: string): Problem | undefined {
  return registry.get(slug);
}
