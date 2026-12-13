import test from 'node:test';
import assert from 'node:assert/strict';
import { teamPower, partyOf, formatOku, BASE_CAP } from '../js/power.js';

const card = (id, attrs = [0], types = [5]) => [id, { id, name: `c${id}`, attrs, types, awakenings: [] }];
const byId = new Map([card(1), card(2, [1, 2]), card(3, [6, 3])]);
const member = (id, position, extra = {}) => ({ id, position, assist: 0, level: 99, latents: [], ...extra });
const party = (...members) => { const p = Array(6).fill(null); members.forEach((m) => { p[m.position] = m; }); return p; };
const caps = (effects) => ({ byId, caps: effects });
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

test('属性の数だけ基本上限を足す', () => {
  near(teamPower(party(member(1, 0), member(2, 1)), caps({})).total, BASE_CAP * 3);
});

test('潜在は超限界突破時のみ。10倍は副属性のみのキャラの副属性', () => {
  near(teamPower(party(member(1, 0, { latents: [41] })), caps({})).total, BASE_CAP);
  near(teamPower(party(member(1, 0, { level: 120, latents: [41] })), caps({})).total, BASE_CAP * 5);
  near(teamPower(party(member(3, 0, { level: 120, latents: [57] })), caps({})).total, BASE_CAP * 10);
  near(teamPower(party(member(1, 0, { level: 120, latents: [47] })), caps({})).total, BASE_CAP * 2);
});

test('対象指定: 自分 / サブ / リーダーと助っ人 / 両隣 / 属性', () => {
  const p = party(member(1, 0), member(2, 1), member(1, 5));
  const run = (effect) => teamPower(p, caps({ 1: [effect] })).rows.map((r) => Math.round(r.hits[0].cap));
  assert.deepEqual(run([500, 1, 8]), [21, 500, 21]); // サブ
  assert.deepEqual(run([500, 1, 6]), [500, 21, 500]); // リーダーと助っ人
  assert.deepEqual(run([500, 2, 1]), [21, 500, 21]); // 右隣
  assert.deepEqual(run([500, 3, 2, 0]), [21, 500, 21]); // 水属性
});

test('上限は重複せず高い方', () => {
  const p = party(member(1, 0, { level: 120, latents: [41] }));
  near(teamPower(p, caps({ 1: [[50, 0]] })).total, BASE_CAP * 5);
  near(teamPower(p, caps({ 1: [[500, 0], [300, 0]] })).total, 500);
});

test('2人マルチは相手のリーダーを6枠目にする', () => {
  const formation = { teamCount: 2, teams: [[member(1, 0)], [member(2, 0)]] };
  assert.equal(partyOf(formation, 0)[5].id, 2);
});

test('億と兆の表示', () => {
  assert.equal(formatOku(850.9), '850億');
  assert.equal(formatOku(12345), '1兆2345億');
});
