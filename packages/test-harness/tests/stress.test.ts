// Scale: a full-size game (2,000 cards, 150 keywords, 300 battles...) builds cleanly and quickly.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, economyIssues, stressBlueprint } from '#maker';

test('full-size stress game builds with no bugs, fast', () => {
  const bp = stressBlueprint();
  const t = performance.now();
  const r = build(bp);
  const ms = performance.now() - t;
  const bugs = r.problems.filter((p) => p.level === 'bug');
  assert.deepEqual(bugs.map((p) => p.text).slice(0, 3), []);
  assert.deepEqual(economyIssues(bp).filter((i) => i.level === 'bug').map((i) => i.text).slice(0, 3), []);
  assert.ok(ms < 3000, `build took ${Math.round(ms)}ms`);
  assert.ok(bp.cards.length >= 2000 && bp.economy!.campaign!.encounters.length === 300);
});
