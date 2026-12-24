import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: {}, querySelector: () => null, getElementById: () => null };
globalThis.history = { replaceState() {} };
globalThis.window = { addEventListener() {} };
document.addEventListener = () => {};
const { seasonOf } = await import('../js/theme.js');

test('日付からおすすめのテーマを選ぶ', () => {
  const at = (m, d) => seasonOf(new Date(2026, m - 1, d));
  assert.equal(at(12, 24), 'xmas');
  assert.equal(at(12, 25), 'xmas');
  assert.equal(at(12, 26), 'newyear');
  assert.equal(at(1, 7), 'newyear');
  assert.equal(at(1, 8), 'pad');
  assert.equal(at(3, 20), 'sakura');
  assert.equal(at(8, 1), 'summer');
  assert.equal(at(10, 31), 'halloween');
  assert.equal(at(11, 15), 'pad');
});
