// 代用探しの計算 (画面に依存しない部分)

// 覚醒の名前 (ツールチップ用)
const NAMES = `1 HP強化,2 攻撃強化,3 回復強化,4 火ダメージ軽減,5 水ダメージ軽減,6 木ダメージ軽減,7 光ダメージ軽減,8 闇ダメージ軽減,9 自動回復,10 バインド耐性,11 暗闇耐性,12 お邪魔耐性,13 毒耐性,14 火ドロップ強化,15 水ドロップ強化,16 木ドロップ強化,17 光ドロップ強化,18 闇ドロップ強化,19 操作時間延長,20 バインド回復,21 スキルブースト,22 火属性強化,23 水属性強化,24 木属性強化,25 光属性強化,26 闇属性強化,27 2体攻撃,28 封印耐性,29 回復ドロップ強化,30 マルチブースト,31 ドラゴンキラー,32 神キラー,33 悪魔キラー,34 マシンキラー,35 バランスキラー,36 攻撃キラー,37 体力キラー,38 回復キラー,39 進化用キラー,40 能力覚醒用キラー,41 強化合成用キラー,42 売却用キラー,43 コンボ強化,44 ガードブレイク,45 追加攻撃,46 チームHP強化,47 チーム回復強化,48 ダメージ無効貫通,49 覚醒アシスト,50 超追加攻撃,51 スキルチャージ,52 バインド耐性+,53 操作時間延長+,54 雲耐性,55 操作不可耐性,56 スキルブースト+,57 HP80%以上強化,58 HP50%以下強化,59 L字消し回復,60 L字消し攻撃,61 超コンボ強化,62 コンボドロップ,63 スキルボイス,68 暗闇耐性+,69 お邪魔耐性+,70 毒耐性+,73 火コンボ強化,74 水コンボ強化,75 木コンボ強化,76 光コンボ強化,77 闇コンボ強化,78 十字消し攻撃,79 3色以上強化,80 4色以上強化,81 5色強化,96 2体攻撃+,97 スキルチャージ+,98 自動回復+,99 火ドロップ強化+,100 水ドロップ強化+,101 木ドロップ強化+,102 光ドロップ強化+,103 闇ドロップ強化+,104 回復ドロップ強化+,106 浮遊,107 コンボ強化+,108 L字消し攻撃+,109 ダメージ無効貫通+,110 十字消し攻撃+,111 超コンボ強化+,112 3色以上強化+,113 4色以上強化+,114 5色強化+,115 バインド回復+,116 火属性強化(3列),117 水属性強化(3列),118 木属性強化(3列),119 光属性強化(3列),120 闇属性強化(3列),121 火コンボ強化+,122 水コンボ強化+,123 木コンボ強化+,124 光コンボ強化+,125 闇コンボ強化+,126 T字消し攻撃,127 能力強化,142 能力強化+,144 極コンボ強化,145 希望のソウル,146 勇気のソウル,147 幸運のソウル`;
const nameMap = new Map(NAMES.split(',').map((s) => { const [id, ...n] = s.split(' '); return [Number(id), n.join(' ')]; }));
export const awakeningName = (id) => nameMap.get(id) ?? `覚醒${id}`;

// 代わりになりうる覚醒 (+付きの上位互換、同じ系統)
const FAMILIES = [
  [21, 56], [19, 53], [20, 115], [9, 98], [51, 97], [29, 104], [10, 52], [11, 68], [12, 69], [13, 70],
  [27, 96], [45, 50], [43, 107, 61, 111, 144], [60, 108], [78, 110], [79, 112], [80, 113], [81, 114], [48, 109], [127, 142],
  ...[0, 1, 2, 3, 4].flatMap((i) => [[14 + i, 99 + i], [22 + i, 116 + i], [73 + i, 121 + i]]),
];
// ソウルは、スキブや操作時間延長でも代わりになる
const SOULS = [145, 146, 147];
const SOUL_ALTERNATIVES = [21, 56, 19, 53];

export const countAwakenings = (ids) => {
  const m = new Map();
  for (const a of ids) m.set(a, (m.get(a) ?? 0) + 1);
  return m;
};

// 絞り込みに使う覚醒の一覧。min が指定する個数(初めは全部0=条件なし)、count は元キャラの個数
export function awakeningOptions(ids) {
  const counts = countAwakenings(ids);
  const options = [...counts].map(([awk, count]) => ({ awk, count, min: 0, original: true }));
  const seen = new Set(counts.keys());
  const add = (list) => list.forEach((awk) => { if (!seen.has(awk)) { seen.add(awk); options.push({ awk, count: 0, min: 0, original: false }); } });
  for (const awk of counts.keys()) {
    add(FAMILIES.find((f) => f.includes(awk)) ?? []);
    if (SOULS.includes(awk)) { add(SOULS); add(SOUL_ALTERNATIVES); }
  }
  return options;
}

// すべての覚醒が、指定した個数以上あるか。アシストにできないので超覚醒は数えない
export function awakeningsMatch(awakenings, options) {
  const have = countAwakenings(awakenings);
  return options.every((o) => o.min <= 0 || (have.get(o.awk) ?? 0) >= o.min);
}
// 並べ替え用。指定した覚醒をどれだけ持つか
export const awakeningScore = (awakenings, options) => {
  const have = countAwakenings(awakenings);
  return options.reduce((sum, o) => sum + (o.min > 0 ? Math.min(have.get(o.awk) ?? 0, 9) : 0), 0);
};

/* ---------- スキル ---------- */
const bigramCache = new Map();
function bigrams(skillId, text) {
  let set = bigramCache.get(skillId);
  if (!set) {
    const t = text.normalize('NFKC').replace(/\s+/g, '').replace(/[0-9.]+/g, '#');
    set = new Set();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    bigramCache.set(skillId, set);
  }
  return set;
}
const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
};
const arrayJaccard = (a = [], b = []) => jaccard(new Set(a), new Set(b));

// 0〜1。同じスキルは1
export function skillSimilarity(from, to, sig) {
  if (!from.skill || !to.skill) return 0;
  if (from.skillId === to.skillId) return 1;
  const types = arrayJaccard(sig[from.skillId], sig[to.skillId]);
  const text = jaccard(bigrams(from.skillId, from.skill[1]), bigrams(to.skillId, to.skill[1]));
  return types * 0.4 + text * 0.6;
}
export const minTurn = (card) => (card.skill ? card.skill[2] - Math.max(0, card.skill[3] - 1) : Infinity);

/* ---------- 候補 ---------- */
const NOT_FOR_TEAM = new Set([0, 12, 14, 15]);

// 進化先がないキャラ (武器は進化の末端なので含む)
export function finalForms(zukan) {
  zukan.finals ??= (() => {
    const bases = new Set(Object.values(zukan.evo).map((e) => e[0]).filter(Boolean));
    return new Set(zukan.list.filter((c) => !bases.has(c.id)).map((c) => c.id));
  })();
  return zukan.finals;
}

export const isCandidate = (c) => !c.types.some((t) => NOT_FOR_TEAM.has(t)) && c.maxLevel > 1;
