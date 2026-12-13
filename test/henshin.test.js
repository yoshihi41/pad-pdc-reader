import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { originResolver } from '../js/henshin.js';
import { baseIds } from '../js/pdc.js';

const { evo } = JSON.parse(await readFile(new URL('../data/cards.json', import.meta.url), 'utf8'));
const origin = originResolver(evo);

test('変身後の番号は変身前になる', () => {
  const team = [14101, 13550, 13567, 13826, 14110, 14110].map((id) => ({ id }));
  assert.deepEqual(baseIds({ teams: [team] }, origin), [14100, 13550, 13567, 13826, 14109]);
});

test('単体で入手できるキャラと、変身し合う組', () => {
  assert.equal(origin(5802), 5802); // 進化できるので置き換えない
  assert.equal(origin(9207), 9206);
  assert.equal(origin(8617), 8614); // ランダム変身
  assert.equal(origin(5987), 5986);
  assert.equal(origin(14100), 14100);
});
