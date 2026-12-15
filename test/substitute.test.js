import test from 'node:test';
import assert from 'node:assert/strict';
import { countAwakenings, requirements, matchUnits, totalUnits, skillSimilarity, minTurn } from '../js/substitute.js';

const reqs = (ids, level) => requirements(countAwakenings(ids), level);

test('厳密: 同じ覚醒だけ数える', () => {
  const r = reqs([21, 21, 27], 'strict');
  assert.equal(totalUnits(r), 3);
  assert.equal(matchUnits(r, [21, 27]), 2);
  assert.equal(matchUnits(r, [56, 27]), 1); // スキブ+は別扱い
});

test('上位互換: スキブ+1個はスキブ2個と同じ', () => {
  const r = reqs([21, 21], 'upper');
  assert.equal(matchUnits(r, [56]), 2);
  assert.equal(matchUnits(r, [21]), 1);
});

test('ゆるめ: ソウルはどれでも、火力系はまとめる', () => {
  assert.equal(matchUnits(reqs([145, 145], 'strict'), [146, 147]), 0);
  assert.equal(matchUnits(reqs([145, 145], 'loose'), [146, 147]), 2);
  assert.equal(matchUnits(reqs([27, 45], 'loose'), [43, 107]), 2);
});

test('超覚醒を1つ数える', () => {
  const r = reqs([21, 21], 'strict');
  assert.equal(matchUnits(r, [21], [21, 27]), 2);
  assert.equal(matchUnits(r, [21], []), 1);
});

test('スキルの類似度', () => {
  const a = { skillId: 1, skill: ['A', '[火]を[水]に変化。敵の行動を2ターン遅らせる。', 10, 5] };
  const same = { skillId: 1, skill: a.skill };
  const near = { skillId: 2, skill: ['B', '[火]を[木]に変化。敵の行動を3ターン遅らせる。', 12, 6] };
  const far = { skillId: 3, skill: ['C', '自分のHPを全回復。', 5, 3] };
  const sig = { 1: [1, 2], 2: [1, 2], 3: [9] };
  assert.equal(skillSimilarity(a, same, sig), 1);
  assert.ok(skillSimilarity(a, near, sig) > 0.6);
  assert.ok(skillSimilarity(a, far, sig) < 0.2);
  assert.equal(minTurn(a), 6);
});
