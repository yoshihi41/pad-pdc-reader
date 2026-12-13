import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePdc, assistIds, baseIds, missingTeams, isPdcString } from '../js/pdc.js';

const b = (n) => n.toString(36).padStart(2, '0');
const member = (id, assist, pos) =>
  [[0, id], ...(assist ? [[9, assist]] : []), [15, pos]].map(([k, v]) => b(k) + b(v)).join(',');

test('アシスト番号を枠順に取り出す', () => {
  const s = `1,0]1}${member(5000, 12000, 1)}}${member(1, 4000, 0)}}${member(2, 0, 2)}`;
  assert.deepEqual(assistIds(parsePdc(s)), [4000, 12000]);
});

test('2人協力は2Pリーダーを2チーム目に戻す', () => {
  const s = `1,1]0}${member(1, 101, 0)}}${member(2, 102, 5)}]0}${member(3, 103, 1)}`;
  assert.deepEqual(assistIds(parsePdc(s)), [101, 102, 103]);
});

test('PDC以外のQRは拒否する', () => {
  assert.equal(isPdcString('https://example.com'), false);
  assert.throws(() => parsePdc('hello'));
});

test('重複する番号は1つにまとめる', () => {
  const f = parsePdc(`1,0]0}${member(10, 100, 0)}}${member(10, 100, 1)}}${member(20, 200, 2)}`);
  assert.deepEqual(assistIds(f), [100, 200]);
  assert.deepEqual(baseIds(f), [10, 20]);
});

test('読み取れないチームを知らせる', () => {
  const f = parsePdc(`1,2]0}${member(1, 2, 0)}]0}${member(3, 4, 0)}`);
  assert.deepEqual(missingTeams(f), [2]);
});

test('アシストが無い本体も取り出す', () => {
  const f = parsePdc(`1,0]0}${member(10, 100, 0)}}${member(20, 0, 1)}}${member(30, 0, 2)}`);
  assert.deepEqual(baseIds(f), [10, 20, 30]);
  assert.deepEqual(assistIds(f), [100]);
});
