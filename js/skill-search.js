// スキル検索の条件。分類ごとに指定できる項目を持ち、tools/skill-features.mjs が作る効果と突き合わせる
// 効果 = [分類, a, b, n, m, ランダム内か]

const bit = (list) => list.map((label, i) => [1 << i, label]);
export const ORB_NAMES = ['火', '水', '木', '光', '闇', '回復', 'お邪魔', '毒', '猛毒', '爆弾'];
const ALL_ORBS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const COLORS = [0, 1, 2, 3, 4];
const TARGETS = bit(['自分', 'リーダー(自分)', 'ヘルパー', 'サブ', '右隣', '左隣']);
const TYPES = [[2, 'バランス'], [4, '体力'], [8, '回復'], [16, 'ドラゴン'], [32, '神'], [64, '攻撃'], [128, '悪魔'], [256, 'マシン']];

const flags = (key, label, field, options) => ({ kind: 'flags', key, label, field, options });
const orbs = (key, label, field, list = ALL_ORBS) => ({ kind: 'orbs', key, label, field, orbs: list });
const num = (key, label, field, { unit = '', scale = 1 } = {}) => ({ kind: 'num', key, label, field, unit, scale });

export const GROUPS = ['ドロップ関連', '火力補助', '攻撃・回復・軽減', '時間・盤面・その他'];

export const CATEGORIES = [
  { id: 1, group: 0, label: '変換・ドロリフ', params: [
    flags('types', 'タイプ', 'a', bit(['通常変換', 'ドロリフ', '生成', '指定形変換'])),
    orbs('orbs', '変換・生成で作るドロップ', 'b'),
    num('count', '作る色の合計数', 'n', { unit: '色' }),
  ] },
  { id: 2, group: 0, label: 'ドロップ破壊', params: [orbs('orbs', '壊すドロップ', 'b')] },
  { id: 3, group: 0, label: 'ドロップ強化', params: [orbs('orbs', '強化するドロップ', 'b')] },
  { id: 4, group: 0, label: 'ドロップが落ちやすい', params: [
    flags('kind', '種類', 'a', bit(['強化', 'ロック', '釘', 'とげ', '色ドロップ'])), orbs('orbs', '対象', 'b'),
  ] },
  { id: 5, group: 0, label: 'ルーレット生成', params: [
    flags('pos', '位置', 'a', bit(['ランダム', '形指定', '位置固定'])), num('count', '個数', 'n', { unit: '個' }),
  ] },
  { id: 6, group: 0, label: '雲・操作不可・超暗闇', params: [flags('kind', '種類', 'a', bit(['雲', '操作不可', '超暗闇']))] },
  { id: 7, group: 0, label: 'ロック解除', params: [orbs('orbs', '対象', 'b')] },
  { id: 8, group: 0, label: 'ロック', params: [orbs('orbs', '対象', 'b')] },
  { id: 9, group: 0, label: '消せないドロップ化', params: [orbs('orbs', '対象', 'b')] },
  { id: 10, group: 0, label: '釘ドロップ化', params: [orbs('orbs', '対象', 'b')] },
  { id: 11, group: 0, label: 'コンボドロップ化', params: [orbs('orbs', '対象', 'b')] },

  { id: 12, group: 1, label: 'エンハンス', params: [
    flags('attrs', '属性', 'a', bit(['火', '水', '木', '光', '闇'])), flags('types', 'タイプ', 'b', TYPES),
    num('atk', '攻撃力', 'n', { unit: '倍', scale: 100 }), num('rcv', '回復力', 'm', { unit: '倍', scale: 100 }),
  ] },
  { id: 13, group: 1, label: '個別エンハンス', params: [
    flags('targets', '対象', 'a', TARGETS),
    num('atk', '攻撃力', 'n', { unit: '倍', scale: 100 }), num('rcv', '回復力', 'm', { unit: '倍', scale: 100 }),
  ] },
  { id: 14, group: 1, label: 'ダメージ上限変更', params: [flags('targets', '対象', 'a', TARGETS), num('cap', '上限', 'n', { unit: '億' })] },
  { id: 15, group: 1, label: '防御減少', params: [num('rate', '減少率', 'n', { unit: '%' })] },
  { id: 16, group: 1, label: '味方の属性変更', params: [flags('targets', '対象', 'a', TARGETS), orbs('attrs', '変更後の属性', 'b', COLORS)] },
  { id: 17, group: 1, label: '敵の属性変更', params: [orbs('attrs', '変更後の属性', 'b', COLORS)] },
  { id: 18, group: 1, label: '全体攻撃化', params: [] },
  { id: 19, group: 1, label: '吸収・無効の解除', params: [flags('kind', '種類', 'a', bit(['ダメージ吸収', '属性吸収', 'コンボ吸収', 'ダメージ無効', '超重力']))] },

  { id: 20, group: 2, label: 'ダメージ', params: [
    flags('target', '対象', 'a', bit(['単体', '全体', '固定ダメージ', '自分の属性'])), orbs('attrs', '属性', 'b', COLORS),
    num('times', '攻撃力の倍率', 'n', { unit: '倍' }),
  ] },
  { id: 21, group: 2, label: '割合ダメージ(重力)', params: [flags('target', '対象', 'a', bit(['単体', '全体'])), num('rate', '割合', 'n', { unit: '%' })] },
  { id: 22, group: 2, label: '毒', params: [] },
  { id: 23, group: 2, label: '回復', params: [flags('kind', '種類', 'a', bit(['固定値', '最大HPの割合', '回復力の倍率']))] },
  { id: 24, group: 2, label: '自動回復', params: [num('rate', '割合', 'n', { unit: '%' })] },
  { id: 25, group: 2, label: 'ダメージ軽減', params: [
    flags('kind', '範囲', 'a', bit(['全属性', '属性限定'])), orbs('attrs', '軽減する属性', 'b', COLORS), num('rate', '軽減率', 'n', { unit: '%' }),
  ] },

  { id: 30, group: 3, label: 'スキルブースト', params: [num('turn', 'ターン', 'n', { unit: 'T' })] },
  { id: 31, group: 3, label: '操作時間延長', params: [
    flags('kind', '種類', 'a', bit(['秒数を延長', '倍率で延長', '時を止める'])), num('amount', '量(秒または倍)', 'n', { scale: 10 }),
  ] },
  { id: 32, group: 3, label: '敵の行動遅延', params: [num('turn', 'ターン', 'n', { unit: 'T' })] },
  { id: 33, group: 3, label: 'バインド・状態回復', params: [flags('kind', '種類', 'a', bit(['バインド', '覚醒無効', '消せないドロップ']))] },
  { id: 34, group: 3, label: 'コンボ加算', params: [num('combo', 'コンボ数', 'n', { unit: '' })] },
  { id: 35, group: 3, label: '盤面サイズ変更', params: [flags('size', 'サイズ', 'a', bit(['7×6', '6×5', '5×4']))] },
  { id: 36, group: 3, label: '落ちコンなし', params: [] },
  { id: 37, group: 3, label: '変身', params: [flags('kind', '種類', 'a', bit(['変身', 'ランダム変身']))] },
  { id: 38, group: 3, label: 'リーダー入れ替え', params: [] },
  { id: 39, group: 3, label: '覚醒付与', params: [] },
];
export const CATEGORY = new Map(CATEGORIES.map((c) => [c.id, c]));

export const OPS = [['gte', '以上'], ['lte', '以下'], ['eq', 'のみ']];
const INDEX = { a: 1, b: 2, n: 3, m: 4 };
const compare = (op, x, y) => (op === 'lte' ? x <= y : op === 'eq' ? x === y : x >= y);

// 条件 { cat, values } を作る。values は項目名 → { sel, all } または { op, value }
export function newCondition(catId) {
  const cat = CATEGORY.get(catId);
  const values = {};
  for (const p of cat.params) values[p.key] = p.kind === 'num' ? { op: 'gte', value: null } : { sel: 0, all: false };
  return { cat: catId, values };
}

// 1つの効果が条件に合うか
export function effectMatches(effect, cond) {
  const cat = CATEGORY.get(cond.cat);
  return cat.params.every((p) => {
    const v = cond.values[p.key];
    const x = effect[INDEX[p.field]] ?? 0;
    if (p.kind === 'num') return v.value == null || v.value === '' || compare(v.op, x, Number(v.value) * p.scale);
    if (!v.sel) return true;
    return v.all ? (x & v.sel) === v.sel : (x & v.sel) !== 0;
  });
}

// 条件がすべて満たされるか (条件ごとに、どれか1つの効果が合えばよい)
export function setMatches(effects, conditions) {
  return conditions.every((cond) => effects.some((e) => e[0] === cond.cat && effectMatches(e, cond)));
}

// 条件1 または 条件2。空の条件は無視する
export function skillMatches(effects = [], sets, { random = false } = {}) {
  const list = random ? effects : effects.filter((e) => !e[5]);
  const used = sets.filter((s) => s.length);
  return !used.length || used.some((s) => setMatches(list, s));
}

// ターン条件。which: 'first' 初期Lv / 'max' 最大Lv
export function turnMatches(skill, { which, op, value }) {
  if (value == null || value === '') return true;
  if (!skill) return false;
  const t = which === 'first' ? skill[2] : skill[2] - Math.max(0, skill[3] - 1);
  return compare(op, t, Number(value));
}

// 元スキルの効果から、探し始めの条件を作る
const NO_PREFILL = new Set(['count']);
export function conditionsFromEffects(effects = []) {
  const byCat = new Map();
  for (const e of effects) {
    if (e[5] || !CATEGORY.has(e[0])) continue; // ランダム・2段階目以降は除く
    byCat.set(e[0], [...(byCat.get(e[0]) ?? []), e]);
  }
  return [...byCat].map(([id, list]) => {
    const cond = newCondition(id);
    for (const p of CATEGORY.get(id).params) {
      const v = cond.values[p.key];
      if (p.kind === 'num') {
        const x = Math.max(...list.map((e) => e[INDEX[p.field]] ?? 0));
        if (x > 0 && !NO_PREFILL.has(p.key)) v.value = x / p.scale;
      } else {
        v.sel = list.reduce((m, e) => m | (e[INDEX[p.field]] ?? 0), 0);
      }
    }
    return cond;
  });
}
