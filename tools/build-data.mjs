// 図鑑データ生成: node tools/build-data.mjs [ローカルのPADDashFormationディレクトリ]
import { readFile, writeFile } from 'node:fs/promises';
import { createSkillParser } from './skill-parser.mjs';
import { featuresFor } from './skill-features.mjs';

const BASE = 'https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/monsters-info/';
const local = process.argv[2];

async function load(name) {
  if (local) return JSON.parse(await readFile(`${local}/monsters-info/${name}`, 'utf8'));
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

// 解析コードは別リポジトリのものなので、ローカルがなければ取得して一時フォルダに置く
async function fetchSource() {
  const { mkdtemp, writeFile: write } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(`${tmpdir()}/pdf-`);
  for (const f of ['script-universal_function.js', 'script-skill-parser.js']) {
    const res = await fetch(`https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/${f}`);
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    await write(`${dir}/${f}`, await res.text());
  }
  return dir;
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

const COMPOSITE = new Set([116, 138, 232, 233]);
// 消滅アシスト(スキル250)で、アシストが消滅した後に付与される覚醒
function grantedAwakenings(id, seen = new Set()) {
  const s = skill[id];
  if (!s || seen.has(id)) return [];
  seen.add(id);
  if (COMPOSITE.has(s.type)) return s.params.flatMap((p) => grantedAwakenings(p, seen));
  return s.type === 250 ? s.params.filter((a) => a > 0) : [];
}

// 使うたびに進化するスキル(232)・進化して最初に戻るスキル(233)の、2段階目以降のスキルID
function evolvedStages(id) {
  const s = skill[id];
  if (!s || (s.type !== 232 && s.type !== 233)) return null;
  const rest = s.params.slice(1).filter((p) => addSkill(p));
  return rest.length ? [s.type === 233 ? 1 : 0, ...rest] : null;
}

// [id, 名前, 属性, タイプ, レア, コスト, 最大Lv, HP, 攻撃, 回復, 覚醒, 超覚醒, スキルID, LSID, アシスト可, 進化元ID, 別名, スキルID, シンクロ覚醒ID]
const cards = mon
  .filter((c) => c && c.id > 0 && c.enabled && c.name)
  .map((c) => [
    c.id, c.name, c.attrs, c.types, c.rarity, c.cost, c.maxLevel,
    max(c.hp), max(c.atk), max(c.rcv), c.awakenings, c.superAwakenings,
    addSkill(c.activeSkillId), addSkill(c.leaderSkillId),
    c.canAssist ? 1 : 0, c.evoRootId, (c.altName ?? []).join(' '), c.activeSkillId || 0, c.syncAwakening || 0, grantedAwakenings(c.activeSkillId), evolvedStages(c.activeSkillId),
  ]);

// 代用探し用。スキルを構成する効果の種類番号 (複合スキルは中身まで展開)
function leafTypes(id, seen = new Set()) {
  const s = skill[id];
  if (!s || seen.has(id)) return [];
  seen.add(id);
  if (COMPOSITE.has(s.type)) return s.params.flatMap((p) => leafTypes(p, seen));
  return s.type ? [s.type] : [];
}
// スキル検索用。PADDashFormationのスキル解析を使って、効果の一覧を作る
// (ローカルのディレクトリを指定したときだけ作れる。GitHub Actionsでは取得して使う)
const fx = {};
{
  const dir = local ?? await fetchSource();
  const parse = await createSkillParser(dir, skill);
  for (const c of cards) {
    const id = c[17];
    if (!id || fx[id]) continue;
    const list = featuresFor(parse, id);
    if (list.length) fx[id] = list;
  }
}

const sig = {};
for (const c of cards) {
  const id = c[17];
  if (id && !sig[id]) sig[id] = [...new Set(leafTypes(id))].sort((a, b) => a - b);
}

// ダメージ上限を変えるスキル効果。[上限(億), 対象の指定方法, 値1, 値2]
// 指定方法 0:自分 1:自分/リーダー/助っ人/サブのフラグ 2:右隣/左隣/自分のフラグ 3:属性フラグ,タイプフラグ
function capEffects(skillId, seen = new Set()) {
  const s = skill[skillId];
  if (!s || seen.has(skillId)) return [];
  seen.add(skillId);
  const p = s.params;
  switch (s.type) {
    case 241: return [[p[1], 0]];
    case 246: return [[p[2], 0]];
    case 247: return [[p[3], 0]];
    case 258: return [[p[1], 1, p[2]]];
    case 266: return [[p[1], 2, p[2]]];
    case 263: return [[p[1], 3, p[2] ?? 0, p[3] ?? 0]];
    case 248: return p.slice(1).flatMap((id) => capEffects(id, seen));
    case 116: case 138: case 232: case 233: {
      const out = [];
      for (const id of p) {
        // 279は「敵が○属性の時」。以降の効果は敵に依存するので数えない
        if (skill[id]?.type === 279) break;
        out.push(...capEffects(id, seen));
      }
      return out;
    }
    default: return [];
  }
}
// スキルを分解して変身先を探す
function transformTargets(skillId, seen = new Set()) {
  const s = skill[skillId];
  if (!s || seen.has(skillId)) return [];
  seen.add(skillId);
  if (s.type === 202) return [s.params[0]];
  return [116, 138, 232, 233].includes(s.type) ? s.params.flatMap((id) => transformTargets(id, seen)) : [];
}
const caps = {};
for (const c of mon) {
  if (!c?.enabled) continue;
  const effects = capEffects(c.activeSkillId);
  for (const id of transformTargets(c.activeSkillId)) effects.push(...capEffects(mon[id]?.activeSkillId));
  const unique = [...new Map(effects.filter((e) => e[0] > 0).map((e) => [e.join(), e])).values()];
  if (unique.length) caps[c.id] = unique;
}

// 進化ツリー用。[進化元ID, 進化の種類, 変身先ID]
const byId = new Map(mon.filter((c) => c?.enabled).map((c) => [c.id, c]));
const kinds = new Map();
function evoKind(c, seen = new Set()) {
  if (kinds.has(c.id)) return kinds.get(c.id);
  const parent = byId.get(c.evoBaseId);
  if (!parent || parent.id === c.id || seen.has(c.id)) return '';
  seen.add(c.id);
  let kind;
  if (c.evoMaterials[0] === 0xffff) kind = '試練進化';
  else if (c.evoMaterials.includes(3826)) kind = 'ドット進化';
  else if (c.awakenings.includes(49)) kind = 'アシスト進化';
  else if (c.isUltEvo) kind = parent.isUltEvo ? '超究極進化' : '究極進化';
  else if (parent.isUltEvo) kind = '転生進化';
  else kind = evoKind(parent, seen) === '転生進化' ? '超転生進化' : '進化';
  kinds.set(c.id, kind);
  return kind;
}
const evo = {};
for (const c of byId.values()) {
  const base = c.evoBaseId !== c.id && byId.has(c.evoBaseId) ? c.evoBaseId : 0;
  const henshin = [...new Set(c.henshinTo ?? [])].filter((id) => id !== c.id && byId.has(id));
  if (base || henshin.length) evo[c.id] = [base, evoKind(c), henshin];
}

// 図鑑の絞り込み用グループ。コラボ名とイベントはカードの別名タグから判定する
const enabled = mon.filter((c) => c && c.id > 0 && c.enabled && c.name);
const EVENTS = [
  ['クリスマス', 'クリスマス'], ['お正月', 'お正月'], ['バレンタイン', 'バレンタイン'],
  ['ジューンブライド', 'ジューンブライド'], ['水着・夏休み', '水着'], ['ハロウィン', 'ハロウィン'], ['学園・新学期', '学園'],
];
const SERIES = [
  'フェス限定', 'フェス限ヒロイン', '龍契士＆龍喚士', '龍楽士', '四神', '西洋神', '北欧神', '和神', '東洋神', 'インド神',
  'エジプト神', '戦国神', '三国神', 'ケルト神', 'メソポタミア神', '英雄神', '明王神', '天使', '悪魔', '星機神',
];
// タグの先頭候補では分かりにくいコラボ名
const COLLAB_NAMES = {
  1: 'ガンホー', 5: 'ぐんまのやぼう', 9: 'パズドロイド', 41: 'ミニキャラ', 57: 'Pepper', 59: 'ひるね姫',
  79: "Fate/stay night [Heaven's Feel]", 81: 'うまい棒', 103: 'パズドラゴー', 105: 'ONE PIECE', 115: '週刊少年マガジン',
  89: '遊戯王デュエルモンスターズ', 90: 'ディズニー ピクセルRPG', 118: '名探偵コナン＆YAIBA', 123: 'アイドルマスター シンデレラガールズ',
};

const byTag = (tag) => enabled.filter((c) => c.altName?.includes(tag)).map((c) => c.id);
const collabs = new Map();
for (const c of enabled) {
  // 10000以上はガチャのシリーズ番号なので除く
  if (!c.collabId || c.collabId >= 10000) continue;
  if (!collabs.has(c.collabId)) collabs.set(c.collabId, []);
  collabs.get(c.collabId).push(c);
}
const collabName = (id, list) => {
  if (COLLAB_NAMES[id]) return COLLAB_NAMES[id];
  const count = new Map();
  for (const c of list) for (const t of c.altName ?? []) count.set(t, (count.get(t) ?? 0) + 1);
  const [top] = [...count].sort((a, b) => b[1] - a[1]);
  return top && top[1] > list.length / 3 ? top[0] : `コラボ(${list[0].name}など)`;
};

// 同じ名前のコラボ番号が複数あるものはまとめる
const byName = new Map();
for (const [id, list] of collabs) {
  const name = collabName(id, list);
  const entry = byName.get(name) ?? [`c:${id}`, 2, name, []];
  entry[3].push(...list.map((c) => c.id));
  byName.set(name, entry);
}

// [キー, 分類, 名前, カードID]
const groups = [
  ...EVENTS.map(([name, tag]) => [`e:${tag}`, 0, name, byTag(tag)]),
  ...SERIES.map((tag) => [`s:${tag}`, 1, tag, byTag(tag)]),
  ...[...byName.values()]
    .sort((a, b) => Math.max(...b[3]) - Math.max(...a[3])), // 新しいコラボから順に
].filter((g) => g[3].length);

if (cards.length < 10000) throw new Error(`カード数が少なすぎます: ${cards.length}`);
await writeFile(new URL('../data/cards.json', import.meta.url), JSON.stringify({ cards, skills, groups, caps, evo, sig, fx }));
console.log(`cards: ${cards.length}, skills: ${Object.keys(skills).length}, groups: ${groups.length}, caps: ${Object.keys(caps).length}, evo: ${Object.keys(evo).length}, sig: ${Object.keys(sig).length}, fx: ${Object.keys(fx).length}`);
