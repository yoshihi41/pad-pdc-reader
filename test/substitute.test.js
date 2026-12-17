import test from 'node:test';
import assert from 'node:assert/strict';
import { awakeningMatch, skillSimilarity, minTurn } from '../js/substitute.js';

const card = (awakenings, superAwakenings = [], sync = 0) => ({ awakenings, superAwakenings, sync });
const want = (...pairs) => new Map(pairs);

test('下位を選ぶと上位も含む: スキブ1つならスキブ+でも合格', () => {
  assert.ok(awakeningMatch(card([21]), want([21, 1])) >= 0);
  assert.ok(awakeningMatch(card([56]), want([21, 1])) >= 0);
  assert.ok(awakeningMatch(card([56]), want([21, 2])) >= 0); // スキブ+1個=スキブ2個
  assert.ok(awakeningMatch(card([21]), want([56, 1])) < 0); // 上位を選んだら下位は不可
  assert.ok(awakeningMatch(card([21, 21]), want([56, 1])) < 0);
});

test('コンボ強化1つなら、プラス・超・極も合格', () => {
  for (const up of [43, 107, 61, 111, 144]) assert.ok(awakeningMatch(card([up]), want([43, 1])) >= 0, `覚醒${up}`);
  assert.ok(awakeningMatch(card([43]), want([107, 1])) < 0);
  assert.ok(awakeningMatch(card([61, 144]), want([43, 2])) >= 0);
});

test('2体攻撃(Way)も上位を含む', () => {
  assert.ok(awakeningMatch(card([96]), want([27, 1])) >= 0);
  assert.ok(awakeningMatch(card([27]), want([27, 2])) < 0);
});

test('全部の条件を満たす必要がある。条件が空ならそのまま通す', () => {
  assert.ok(awakeningMatch(card([21, 27]), want([21, 1], [27, 1])) >= 0);
  assert.ok(awakeningMatch(card([21]), want([21, 1], [27, 1])) < 0);
  assert.equal(awakeningMatch(card([]), want()), 0);
  assert.equal(awakeningMatch(card([]), want([21, 0])), 0);
});

test('超覚醒はモンスター用のときだけ、シンクロ覚醒はどちらでも数える', () => {
  const c = card([21], [56, 27], 130);
  assert.ok(awakeningMatch(c, want([21, 2])) < 0); // アシスト: 基本覚醒だけ
  assert.ok(awakeningMatch(c, want([21, 2]), { monster: true }) >= 0); // 超覚醒のスキブ+
  assert.ok(awakeningMatch(c, want([130, 1]), { monster: true }) >= 0); // シンクロ
  assert.ok(awakeningMatch(c, want([130, 1])) >= 0); // シンクロはアシスト用でも対象
  assert.ok(awakeningMatch(c, want([56, 1], [27, 1]), { monster: true }) < 0); // 超覚醒は1つだけ選べる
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

import { awakeningLayout } from '../js/substitute.js';
test('覚醒の並び: 下位の次に上位、種類ごとにまとめる', () => {
  const layout = awakeningLayout([111, 43, 21, 56, 107, 1, 2, 61, 27, 96, 145, 999]);
  const ids = (title) => layout.find((s) => s.title === title).ids;
  assert.deepEqual(ids('火力'), [27, 96, 43, 107, 61, 111]);
  assert.deepEqual(ids('ステータス'), [1, 2]);
  assert.deepEqual(ids('回復・時間・スキル'), [21, 56, 145]);
  assert.deepEqual(layout.at(-1), { title: 'その他', ids: [999] });
});

import { initialAwakenings, awakeningLayout as layoutOf } from '../js/substitute.js';
test('元キャラの覚醒: スキブ1個+スキブ+1個は、スキブ3個以上で探す', () => {
  assert.deepEqual([...initialAwakenings([21, 56, 27])], [[21, 3], [27, 1]]);
  assert.deepEqual([...initialAwakenings([56, 56])], [[56, 2]]); // 上位だけなら上位のまま
  assert.deepEqual([...initialAwakenings([43, 107, 61])], [[43, 4]]); // +は通常2つぶん
  assert.deepEqual([...initialAwakenings([61])], [[61, 1]]);
});

test('上位と下位を両方選んだときは、合計で数える', () => {
  const sel = want([21, 1], [56, 1]);
  assert.ok(awakeningMatch(card([56, 21]), sel) >= 0);
  assert.ok(awakeningMatch(card([56]), sel) < 0); // 2個ぶんしかない
  assert.ok(awakeningMatch(card([56, 56]), sel) >= 0);
  assert.ok(awakeningMatch(card([21, 21, 21]), want([21, 1], [56, 1])) < 0); // 56が必要
  assert.ok(awakeningMatch(card([43]), want([43, 1], [107, 1])) < 0);
  assert.ok(awakeningMatch(card([107, 61]), want([43, 1], [107, 1])) >= 0);
});

test('縦消しの覚醒(149-153)は火力に並ぶ', () => {
  const ids = layoutOf([149, 150, 151, 152, 153, 78]).find((s) => s.title === '火力').ids;
  assert.deepEqual(ids, [78, 149, 150, 151, 152, 153]);
});

import { isCandidate } from '../js/substitute.js';
test('コンボ強化+は通常のコンボ強化2つぶん', () => {
  assert.ok(awakeningMatch(card([107]), want([43, 2])) >= 0);
  assert.ok(awakeningMatch(card([111]), want([61, 2])) >= 0);
  assert.ok(awakeningMatch(card([125]), want([77, 2])) >= 0); // 闇コンボ強化+
  assert.ok(awakeningMatch(card([77]), want([125, 1])) < 0);
  assert.ok(awakeningMatch(card([96]), want([27, 2])) >= 0);
});
test('Lv1のアシスト武器も候補に含む', () => {
  assert.equal(isCandidate({ types: [5], maxLevel: 1, canAssist: 1 }), true);
  assert.equal(isCandidate({ types: [5], maxLevel: 1, canAssist: 0 }), false);
  assert.equal(isCandidate({ types: [0], maxLevel: 99, canAssist: 1 }), false);
});

test('消滅アシストは付与される覚醒でもマッチする', async () => {
  const { awakeningMatch } = await import('../js/substitute.js');
  const card = { awakenings: [], superAwakenings: [], granted: [91, 109], sync: 0 };
  assert.ok(awakeningMatch(card, new Map([[91, 1]])) >= 0);
  assert.equal(awakeningMatch({ ...card, granted: [] }, new Map([[91, 1]])), -1);
});

test('ソウルは下位覚醒の上位互換。選択時に下位も対象にできる', async () => {
  const { awakeningMatch, relaxSouls } = await import('../js/substitute.js');
  const sbPlus = { awakenings: [56], superAwakenings: [], sync: 0 };
  const soul = { awakenings: [145], superAwakenings: [], sync: 0 };
  assert.ok(awakeningMatch(soul, new Map([[56, 1]])) >= 0); // 下位を選べば上位も対象
  assert.equal(awakeningMatch(sbPlus, new Map([[145, 1]])), -1); // ソウルを選ぶと下位は対象外
  assert.ok(awakeningMatch(sbPlus, relaxSouls(new Map([[145, 1]]))) >= 0); // チェックで対象に
  assert.ok(awakeningMatch(soul, relaxSouls(new Map([[145, 1]]))) >= 0);
});
