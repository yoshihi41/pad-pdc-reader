// スキルを「効果」の一覧にする。効果 = [分類, a, b, n, m, ランダム内か]
// 分類・a/b/n/m の意味は js/skill-search.js の CATEGORIES と対応している
const mask = (list) => (list ?? []).reduce((m, v) => (Number.isInteger(v) && v >= 0 && v < 30 ? m | (1 << v) : m), 0);
const bits = (list, map) => (list ?? []).reduce((m, v) => m | (map[v] ?? 0), 0);
const popcount = (x) => x.toString(2).replace(/0/g, '').length;
const TARGETS = { self: 1, 'leader-self': 2, 'leader-helper': 4, 'sub-members': 8, 'right-neighbor': 16, 'left-neighbor': 32 };
const ORB_STATE = { unlocked: 7, locked: 8, bound: 9, nail: 10, 'combo-drop': 11, enhanced: 3 };
const percent = (v) => Math.round(v * 100);

function mulOf(value) {
  return value?.kind === 'mul' ? [percent(value.atk ?? 1) === 100 ? 0 : percent(value.atk ?? 1), percent(value.rcv ?? 1) === 100 ? 0 : percent(value.rcv ?? 1)] : [0, 0];
}

// 解析済みスキルの1ノード → 効果の配列
function effectsOf(n, turns) {
  switch (n.kind) {
    case 'change-orbs': { const b = n.changes.reduce((m, c) => m | mask(c.to), 0); return [[1, 1, b, popcount(b)]]; }
    case 'board-change': { const b = mask(n.attrs); return [[1, 1, b, popcount(b)]]; }
    case 'generate-orbs': { const b = mask(n.orbs); return [[1, 4, b, popcount(b)]]; }
    case 'fixed-orbs': { const b = n.generates.reduce((m, g) => m | mask(g.orbs), 0); return [[1, 8, b, popcount(b)]]; }
    case 'drop-refresh': return [[1, 2, 0, 0]];
    case 'destroy-orb': return [[2, 0, mask(n.attrs), 0]];
    case 'set-orb-state': return ORB_STATE[n.state] ? [[ORB_STATE[n.state], 0, mask(n.orbs), 0]] : [];
    case 'orb-drop-incr': return [[4, { enhanced: 1, locked: 2, nail: 4, thorn: 8 }[n.flag] ?? 16, mask(n.attrs), 0]];
    case 'board-jamming-states':
      if (n.state === 'roulette') return [[5, { random: 1, shape: 2, fixed: 4 }[n.posType] ?? 1, 0, n.count ?? 0]];
      return [[6, { clouds: 1, immobility: 2, 'deep-dark': 4 }[n.state] ?? 0, 0, 0]];
    case 'power-up': { const [a, r] = mulOf(n.value); return [[12, mask(n.attrs), mask(n.types), a, r]]; }
    case 'slot-power-up': { const [a, r] = mulOf(n.value); return [[13, bits(n.targets, TARGETS), 0, a, r]]; }
    case 'increase-damage-cap': return [[14, bits(n.targets, TARGETS), 0, Math.round(n.cap / 1e8)]];
    case 'def-break': return [[15, 0, 0, n.value?.kind === 'mul' ? percent(1 - n.value.value) : 0]];
    case 'change-attr':
      return n.targets?.includes('enemy_all')
        ? [[17, 0, mask([n.attr]), 0]]
        : [[16, bits(n.targets, TARGETS), mask([n.attr]), 0]];
    case 'mass-attack': return [[18, 0, 0, 0]];
    case 'void-enemy-buff':
      return [[19, bits(n.buffs, { 'damage-absorb': 1, 'attr-absorb': 2, 'combo-absorb': 4, 'damage-void': 8 }), 0, 0]];
    case 'void-field-buff': return [[19, bits(n.buffs, { 'super-gravity': 16 }), 0, 0]];
    case 'damage-enemy': {
      const a = (n.target === 'single' ? 1 : 2) | (n.attr === 'fixed' ? 4 : 0) | (n.attr === 'self' ? 8 : 0);
      const d = n.damage;
      const times = d?.kind === 'mul-atk' || d?.kind === 'random-atk' ? Math.round(d.value ?? d.min ?? 0) : 0;
      return [[20, a, Number.isInteger(n.attr) ? mask([n.attr]) : 0, times]];
    }
    case 'gravity': case 'part-gravity':
      return [[21, n.target === 'single' ? 1 : 2, 0, ['mul-chp', 'mul-maxhp'].includes(n.value?.kind) ? percent(n.value.value) : 0]];
    case 'poison': return [[22, 0, 0, 0]];
    case 'heal': return [[23, { const: 1, 'mul-maxhp': 2, 'mul-rcv': 4 }[n.value?.kind] ?? 1, 0, 0]];
    case 'auto-heal-buff': return [[24, 0, 0, n.value?.kind === 'mul-maxhp' ? percent(n.value.value) : 0]];
    case 'reduce-damage': {
      const all = n.attrs === 'all';
      return [[25, all ? 1 : 2, all ? 0 : mask(n.attrs), n.percent?.kind === 'mul' ? percent(1 - n.percent.value) : 0]];
    }
    case 'skill-boost': return [[30, 0, 0, n.min?.kind === 'const' ? n.min.value : 0]];
    case 'time-extend': return [[31, n.value?.kind === 'const' ? 1 : 2, 0, Math.round((n.value?.value ?? 0) * 10)]];
    case 'ctw': return [[31, 4, 0, Math.round((n.time?.value ?? 0) * 10)]];
    case 'delay': return [[32, 0, 0, turns ?? 0]];
    case 'delay-active-turns': return [[32, 0, 0, n.turns ?? 0]];
    case 'unbind': return [[33, (n.normal > 0 ? 1 : 0) | (n.awakenings > 0 ? 2 : 0) | (n.matches > 0 ? 4 : 0), 0, 0]];
    case 'add-combo': return [[34, 0, 0, typeof n.value === 'number' ? n.value : (n.value?.value ?? 0)]];
    case 'board-size-change': return [[35, { '7x6': 1, '6x5': 2, '5x4': 4 }[`${n.width}x${n.height}`] ?? 0, 0, 0]];
    case 'no-skyfall': return [[36, 0, 0, 0]];
    case 'henshin': return [[37, n.random ? 2 : 1, 0, 0]];
    case 'leader-change': return [[38, 0, 0, 0]];
    case 'impart-awakenings': return [[39, 0, 0, 0]];
    default: return [];
  }
}

export function skillEffects(nodes, turns, random = 0, out = []) {
  for (const n of nodes) {
    if (Array.isArray(n)) { skillEffects(n, turns, random, out); continue; }
    if (!n || typeof n !== 'object') continue;
    if (n.kind === 'active-turns') { skillEffects(n.skills ?? [], n.turns, random, out); continue; }
    if (n.kind === 'evolved-skills') {
      // 2段階目以降は、ランダムと同じく既定では探す対象にしない (印は2)
      (n.skills ?? []).forEach((stage, i) => skillEffects([stage], turns, random || (i ? 2 : 0), out));
      continue;
    }
    if (n.kind === 'random-skills') { skillEffects(n.skills ?? [], turns, random || 1, out); continue; }
    for (const e of effectsOf(n, turns)) out.push([...e, 0, 0, 0].slice(0, 5).concat(random));
  }
  return out;
}

export function featuresFor(parse, id) {
  const seen = new Set();
  return skillEffects(parse(id), 0).filter((e) => { const k = e.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
}
