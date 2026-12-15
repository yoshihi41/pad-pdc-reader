import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newCondition, skillMatches, conditionsFromEffects, turnMatches } from '../js/skill-search.js';

const data = JSON.parse(await readFile(new URL('../data/cards.json', import.meta.url), 'utf8'));
const cond = (cat, set) => { const c = newCondition(cat); set(c.values); return c; };

test('変換: 水を作るスキルを探せる', () => {
  const water = cond(1, (v) => { v.orbs.sel = 1 << 1; });
  const ids = Object.keys(data.fx).filter((id) => skillMatches(data.fx[id], [[water]]));
  assert.ok(ids.length > 100);
  assert.ok(ids.every((id) => data.fx[id].some((e) => e[0] === 1 && (e[2] & 2))));
});

test('And / Or と 数値', () => {
  const effects = [[1, 1, 0b11, 2, 0, 0]];
  const both = (all) => cond(1, (v) => { v.orbs.sel = 0b101; v.orbs.all = all; });
  assert.equal(skillMatches(effects, [[both(false)]]), true); // 火 or 木
  assert.equal(skillMatches(effects, [[both(true)]]), false); // 火 and 木
  const colors = (op, value) => cond(1, (v) => { v.count = { op, value }; });
  assert.equal(skillMatches(effects, [[colors('gte', 2)]]), true);
  assert.equal(skillMatches(effects, [[colors('eq', 3)]]), false);
});

test('条件1 または 条件2、ランダム内の効果は既定で無視', () => {
  const lock = cond(7, () => {});
  const nail = cond(10, () => {});
  const effects = [[7, 0, 1023, 0, 0, 0], [10, 0, 1, 0, 0, 1], [3, 0, 1, 0, 0, 2]];
  assert.equal(skillMatches(effects, [[lock, nail]]), false);
  assert.equal(skillMatches(effects, [[lock, nail]], { random: true }), true);
  assert.equal(skillMatches(effects, [[nail], [lock]]), true);
});

test('元スキルから条件を作ると、元スキル自身が合う', () => {
  let n = 0;
  for (const c of data.cards.slice(-300)) {
    const fx = data.fx[c[17]];
    if (!fx) continue;
    n++;
    assert.equal(skillMatches(fx, [conditionsFromEffects(fx)], { random: true }), true, `No.${c[0]}`);
  }
  assert.ok(n > 100);
});

test('ターン条件', () => {
  const skill = ['x', '', 15, 6]; // 15 → 10ターン
  assert.equal(turnMatches(skill, { which: 'max', op: 'lte', value: 10 }), true);
  assert.equal(turnMatches(skill, { which: 'first', op: 'lte', value: 10 }), false);
});
