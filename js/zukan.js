// 図鑑データと表示部品
import { buildTree } from './evolution.js';
const IMG = 'https://mapaler.github.io/PADDashFormation/images/';
export const ATTRS = ['火', '水', '木', '光', '闇'];
const ATTR_LABELS = ['メイン', 'サブ', '第三'];
const TYPES = { 0: '進化用', 1: 'バランス', 2: '体力', 3: '回復', 4: 'ドラゴン', 5: '神', 6: '攻撃', 7: '悪魔', 8: 'マシン', 12: '能力覚醒用', 14: '強化合成用', 15: '売却用' };

let promise;
export function loadZukan() {
  promise ??= fetch('./data/cards.json')
    .then((r) => { if (!r.ok) throw new Error('図鑑データを読み込めませんでした'); return r.json(); })
    .then(({ cards, skills, groups = [], caps = {}, evo = {}, sig = {}, fx = {} }) => {
      const list = cards.map((c) => ({
        id: c[0], name: c[1], attrs: c[2], types: c[3], rarity: c[4], cost: c[5], maxLevel: c[6],
        hp: c[7], atk: c[8], rcv: c[9], awakenings: c[10], superAwakenings: c[11],
        skill: skills[c[12]], leader: skills[c[13]], canAssist: !!c[14], root: c[15], alt: c[16], skillId: c[17], sync: c[18], granted: c[19] ?? [], stages: c[20] ?? null,
      }));
      return {
        list,
        byId: new Map(list.map((c) => [c.id, c])),
        skills,
        caps,
        evo,
        sig,
        fx,
        groups: groups.map(([key, category, name, ids]) => ({ key, category, name, ids: new Set(ids) })),
      };
    })
    .catch((e) => { promise = undefined; throw e; });
  return promise;
}

export function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

// アイコン画像は100体ごとのシート (10列, 102px間隔, 1024px四方)
export function icon(card, id) {
  const i = (id - 1) % 100;
  const el = h('span', { className: `icon a${card?.attrs[0] ?? 'x'}` });
  const img = h('span', { className: 'sheet' });
  img.style.backgroundImage = `url(${IMG}cards_ja/CARDS_${String(Math.ceil(id / 100)).padStart(3, '0')}.PNG)`;
  img.style.setProperty('--x', i % 10);
  img.style.setProperty('--y', Math.floor(i / 10));
  el.append(img);
  return el;
}

const awakenings = (ids) =>
  h('div', { className: 'awk' }, ids.map((n) => {
    const el = h('i');
    el.style.setProperty('--n', n);
    return el;
  }));

const block = (label, ...body) => h('section', {}, h('h3', { textContent: label }), ...body);

function skillBlock(label, s, showTurn) {
  if (!s) return null;
  const [name, desc, cd, lv] = s;
  const turn = showTurn && cd ? `（${cd}→${cd - Math.max(0, lv - 1)}ターン）` : '';
  return block(label, h('strong', { textContent: name + turn }), h('p', { textContent: desc }));
}

// スキル進化(使うと次の段階に変わる)。stages = [ループするか, 2段階目のID, 3段階目のID...]
function stageBlocks([loop, ...ids], skills) {
  return block(loop ? 'スキル進化（使うたびに変化し、最後は最初に戻る）' : 'スキル進化後（使うと変化）',
    ids.map((id, i) => {
      const [name, desc, cd, lv] = skills[id] ?? [];
      if (!name) return null;
      const turn = cd ? `（${cd}→${cd - Math.max(0, lv - 1)}ターン）` : '';
      return h('div', { className: 'stage' },
        h('small', { textContent: `${i + 2}段階目` }), h('strong', { textContent: name + turn }), h('p', { textContent: desc }));
    }));
}

function evolutionTree(card, zukan, onSelect) {
  const trees = buildTree(card.id, zukan);
  if (trees.length === 1 && !trees[0].children.length) return null;
  const item = ({ id, kind, children }) => {
    const c = zukan.byId.get(id);
    const weapon = c.awakenings.includes(49);
    const current = id === card.id;
    return h('li', {},
      h('button', {
        type: 'button', className: `node${weapon ? ' weapon' : ''}${current ? ' current' : ''}`,
        ariaCurrent: current ? 'true' : 'false', onclick: () => onSelect(id),
      },
      icon(c, id),
      h('span', {},
        h('span', { className: 'badges' },
          h('em', { textContent: kind }),
          weapon && h('em', { className: 'is-weapon', textContent: '武器' }),
          !weapon && !children.length && h('em', { className: 'is-last', textContent: '最終形態' }),
          current && h('em', { className: 'is-current', textContent: '表示中' })),
        h('span', { textContent: c.name }),
        h('small', { textContent: `No.${id}` }))),
      children.length ? h('ul', {}, children.map(item)) : null);
  };
  return block('進化ツリー', h('ul', { className: 'tree' }, trees.map(item)));
}

export function detail(card, zukan, onSelect) {
  const q = encodeURIComponent(`パズドラ ${card.name} 評価`);
  return h('article', { className: 'detail' },
    h('header', {},
      icon(card, card.id),
      h('div', {},
        h('small', { textContent: `No.${card.id}　★${card.rarity}　コスト${card.cost}` }),
        h('h2', { textContent: card.name }),
        h('div', { className: 'tags' },
          card.attrs.map((a, i) => ATTRS[a] && h('span', { className: 'attr-chip', title: ATTR_LABELS[i] },
            h('span', { className: `drop-icon d${a}`, role: 'img', ariaLabel: `${ATTR_LABELS[i]}${ATTRS[a]}属性` }),
            h('small', { textContent: ATTR_LABELS[i] }))),
          card.types.filter((t) => TYPES[t]).map((t) => h('span', { className: 'tag', textContent: TYPES[t] })),
          card.canAssist && h('span', { className: 'tag assist', textContent: 'アシスト可' }),
        ),
      ),
    ),
    h('dl', { className: 'stats' },
      [['HP', card.hp], ['攻撃', card.atk], ['回復', card.rcv], ['最大Lv', card.maxLevel]]
        .map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v })))),
    card.awakenings.length ? block('覚醒スキル', awakenings(card.awakenings)) : null,
    card.granted.length ? block('消滅後に付与される覚醒', awakenings(card.granted)) : null,
    card.superAwakenings.length ? block('超覚醒', awakenings(card.superAwakenings)) : null,
    skillBlock('スキル', card.skill, true),
    card.stages && stageBlocks(card.stages, zukan.skills),
    skillBlock('リーダースキル', card.leader, false),
    evolutionTree(card, zukan, onSelect),
    h('a', { className: 'btn ghost', href: `https://www.google.com/search?q=${q}`, target: '_blank', rel: 'noopener', textContent: '攻略サイトの評価を探す' }),
  );
}

export const normalize = (s) =>
  s.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

export function search(zukan, query, attr, selected, limit) {
  const q = normalize(query.trim());
  const ids = q.split(/[\s,、]+/);
  const byNumber = q && ids.every((v) => /^\d+$/.test(v));
  let hits = byNumber
    ? ids.map((v) => zukan.byId.get(Number(v))).filter(Boolean)
    : zukan.list.filter((c) => !q || normalize(`${c.name} ${c.alt}`).includes(q)).reverse();
  if (attr !== null) hits = hits.filter((c) => c.attrs[0] === attr);
  // 選んだコラボ・イベントは「いずれかに当てはまる」で絞り込む
  if (selected.size) {
    const groups = zukan.groups.filter((g) => selected.has(g.key));
    hits = hits.filter((c) => groups.some((g) => g.ids.has(c.id)));
  }
  return { total: hits.length, items: hits.slice(0, limit) };
}
