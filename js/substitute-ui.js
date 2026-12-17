// 代用探しの画面。mode: 'skill' | 'awakening' | 'both'
import { h, icon, normalize } from './zukan.js';
import { pushScreen, back } from './nav.js';
import {
  awakeningName, awakeningLayout, relaxSouls, SOULS, initialAwakenings, awakeningMatch, skillSimilarity, minTurn, finalForms, isCandidate,
} from './substitute.js';
import {
  GROUPS, CATEGORIES, CATEGORY, OPS, ORB_NAMES, newCondition, skillMatches, turnMatches, conditionsFromEffects,
} from './skill-search.js';

const PAGE = 30;
const MAX_PICK = 5;
const TYPE_IDS = [1, 2, 3, 4, 5, 6, 7, 8];
const TYPE_NAMES = ['', 'バランス', '体力', '回復', 'ドラゴン', '神', '攻撃', '悪魔', 'マシン'];
const MODES = [['copy', 'コピー用に選ぶ'], ['peek', '詳細だけ見る'], ['switch', 'キャラを変更']];

// コピー用に選んだキャラ。タブやキャラを切り替えても残す
const picked = [];
const prefs = { tap: 'copy' };

const awkIcon = (n) => { const el = h('i'); el.style.setProperty('--n', n); el.title = awakeningName(n); return el; };
const turnText = (c) => (c.skill?.[2] ? `${c.skill[2]}→${minTurn(c)}ターン` : '');
const dropIcon = (o) => h('span', { className: `drop-icon d${o}`, role: 'img', ariaLabel: ORB_NAMES[o], title: ORB_NAMES[o] });

const typeIcon = (t) => { const el = h('i', { className: 'type-icon', role: 'img', ariaLabel: TYPE_NAMES[t], title: TYPE_NAMES[t] }); el.style.setProperty('--n', t); return el; };

// アイコンを並べて、複数を入り切りする。全部入りが初期状態。set は選ばれている値
function iconToggles(values, set, make, onChange, className) {
  const el = h('div', { className: `toggles ${className}` });
  for (const v of values) {
    const b = h('button', { type: 'button', ariaPressed: 'true', className: 'on', onclick: () => {
      const on = !set.has(v);
      on ? set.add(v) : set.delete(v);
      b.className = on ? 'on' : '';
      b.ariaPressed = String(on);
      onChange();
    } }, make(v));
    el.append(b);
  }
  return el;
}

// ボタンを並べて1つ選ぶ。選択状態はこの関数の中で切り替える
function segmented(options, current, onPick, className = '') {
  const el = h('div', { className: `sub-seg ${className}`, role: 'radiogroup' });
  const paint = (value) => el.querySelectorAll('button').forEach((b) => { const on = b.dataset.value === String(value); b.className = on ? 'on' : ''; b.ariaChecked = String(on); });
  el.append(...options.map(([value, label]) => h('button', {
    type: 'button', role: 'radio', textContent: label,
    onclick: () => { paint(value); onPick(value); },
  })));
  el.querySelectorAll('button').forEach((b, i) => { b.dataset.value = String(options[i][0]); });
  paint(current);
  return el;
}

// スキル条件1件ぶんの入力欄
function conditionCard(cond, { onChange, onRemove }) {
  const cat = CATEGORY.get(cond.cat);
  const card = h('section', { className: 'cond' },
    h('header', {}, h('button', { type: 'button', className: 'trash', ariaLabel: `${cat.label}の条件を消す`, textContent: '🗑', onclick: onRemove }),
      h('h4', { textContent: cat.label })));
  if (!cat.params.length) card.append(h('p', { className: 'hint', textContent: '追加の指定はありません' }));
  for (const p of cat.params) {
    const v = cond.values[p.key];
    const row = h('div', { className: 'cond-row' }, h('b', { textContent: p.label }));
    if (p.kind === 'num') {
      row.append(h('div', { className: 'cond-num' },
        h('input', {
          type: 'number', inputMode: 'decimal', min: 0, step: 'any', placeholder: '未指定', value: v.value ?? '', ariaLabel: p.label,
          oninput: (e) => { v.value = e.target.value === '' ? null : Number(e.target.value); onChange(); },
        }),
        p.unit ? h('small', { textContent: p.unit }) : null,
        segmented(OPS, v.op, (op) => { v.op = op; onChange(); })));
    } else {
      const options = p.kind === 'orbs' ? p.orbs.map((o) => [1 << o, o]) : p.options;
      const buttons = options.map(([bitValue, label]) => h('button', {
        type: 'button', className: `cond-opt${v.sel & bitValue ? ' on' : ''}`, ariaPressed: String(!!(v.sel & bitValue)),
        title: p.kind === 'orbs' ? ORB_NAMES[label] : label,
        onclick: (e) => { v.sel ^= bitValue; e.currentTarget.classList.toggle('on', !!(v.sel & bitValue)); e.currentTarget.ariaPressed = String(!!(v.sel & bitValue)); onChange(); },
      }, p.kind === 'orbs' ? dropIcon(label) : label));
      row.append(h('div', { className: 'cond-opts' }, buttons),
        segmented([[0, 'Or'], [1, 'And']], v.all ? 1 : 0, (x) => { v.all = x === 1; onChange(); }, 'andor'));
    }
    card.append(row);
  }
  return card;
}

// 「スキル条件を追加」の選択画面
function pickCategory(onPick) {
  const body = h('div', { className: 'picker-body' }, GROUPS.map((title, g) =>
    h('section', {}, h('h3', { textContent: title }),
      h('div', { className: 'picker-grid' }, CATEGORIES.filter((c) => c.group === g).map((c) =>
        h('button', { type: 'button', textContent: c.label, onclick: () => { back(); onPick(c.id); } }))))));
  pushScreen({ title: 'スキル条件を追加', body, kind: 'picker' });
}

// 選んだ値を持つか。all=true なら全部、false ならどれか
const hasChosen = (own, chosen, all) => (all ? [...chosen].every((v) => own.includes(v)) : own.some((v) => chosen.has(v)));

// handlers: { onSwitch(id) キャラを変更, onPeek(id) 詳細だけ見る, onCopy(text, message) }
export function substitutePanel(card, zukan, mode, handlers) {
  const useSkill = mode !== 'awakening';
  const useAwk = mode !== 'skill';
  const finals = finalForms(zukan);
  const state = {
    sets: [conditionsFromEffects(zukan.fx[card.skillId]), []], active: 0,
    turn: { which: 'max', op: 'lte', value: card.skill ? minTurn(card) : null }, random: false, query: '',
    awk: initialAwakenings(card.awakenings), monster: handlers.use === 'monster', relaxSoul: false,
    attrs: new Set([0, 1, 2, 3, 4]), types: new Set(TYPE_IDS), attrAll: false, typeAll: false, finalOnly: true, limit: PAGE,
  };

  const root = h('div', { className: 'sub' });
  const list = h('div', { className: 'sub-list' });
  const summary = h('p', { className: 'hint' });
  const more = h('button', { type: 'button', className: 'btn ghost', textContent: 'もっと見る', onclick: () => { state.limit += PAGE; render(); } });
  const conds = h('div', { className: 'conds' });
  const copyBar = h('div', { className: 'copy-bar' });
  const rowOf = new Map();

  function compute() {
    const q = normalize(state.query.trim()).split(/\s+/).filter(Boolean);
    // Or: どれかを持つ / And: 選んだものをすべて持つ。Orで全部選択のときは絞り込まない
    const filterAttrs = state.attrAll || state.attrs.size < 5;
    const filterTypes = state.typeAll || state.types.size < TYPE_IDS.length;
    const rows = [];
    for (const c of zukan.list) {
      if (c.id === card.id || !isCandidate(c)) continue;
      if (state.finalOnly && !finals.has(c.id)) continue;
      if (filterAttrs && !hasChosen([c.attrs[0], c.attrs[1]], state.attrs, state.attrAll)) continue;
      if (filterTypes && !hasChosen(c.types, state.types, state.typeAll)) continue;
      let sim = 0;
      if (useSkill) {
        if (!c.skill) continue;
        if (!turnMatches(c.skill, state.turn)) continue;
        if (!skillMatches(zukan.fx[c.skillId], state.sets, { random: state.random })) continue;
        if (q.length && !q.every((t) => normalize(c.skill[1]).includes(t))) continue;
        sim = skillSimilarity(card, c, zukan.sig);
      }
      let surplus = 0;
      if (useAwk) {
        surplus = awakeningMatch(c, state.relaxSoul ? relaxSouls(state.awk) : state.awk, { monster: state.monster });
        if (surplus < 0) continue;
      }
      rows.push({ c, sim, surplus });
    }
    // 近いスキル → 余りが少ない(条件ぴったりに近い)覚醒 → 新しいキャラ
    rows.sort((a, b) => b.sim - a.sim || a.surplus - b.surplus || b.c.id - a.c.id);
    return rows;
  }

  /* ----- タップしたときの動作 ----- */
  const isPicked = (id) => picked.includes(id);
  function renderCopy() {
    const text = picked.join(' ');
    copyBar.hidden = prefs.tap !== 'copy';
    copyBar.replaceChildren(
      h('b', { textContent: `コピー用に選択中 ${picked.length}/${MAX_PICK}` }),
      h('output', { className: 'numbers', textContent: text || 'キャラをタップして選びます（5体まで）' }),
      h('div', { className: 'copy-actions' },
        h('button', { type: 'button', className: 'btn', disabled: !picked.length, textContent: '図鑑番号をコピー', onclick: () => handlers.onCopy(text, `図鑑番号をコピーしました（${picked.length}体）`) }),
        h('button', { type: 'button', className: 'btn ghost', disabled: !picked.length, textContent: '選択を解除', onclick: () => { picked.length = 0; renderCopy(); paintPicked(); } })));
  }
  function paintPicked() {
    for (const [id, el] of rowOf) {
      el.classList.toggle('picked', isPicked(id));
      el.ariaPressed = prefs.tap === 'copy' ? String(isPicked(id)) : null;
    }
  }
  function tap(c) {
    if (prefs.tap === 'peek') return handlers.onPeek(c.id);
    if (prefs.tap === 'switch') return handlers.onSwitch(c.id);
    const at = picked.indexOf(c.id);
    if (at >= 0) picked.splice(at, 1);
    else if (picked.length >= MAX_PICK) { copyBar.querySelector('b').textContent = `選べるのは${MAX_PICK}体までです。外してから選んでください`; return; }
    else picked.push(c.id);
    renderCopy();
    paintPicked();
  }

  // 通常の覚醒に加えて、超覚醒・シンクロ覚醒・消滅後に付与される覚醒も見えるように
  function awakeningRows(c) {
    const line = (label, ids, cls = '') => (ids.length ? h('span', { className: `awk mini ${cls}` }, h('em', { textContent: label }), ids.map(awkIcon)) : null);
    return h('span', { className: 'awk-rows' },
      c.awakenings.length ? h('span', { className: 'awk mini' }, c.awakenings.map(awkIcon)) : null,
      line('超覚醒', [...new Set(c.superAwakenings)], 'super'),
      line('シンクロ', c.sync ? [c.sync] : [], 'sync'),
      line('消滅後', c.granted ?? [], 'granted'));
  }

  function row({ c, sim }) {
    const el = h('button', { type: 'button', className: 'sub-row', onclick: () => tap(c) },
      icon(c, c.id),
      h('span', {},
        h('span', { className: 'badges' },
          useSkill && card.skill ? h('em', { className: 'is-skill', textContent: `スキル ${Math.round(sim * 100)}%` }) : null,
          c.canAssist && h('em', { textContent: 'アシスト可' })),
        h('span', { className: 'name', textContent: c.name }),
        h('span', { className: 'sub-ids' },
          [...new Set(c.attrs.slice(0, 2).filter((a) => a >= 0))].map(dropIcon),
          c.types.filter((t) => TYPE_NAMES[t]).map(typeIcon)),
        h('small', { textContent: `No.${c.id}${useSkill ? `　${c.skill[0]}（${turnText(c)}）` : ''}` }),
        useSkill ? h('small', { className: 'desc', textContent: c.skill[1].replace(/\s+/g, ' ') }) : null,
        useAwk ? awakeningRows(c) : null));
    rowOf.set(c.id, el);
    return el;
  }

  function render() {
    const rows = compute();
    rowOf.clear();
    summary.textContent = `${rows.length}体が見つかりました${rows.length > state.limit ? `（上位${state.limit}体を表示）` : ''}`;
    list.replaceChildren(...(rows.length ? rows.slice(0, state.limit).map(row) : [h('p', { className: 'hint', textContent: '条件に合うキャラがいません。条件を減らしてください。' })]));
    more.hidden = rows.length <= state.limit;
    paintPicked();
  }
  const update = () => { state.limit = PAGE; render(); };
  const field = (label, ...body) => h('div', { className: 'sub-field' }, h('b', { textContent: label }), ...body);
  const check = (label, key, target = state) => h('label', { className: 'sub-check' },
    h('input', { type: 'checkbox', checked: target[key], onchange: (e) => { target[key] = e.target.checked; update(); } }), label);

  /* ----- スキル ----- */
  const renderConds = () => {
    const set = state.sets[state.active];
    conds.replaceChildren(...set.map((cond) => conditionCard(cond, {
      onChange: update,
      onRemove: () => { set.splice(set.indexOf(cond), 1); renderConds(); update(); },
    })));
    if (!set.length) conds.append(h('p', { className: 'hint', textContent: '条件がありません。「スキル条件を追加」から選んでください。' }));
  };

  root.append(h('div', { className: 'sub-origin' }, icon(card, card.id),
    h('span', {}, h('small', { textContent: `No.${card.id}` }), h('b', { textContent: card.name }))));

  if (useSkill) {
    const turnInput = h('input', {
      type: 'number', inputMode: 'numeric', min: 0, placeholder: '未指定', value: state.turn.value ?? '', ariaLabel: 'ターン',
      oninput: (e) => { state.turn.value = e.target.value === '' ? null : Number(e.target.value); update(); },
    });
    root.append(
      h('div', { className: 'sub-origin-skill' }, h('b', { textContent: card.skill?.[0] ?? 'スキルなし' }),
        h('small', { textContent: card.skill ? `（${turnText(card)}）` : '' }), h('p', { textContent: card.skill?.[1] ?? '' })),
      h('p', { className: 'hint', textContent: '元スキルの効果を条件にしてあります。条件は変えたり消したりできます。' }),
      h('button', { type: 'button', className: 'cond-add', textContent: '＋ スキル条件を追加', onclick: () => pickCategory((id) => { state.sets[state.active].push(newCondition(id)); renderConds(); update(); }) }),
      field('ターン', h('div', { className: 'cond-num' },
        segmented([['first', '初期Lv'], ['max', '最大Lv']], state.turn.which, (w) => { state.turn.which = w; update(); }),
        turnInput, h('small', { textContent: 'T' }),
        segmented(OPS, state.turn.op, (op) => { state.turn.op = op; update(); }))),
      field('ランダム・変化後スキルの効果を', segmented([[0, '含めない'], [1, '含める']], 0, (x) => { state.random = x === 1; update(); })),
      field('条件設定（条件1 または 条件2）', segmented([[0, '条件1'], [1, '条件2']], state.active, (i) => { state.active = i; renderConds(); }, 'sets')),
      conds,
      field('スキル文で絞り込み', h('input', { type: 'search', placeholder: '例: ロック解除 遅らせ', oninput: (e) => { state.query = e.target.value; update(); } })),
    );
    renderConds();
  }

  /* ----- 覚醒: 選んだ覚醒の個数以上を持つキャラ ----- */
  if (useAwk) {
    const layout = awakeningLayout([...new Set(zukan.list.flatMap((c) => [...c.awakenings, ...c.superAwakenings]))]);
    const order = layout.flatMap((s) => s.ids);
    const picks = h('div', { className: 'awk-picks' });
    const grid = h('details', { className: 'awk-grid awk-acc' },
      h('summary', {}, h('b', { textContent: '覚醒を選ぶ' }), h('small', { textContent: `${order.length}種` })),
      layout.map((s) => h('section', {},
        h('h5', { textContent: s.title }),
        h('div', { className: 'awk-cells' }, s.ids.map((a) => h('button', {
          type: 'button', className: 'awk-cell', ariaLabel: `${awakeningName(a)}を追加`, title: awakeningName(a),
          onclick: () => { state.awk.set(a, Math.min(9, (state.awk.get(a) ?? 0) + 1)); paintPicks(); update(); },
        }, awkIcon(a)))))));
    function paintPicks() {
      const items = [...state.awk].filter(([, n]) => n > 0).sort(([x], [y]) => order.indexOf(x) - order.indexOf(y));
      picks.replaceChildren(
        h('div', { className: 'awk-picked' }, items.length ? items.map(([a, n]) => h('button', {
          type: 'button', className: 'awk-pick', title: `${awakeningName(a)}（タップで1つ減らす）`, ariaLabel: `${awakeningName(a)} ${n}個。タップで1つ減らす`,
          onclick: () => { state.awk.set(a, n - 1); paintPicks(); update(); },
        }, awkIcon(a), h('b', { textContent: `×${n}` }))) : h('span', { className: 'hint', textContent: '下の覚醒をタップして追加します' })),
        h('button', { type: 'button', className: 'awk-clear', textContent: '消去', onclick: () => { state.awk.clear(); paintPicks(); update(); } }));
    }
    paintPicks();
    root.append(
      field('覚醒（選んだ数以上を持つキャラを探します。スキブなら、スキブ+も対象）', picks, grid),
      h('div', { className: 'awk-actions' },
        h('button', { type: 'button', className: 'btn ghost', textContent: '元キャラの覚醒に戻す', onclick: () => { state.awk = initialAwakenings(card.awakenings); paintPicks(); update(); } })),
      h('label', { className: 'sub-check' },
        h('input', { type: 'checkbox', checked: state.relaxSoul, onchange: (e) => { state.relaxSoul = e.target.checked; update(); } }),
        'ソウルの下位覚醒も含む'),
      field('使い方', segmented([[0, 'アシスト'], [1, 'モンスター(超覚醒も数える)']], state.monster ? 1 : 0, (x) => { state.monster = x === 1; update(); })),
    );
  }

  const attrToggles = iconToggles([0, 1, 2, 3, 4], state.attrs, dropIcon, update, 'attr-toggles');
  const typeToggles = iconToggles(TYPE_IDS, state.types, typeIcon, update, 'type-toggles');
  root.append(
    field('属性（主・サブ。タップで入り切り）', attrToggles, segmented([[0, 'Or（どれか）'], [1, 'And（すべて）']], 0, (x) => { state.attrAll = x === 1; update(); }, 'andor')),
    field('タイプ（タップで入り切り）', typeToggles, segmented([[0, 'Or（どれか）'], [1, 'And（すべて）']], 0, (x) => { state.typeAll = x === 1; update(); }, 'andor')),
    check('進化先がないキャラだけ（武器含む）', 'finalOnly'),
    field('検索結果をタップしたとき', segmented(MODES, prefs.tap, (m) => { prefs.tap = m; renderCopy(); paintPicked(); }, 'tap-mode')),
    summary, list, more, copyBar);
  renderCopy();
  render();
  return root;
}
