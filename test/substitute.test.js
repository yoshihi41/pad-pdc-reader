import test from 'node:test';
import assert from 'node:assert/strict';
import { awakeningOptions, awakeningsMatch, awakeningScore, skillSimilarity, minTurn } from '../js/substitute.js';

test('元の覚醒が初期値、上位互換が候補に出る', () => {
  const o = awakeningOptions([56, 56, 27]);
  assert.deepEqual(o.slice(0, 2), [{ awk: 56, count: 2, min: 0, original: true }, { awk: 27, count: 1, min: 0, original: true }]);
  const alt = o.filter((x) => !x.original);
  assert.ok(alt.some((x) => x.awk === 21 && x.min === 0)); // スキブ
  assert.ok(alt.some((x) => x.awk === 96)); // 2体攻撃+
});

test('ソウルは、他のソウル・スキブ・操作時間延長も候補', () => {
  const awks = awakeningOptions([145]).map((o) => o.awk);
  for (const a of [146, 147, 21, 56, 19, 53]) assert.ok(awks.includes(a), `覚醒${a}`);
});

test('コンボ強化はプラス・超・極も候補', () => {
  const awks = awakeningOptions([43]).map((o) => o.awk);
  for (const a of [107, 61, 111, 144]) assert.ok(awks.includes(a), `覚醒${a}`);
});

test('個数以上で絞り込む(0は条件なし)', () => {
  const opts = [{ awk: 21, min: 0 }, { awk: 56, min: 1 }];
  assert.equal(awakeningsMatch([56, 27], opts), true);
  assert.equal(awakeningsMatch([21, 21], opts), false);
  assert.equal(awakeningsMatch([21, 21], [{ awk: 21, min: 2 }]), true);
  assert.equal(awakeningScore([56, 56], [{ awk: 56, min: 1 }]), 2);
});

test('スキルの類似度', () => {
  const a = { skillId: 1, skill: ['A', '[火]を[水]に変化。敵の行動を2ターン遅らせる。', 10, 5] };
  const near = { skillId: 2, skill: ['B', '[火]を[木]に変化。敵の行動を3ターン遅らせる。', 12, 6] };
  const far = { skillId: 3, skill: ['C', '自分のHPを全回復。', 5, 3] };
  const sig = { 1: [1, 2], 2: [1, 2], 3: [9] };
  assert.equal(skillSimilarity(a, { skillId: 1, skill: a.skill }, sig), 1);
  assert.ok(skillSimilarity(a, near, sig) > 0.6);
  assert.ok(skillSimilarity(a, far, sig) < 0.2);
  assert.equal(minTurn(a), 6);
});
