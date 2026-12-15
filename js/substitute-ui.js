// 代用探しの画面。mode: 'skill' | 'awakening' | 'both'
import { h, icon, ATTRS, normalize } from './zukan.js';
import {
  awakeningName, awakeningOptions, awakeningsMatch, awakeningScore, skillSimilarity, minTurn, finalForms, isCandidate,
} from './substitute.js';
import {
  GROUPS, CATEGORIES, CATEGORY, OPS, ORB_NAMES, newCondition, skillMatches, turnMatches, conditionsFromEffects,
} from './skill-search.js';

const PAGE = 30;

const awkIcon = (n) => { const el = h('i'); el.style.setProperty('--n', n); el.title = awakeningName(n); return el; };
const turnText = (c) => (c.skill?.[2] ? `${c.skill[2]}→${minTurn(c)}ターン` : '');
const dropIcon = (o) => h('span', { className: `drop-icon d${o}`, role: 'img', ariaLabel: ORB_NAMES[o], title: ORB_NAMES[o] });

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
  const dialog = document.querySelector('#skill-picker');
  dialog.querySelector('.picker-body').replaceChildren(...GROUPS.map((title, g) =>
    h('section', {}, h('h3', { textContent: title }),
      h('div', { className: 'picker-grid' }, CATEGORIES.filter((c) => c.group === g).map((c) =>
        h('button', { type: 'button', textContent: c.label, onclick: () => { dialog.close(); onPick(c.id); } }))))));
  dialog.showModal();
  dialog.scrollTop = 0;
}

export function substitutePanel(card, zukan, mode, onSelect) {
  const useSkill = mode !== 'awakening';
  const useAwk = mode !== 'skill';
  const finals = finalForms(zukan);
  const state = {
    sets: [conditionsFromEffects(zukan.fx[card.skillId]), []], active: 0,
    turn: { which: 'max', op: 'lte', value: card.skill ? minTurn(card) : null }, random: false, query: '',
    awk: awakeningOptions(card.awakenings), attr: null, finalOnly: true, limit: PAGE,
  };

  const root = h('div', { className: 'sub' });
  const list = h('div', { className: 'sub-list' });
  const summary = h('p', { className: 'hint' });
  const more = h('button', { type: 'button', className: 'btn ghost', textContent: 'もっと見る', onclick: () => { state.limit += PAGE; render(); } });
  const conds = h('div', { className: 'conds' });

  function compute() {
    const q = normalize(state.query.trim()).split(/\s+/).filter(Boolean);
    const awkActive = state.awk.some((o) => o.min > 0);
    const rows = [];
    for (const c of zukan.list) {
      if (c.id === card.id || !isCandidate(c)) continue;
      if (state.finalOnly && !finals.has(c.id)) continue;
      if (state.attr != null && c.attrs[0] !== state.attr) continue;
      let sim = 0;
      if (useSkill) {
        if (!c.skill) continue;
        if (!turnMatches(c.skill, state.turn)) continue;
        if (!skillMatches(zukan.fx[c.skillId], state.sets, { random: state.random })) continue;
        if (q.length && !q.every((t) => normalize(c.skill[1]).includes(t))) continue;
        sim = skillSimilarity(card, c, zukan.sig);
      }
      let have = 0;
      if (useAwk && awkActive) {
        if (!awakeningsMatch(c.awakenings, state.awk)) continue;
        have = awakeningScore(c.awakenings, state.awk);
      }
      rows.push({ c, sim, have });
    }
    rows.sort((a, b) => b.sim - a.sim || b.have - a.have || b.c.id - a.c.id);
    return rows;
  }

  function row({ c, sim }) {
    return h('button', { type: 'button', className: 'sub-row', onclick: () => onSelect(c.id) },
      icon(c, c.id),
      h('span', {},
        h('span', { className: 'badges' },
          useSkill && card.skill ? h('em', { className: 'is-skill', textContent: `スキル ${Math.round(sim * 100)}%` }) : null,
          c.canAssist && h('em', { textContent: 'アシスト可' })),
        h('span', { className: 'name', textContent: c.name }),
        h('small', { textContent: `No.${c.id}${useSkill ? `　${c.skill[0]}（${turnText(c)}）` : ''}` }),
        useSkill ? h('small', { className: 'desc', textContent: c.skill[1].replace(/\s+/g, ' ') }) : null,
        useAwk && c.awakenings.length ? h('span', { className: 'awk mini' }, c.awakenings.map(awkIcon)) : null));
  }

  function render() {
    const rows = compute();
    summary.textContent = `${rows.length}体が見つかりました${rows.length > state.limit ? `（上位${state.limit}体を表示）` : ''}`;
    list.replaceChildren(...(rows.length ? rows.slice(0, state.limit).map(row) : [h('p', { className: 'hint', textContent: '条件に合うキャラがいません。条件を減らしてください。' })]));
    more.hidden = rows.length <= state.limit;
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
  const setTabs = () => segmented([[0, '条件1'], [1, '条件2']], state.active, (i) => { state.active = i; renderConds(); }, 'sets');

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
      field('条件設定（条件1 または 条件2）', setTabs()),
      conds,
      field('スキル文で絞り込み', h('input', { type: 'search', placeholder: '例: ロック解除 遅らせ', oninput: (e) => { state.query = e.target.value; update(); } })),
    );
    renderConds();
  }

  /* ----- 覚醒 ----- */
  if (useAwk) {
    const stepper = (o) => {
      const value = h('b', { textContent: o.min });
      const count = o.count ? h('small', { className: 'awk-orig', textContent: `元 ×${o.count}` }) : null;
      const el = h('div', { className: `awk-opt${o.original ? ' original' : ''}${o.min ? ' on' : ''}` },
        h('span', { className: 'awk-opt-icon', title: awakeningName(o.awk) }, awkIcon(o.awk)), count,
        h('div', { className: 'awk-step' },
          h('button', { type: 'button', ariaLabel: `${awakeningName(o.awk)}を減らす`, textContent: '−', onclick: () => set(o.min - 1) }),
          value,
          h('button', { type: 'button', ariaLabel: `${awakeningName(o.awk)}を増やす`, textContent: '＋', onclick: () => set(o.min + 1) })));
      function set(n) { o.min = Math.max(0, Math.min(9, n)); value.textContent = o.min; el.classList.toggle('on', o.min > 0); update(); }
      return el;
    };
    
    const same = h('button', { type: 'button', className: 'btn ghost', textContent: '元キャラと同じ個数にする', onclick: () => { state.awk.forEach((o) => { o.min = o.count; }); redraw(); } });
    const clear = h('button', { type: 'button', className: 'btn ghost', textContent: 'すべて解除', onclick: () => { state.awk.forEach((o) => { o.min = 0; }); redraw(); } });
    const holder = h('div', { className: 'awk-holder' });
    const redraw = () => { holder.replaceChildren(...build()); update(); };
    const build = () => {
      const original = state.awk.filter((o) => o.original);
      const others = state.awk.filter((o) => !o.original);
      return [
      field('元キャラの覚醒（指定した個数以上を持つキャラを探します）', original.length ? h('div', { className: 'awk-opts' }, original.map(stepper)) : h('p', { className: 'hint', textContent: '覚醒がありません' })),
      others.length ? field('代わりになる覚醒（0のままなら条件にしません）', h('div', { className: 'awk-opts' }, others.map(stepper))) : null,
      ];
    };
    holder.append(...build());
    root.append(h('div', { className: 'awk-actions' }, same, clear), holder);
  }

  const attrs = segmented([['', '全属性'], ...ATTRS.map((a, i) => [i, a])], '', (a) => { state.attr = a === '' ? null : Number(a); update(); });
  root.append(field('主属性', attrs), check('進化先がないキャラだけ（武器含む）', 'finalOnly'), summary, list, more);
  render();
  return root;
}
