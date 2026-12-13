import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildTree } from '../js/evolution.js';

const data = JSON.parse(await readFile(new URL('../data/cards.json', import.meta.url), 'utf8'));
const list = data.cards.map((c) => ({ id: c[0], root: c[15] }));
const zukan = { list, byId: new Map(list.map((c) => [c.id, c])), evo: data.evo };
const flat = (nodes, parent = 0) => nodes.flatMap((n) => [[n.id, n.kind, parent], ...flat(n.children, n.id)]);

test('究極→転生→アシスト進化がつながる', () => {
  const nodes = new Map(flat(buildTree(7630, zukan)).map(([id, kind, parent]) => [id, [kind, parent]]));
  assert.deepEqual(nodes.get(5634), ['究極進化', 5633]);
  assert.deepEqual(nodes.get(7629), ['転生進化', 5634]);
  assert.deepEqual(nodes.get(7630), ['アシスト進化', 7629]);
});

test('全キャラでツリーに本人が含まれる', () => {
  const missing = list.filter((c) => !flat(buildTree(c.id, zukan)).some(([id]) => id === c.id));
  assert.deepEqual(missing.map((c) => c.id).slice(0, 10), []);
});
