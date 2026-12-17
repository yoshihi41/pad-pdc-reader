// 代用探しの計算 (画面に依存しない部分)

// 覚醒の名前 (ツールチップ用)
const NAMES = `1 HP強化,2 攻撃強化,3 回復強化,4 火ダメージ軽減,5 水ダメージ軽減,6 木ダメージ軽減,7 光ダメージ軽減,8 闇ダメージ軽減,9 自動回復,10 バインド耐性,11 暗闇耐性,12 お邪魔耐性,13 毒耐性,14 火ドロップ強化,15 水ドロップ強化,16 木ドロップ強化,17 光ドロップ強化,18 闇ドロップ強化,19 操作時間延長,20 バインド回復,21 スキルブースト,22 火属性強化,23 水属性強化,24 木属性強化,25 光属性強化,26 闇属性強化,27 2体攻撃,28 封印耐性,29 回復ドロップ強化,30 マルチブースト,31 ドラゴンキラー,32 神キラー,33 悪魔キラー,34 マシンキラー,35 バランスキラー,36 攻撃キラー,37 体力キラー,38 回復キラー,39 進化用キラー,40 能力覚醒用キラー,41 強化合成用キラー,42 売却用キラー,43 7コンボ強化,44 ガードブレイク,45 追加攻撃,46 チームHP強化,47 チーム回復強化,48 ダメージ無効貫通,49 覚醒アシスト,50 超追加攻撃,51 スキルチャージ,52 バインド耐性+,53 操作時間延長+,54 雲耐性,55 操作不可耐性,56 スキルブースト+,57 HP80%以上強化,58 HP50%以下強化,59 L字消し回復,60 L字消し攻撃,61 10コンボ強化,62 コンボドロップ,63 スキルボイス,68 暗闇耐性+,69 お邪魔耐性+,70 毒耐性+,73 火コンボ強化,74 水コンボ強化,75 木コンボ強化,76 光コンボ強化,77 闇コンボ強化,78 十字消し攻撃,79 3色以上強化,80 4色以上強化,81 5色強化,96 2体攻撃+,97 スキルチャージ+,98 自動回復+,99 火ドロップ強化+,100 水ドロップ強化+,101 木ドロップ強化+,102 光ドロップ強化+,103 闇ドロップ強化+,104 回復ドロップ強化+,106 浮遊,107 7コンボ強化+,108 L字消し攻撃+,109 ダメージ無効貫通+,110 十字消し攻撃+,111 10コンボ強化+,112 3色以上強化+,113 4色以上強化+,114 5色強化+,115 バインド回復+,116 火属性強化(3列),117 水属性強化(3列),118 木属性強化(3列),119 光属性強化(3列),120 闇属性強化(3列),121 火コンボ強化+,122 水コンボ強化+,123 木コンボ強化+,124 光コンボ強化+,125 闇コンボ強化+,126 T字消し攻撃,127 能力強化,142 能力強化+,144 15コンボ強化,133 火水同時攻撃,134 水木同時攻撃,135 木火同時攻撃,136 スキル遅延耐性,140 操作時間変化耐性,143 加速,148 アシスト解除耐性,145 希望のソウル,146 勇気のソウル,147 幸運のソウル,149 火縦一列消し攻撃,150 水縦一列消し攻撃,151 木縦一列消し攻撃,152 光縦一列消し攻撃,153 闇縦一列消し攻撃`;
const nameMap = new Map(NAMES.split(',').map((s) => { const [id, ...n] = s.split(' '); return [Number(id), n.join(' ')]; }));
export const awakeningName = (id) => nameMap.get(id) ?? `覚醒${id}`;

// 同じ系統の覚醒。後ろほど上位で、上位は下位の代わりになる。w は下位を1としたときの個数換算
// (スキブ+は2個ぶん。コンボ強化などは1個ずつ数える)
const family = (ids, w = ids.map(() => 1)) => ({ ids, w });
const FAMILIES = [
  // 各種ソウルは上位: 希望=スキブ+ / 勇気=封印耐性 / 幸運=操作時間延長+ と同じ個数ぶん
  family([21, 56, 145], [1, 2, 2]), family([19, 53, 147], [1, 2, 2]), family([28, 146]), family([20, 115], [1, 2]), family([9, 98], [1, 2]),
  family([51, 97], [1, 2]), family([29, 104], [1, 2]),
  family([10, 52]), family([11, 68]), family([12, 69]), family([13, 70]),
  family([27, 96], [1, 2]), family([45, 50]), family([60, 108], [1, 2]), family([78, 110], [1, 2]),
  family([79, 112], [1, 2]), family([80, 113], [1, 2]), family([81, 114], [1, 2]), family([48, 109], [1, 2]), family([127, 142], [1, 2]),
  // 7コンボ強化 / 10コンボ強化 / 15コンボ強化。+は通常の2つぶん
  family([43, 107, 61, 111, 144], [1, 2, 1, 2, 1]),
  ...[0, 1, 2, 3, 4].flatMap((i) => [family([14 + i, 99 + i], [1, 2]), family([22 + i, 116 + i]), family([73 + i, 121 + i], [1, 2])]),
];
const familyOf = new Map(FAMILIES.flatMap((f) => f.ids.map((id) => [id, f])));

// 覚醒の並び。同じ系統(下位→上位)を続け、種類ごとにまとめる
const attrPairs = (a, b) => [0, 1, 2, 3, 4].flatMap((i) => [a + i, b + i]);
export const AWAKENING_SECTIONS = [
  ['ステータス', [1, 2, 3, 127, 142, 46, 47, 57, 58, 65, 66, 67]],
  ['火力', [27, 96, 45, 50, 43, 107, 61, 111, 144, 60, 108, 126, 78, 110, 149, 150, 151, 152, 153, 79, 112, 80, 113, 81, 114, 82, 133, 134, 135, 143, 106, 48, 109, ...attrPairs(22, 116), ...attrPairs(73, 121)]],
  ['ドロップ強化', [...attrPairs(14, 99), 29, 104]],
  ['軽減・耐性', [4, 5, 6, 7, 8, 10, 52, 11, 68, 12, 69, 13, 70, 28, 146, 54, 55]],
  ['回復・時間・スキル', [9, 98, 59, 20, 115, 19, 53, 147, 21, 56, 145, 51, 97, 30, 44, 62, 71, 72, 49]],
  ['アシスト・装備', [49, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95]],
  ['キラー', [31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42]],
];
// 使われている覚醒だけを、上の並びで返す。どこにも入らないものは「その他」に番号順で
export function awakeningLayout(available) {
  const have = new Set(available);
  const used = new Set();
  const sections = AWAKENING_SECTIONS.map(([title, ids]) => {
    const list = ids.filter((id) => have.has(id));
    list.forEach((id) => used.add(id));
    return { title, ids: list };
  }).filter((s) => s.ids.length);
  const rest = [...have].filter((id) => !used.has(id)).sort((a, b) => a - b);
  if (rest.length) sections.push({ title: 'その他', ids: rest });
  return sections;
}

export const countAwakenings = (ids) => {
  const m = new Map();
  for (const a of ids) m.set(a, (m.get(a) ?? 0) + 1);
  return m;
};

// 選んだ覚醒(個数)を、手持ちの覚醒が満たすか。下位を選んだときは上位も数える
// 返り値は余り(0以上なら満たす)。1つでも足りなければ負
export function awakeningSurplus(have, selected) {
  let total = 0;
  for (const [awk, n] of selected) {
    if (n <= 0) continue;
    const f = familyOf.get(awk);
    if (!f) {
      const owned = have.get(awk) ?? 0;
      if (owned < n) return -1;
      total += owned - n;
      continue;
    }
    // その覚醒以上の覚醒で数える。上位も選ばれていれば、その分も必要個数に足す
    const at = f.ids.indexOf(awk);
    let owned = 0;
    let need = 0;
    f.ids.forEach((id, i) => {
      if (i < at) return;
      owned += (have.get(id) ?? 0) * f.w[i];
      need += (selected.get(id) ?? 0) * f.w[i];
    });
    if (owned < need) return -1;
    total += owned - need;
  }
  return total;
}

// 元キャラの覚醒を、検索の初期値にする。同じ系統は、一番下位のものにまとめる
// (スキブ×1 + スキブ+×1 → スキブ×3。下位を選ぶと上位も対象になるので、「3つ以上」で探せる)
export function initialAwakenings(ids) {
  const counts = countAwakenings(ids);
  const out = new Map();
  const done = new Set();
  for (const [awk, n] of counts) {
    const f = familyOf.get(awk);
    if (!f) { out.set(awk, n); continue; }
    if (done.has(f)) continue;
    done.add(f);
    const present = f.ids.map((id, i) => [id, i]).filter(([id]) => counts.has(id));
    const [lowest, at] = present[0];
    const units = present.reduce((sum, [id, i]) => sum + counts.get(id) * f.w[i], 0);
    out.set(lowest, Math.round(units / f.w[at]));
  }
  return out;
}

// ソウルの下位にあたる覚醒。ソウルを選んだとき、これらも対象にする(任意)
const SOUL_LOWER = new Map([[145, 56], [146, 28], [147, 53]]);
export const SOULS = [...SOUL_LOWER.keys()];
export function relaxSouls(selected) {
  const out = new Map(selected);
  for (const [soul, lower] of SOUL_LOWER) {
    const n = out.get(soul) ?? 0;
    if (n <= 0) continue;
    out.delete(soul);
    out.set(lower, (out.get(lower) ?? 0) + n);
  }
  return out;
}

// 候補のキャラが条件を満たすか。monster=true なら、モンスターとして使う想定で
// 超覚醒(1つだけ選べる)も数える。アシストでは超覚醒は数えない。シンクロ覚醒はどちらでも数える
export function awakeningMatch(card, selected, { monster = false } = {}) {
  if (![...selected.values()].some((n) => n > 0)) return 0;
  const have = countAwakenings(card.awakenings);
  // シンクロ覚醒は、アシスト用でも検索に含める
  if (card.sync) have.set(card.sync, (have.get(card.sync) ?? 0) + 1);
  // 消滅アシストは、消滅後に付与される覚醒でも一致とみなす
  const granted = card.granted?.length ? awakeningSurplus(countAwakenings(card.granted), selected) : -Infinity;
  if (!monster) return Math.max(awakeningSurplus(have, selected), granted);
  let best = awakeningSurplus(have, selected);
  for (const s of new Set(card.superAwakenings)) {
    have.set(s, (have.get(s) ?? 0) + 1);
    best = Math.max(best, awakeningSurplus(have, selected));
    have.set(s, have.get(s) - 1);
  }
  return best;
}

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

// 進化用・売却用などは除く。Lv1の武器(アシスト専用)は残す
export const isCandidate = (c) => !c.types.some((t) => NOT_FOR_TEAM.has(t)) && (c.maxLevel > 1 || Boolean(c.canAssist));
