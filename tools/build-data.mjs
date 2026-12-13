// 図鑑データ生成: node tools/build-data.mjs [ローカルのPADDashFormationディレクトリ]
import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/monsters-info/';
const local = process.argv[2];

async function load(name) {
  if (local) return JSON.parse(await readFile(`${local}/monsters-info/${name}`, 'utf8'));
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

const [mon, skill] = await Promise.all([load('mon_ja.json'), load('skill_ja.json')]);
const skills = {};
const addSkill = (id) => {
  const s = skill[id];
  if (!id || !s || !s.name) return 0;
  skills[id] ??= [s.name, s.description, s.initialCooldown, s.maxLevel];
  return id;
};
const max = (v) => v?.max ?? 0;

// [id, 名前, 属性, タイプ, レア, コスト, 最大Lv, HP, 攻撃, 回復, 覚醒, 超覚醒, スキルID, LSID, アシスト可, 進化元ID, 別名]
const cards = mon
  .filter((c) => c && c.id > 0 && c.enabled && c.name)
  .map((c) => [
    c.id, c.name, c.attrs, c.types, c.rarity, c.cost, c.maxLevel,
    max(c.hp), max(c.atk), max(c.rcv), c.awakenings, c.superAwakenings,
    addSkill(c.activeSkillId), addSkill(c.leaderSkillId),
    c.canAssist ? 1 : 0, c.evoRootId, (c.altName ?? []).join(' '),
  ]);

if (cards.length < 10000) throw new Error(`カード数が少なすぎます: ${cards.length}`);
await writeFile(new URL('../data/cards.json', import.meta.url), JSON.stringify({ cards, skills }));
console.log(`cards: ${cards.length}, skills: ${Object.keys(skills).length}`);
