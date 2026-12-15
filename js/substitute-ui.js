// 代用探しの画面。mode: 'skill' | 'awakening' | 'both'
import { h, icon, ATTRS, normalize } from './zukan.js';
import {
  awakeningName, countAwakenings, requirements, matchUnits, totalUnits, skillSimilarity, minTurn,
  finalForms, isCandidate, LOOSE_LABELS,
} from './substitute.js';

const PAGE = 30;
const LEVELS = [['strict', '同じ覚醒のみ'], ['upper', '上位互換もOK'], ['loose', '系統でゆるく']];

const awkIcon = (n) => { const el = h('i'); el.style.setProperty('--n', n); return el; };
const turnText = (c) => (c.skill?.[2] ? `${c.skill[2]}→${minTurn(c)}ターン` : '');

export function substitutePanel(card, zukan, mode, onSelect) {
  const useSkill = mode !== 'awakening';
  const useAwk = mode !== 'skill';
  const counts = countAwakenings(card.awakenings);
  const state = {
    off: new Set(), level: 'upper', minAwk: null, minSkill: mode === 'both' ? 30 : 25, query: '',
    attr: null, finalOnly: true, shorter: false, supers: true, limit: PAGE,
  };
  const finals = finalForms(zukan);
  const list = h('div', { className: 'sub-list' });
  const summary = h('p', { className: 'hint' });
  const more = h('button', { type: 'button', className: 'btn ghost', textContent: 'もっと見る', onclick: () => { state.limit += PAGE; render(); } });
  const root = h('div', { className: 'sub' });
  const awkMin = h('input', { type: 'range', min: 1, step: 1 });
  const awkMinLabel = h('b');
  const skillMinLabel = h('b');
  const looseNote = h('p', { className: 'hint', hidden: true, textContent: `ゆるめで同じ扱いにする系統: ${LOOSE_LABELS.join(' / ')}` });
  const chips = h('div', { className: 'sub-chips' });
  let reqs = [];
  let total = 0;

  const rebuildReqs = () => {
    const active = new Map([...counts].filter(([a]) => !state.off.has(a)));
    reqs = requirements(active, state.level);
    total = totalUnits(reqs);
    // 初期値は7割一致。全部一致を求めると該当がほぼ出ないため
    const keep = state.minAwk == null ? Math.round(total * 0.7) : Math.min(state.minAwk, total);
    state.minAwk = Math.max(total ? 1 : 0, keep);
    awkMin.max = Math.max(1, total);
    awkMin.value = state.minAwk;
    awkMinLabel.textContent = total ? `${state.minAwk} / ${total}` : '—';
    looseNote.hidden = state.level !== 'loose';
  };

  const renderChips = () => chips.replaceChildren(...[...counts].map(([a, n]) =>
    h('button', {
      type: 'button', className: `sub-chip${state.off.has(a) ? ' off' : ''}`, title: awakeningName(a),
      ariaPressed: String(!state.off.has(a)), ariaLabel: `${awakeningName(a)} ${n}個`,
      onclick: () => { state.off.has(a) ? state.off.delete(a) : state.off.add(a); state.minAwk = null; renderChips(); update(); },
    }, awkIcon(a), n > 1 ? h('small', { textContent: `×${n}` }) : null)));

  function compute() {
    const q = normalize(state.query.trim()).split(/\s+/).filter(Boolean);
    const myTurn = minTurn(card);
    const rows = [];
    for (const c of zukan.list) {
      if (c.id === card.id || !isCandidate(c)) continue;
      if (state.finalOnly && !finals.has(c.id)) continue;
      if (state.attr != null && c.attrs[0] !== state.attr) continue;
      let sim = 0;
      let matched = 0;
      if (useSkill) {
        if (!c.skill) continue;
        sim = skillSimilarity(card, c, zukan.sig);
        if (sim * 100 < state.minSkill) continue;
        if (state.shorter && minTurn(c) > myTurn) continue;
        if (q.length && !q.every((t) => normalize(c.skill[1]).includes(t))) continue;
      }
      if (useAwk) {
        if (total) {
          matched = matchUnits(reqs, c.awakenings, state.supers ? c.superAwakenings : []);
          if (matched < state.minAwk) continue;
        }
      }
      const score = (useSkill ? sim : 0) + (useAwk && total ? matched / total : 0);
      rows.push({ c, sim, matched, score });
    }
    rows.sort((a, b) => b.score - a.score || b.c.id - a.c.id);
    return rows;
  }

  function row({ c, sim, matched }) {
    return h('button', { type: 'button', className: 'sub-row', onclick: () => onSelect(c.id) },
      icon(c, c.id),
      h('span', {},
        h('span', { className: 'badges' },
          useSkill && h('em', { className: 'is-skill', textContent: `スキル ${Math.round(sim * 100)}%` }),
          useAwk && total ? h('em', { className: 'is-awk', textContent: `覚醒 ${matched}/${total}` }) : null,
          c.canAssist && h('em', { textContent: 'アシスト可' })),
        h('span', { className: 'name', textContent: c.name }),
        h('small', { textContent: `No.${c.id}${useSkill ? `　${c.skill[0]}（${turnText(c)}）` : ''}` }),
        useSkill ? h('small', { className: 'desc', textContent: c.skill[1].replace(/\s+/g, ' ') }) : null,
        useAwk && c.awakenings.length ? h('span', { className: 'awk mini' }, c.awakenings.map(awkIcon)) : null));
  }

  function render() {
    const rows = compute();
    summary.textContent = `${rows.length}体が見つかりました${rows.length > state.limit ? `（上位${state.limit}体を表示）` : ''}`;
    list.replaceChildren(...(rows.length ? rows.slice(0, state.limit).map(row) : [h('p', { className: 'hint', textContent: '条件に合うキャラがいません。条件をゆるめてください。' })]));
    more.hidden = rows.length <= state.limit;
  }
  function update() { state.limit = PAGE; rebuildReqs(); render(); }

  const field = (label, ...body) => h('div', { className: 'sub-field' }, h('b', { textContent: label }), ...body);
  const check = (label, key) => h('label', { className: 'sub-check' },
    h('input', { type: 'checkbox', checked: state[key], onchange: (e) => { state[key] = e.target.checked; update(); } }), label);

  // 元キャラ
  root.append(h('div', { className: 'sub-origin' }, icon(card, card.id),
    h('span', {}, h('small', { textContent: `No.${card.id}` }), h('b', { textContent: card.name }))));

  if (useSkill) {
    const skillMin = h('input', { type: 'range', min: 0, max: 100, step: 5, value: state.minSkill, oninput: (e) => {
      state.minSkill = Number(e.target.value); skillMinLabel.textContent = `${state.minSkill}%以上`; update();
    } });
    skillMinLabel.textContent = `${state.minSkill}%以上`;
    root.append(
      h('div', { className: 'sub-origin-skill' }, h('b', { textContent: card.skill?.[0] ?? 'スキルなし' }),
        h('small', { textContent: card.skill ? `（${turnText(card)}）` : '' }), h('p', { textContent: card.skill?.[1] ?? '' })),
      field('スキルの近さ', skillMin, skillMinLabel),
      field('スキル文で絞り込み', h('input', { type: 'search', placeholder: '例: ロック解除 遅らせ', oninput: (e) => { state.query = e.target.value; update(); } })),
      check('ターン数が元と同じか短いものだけ', 'shorter'),
    );
  }
  if (useAwk) {
    awkMin.addEventListener('input', () => { state.minAwk = Number(awkMin.value); awkMinLabel.textContent = `${state.minAwk} / ${total}`; render(); });
    root.append(
      field('元キャラの覚醒（タップで条件から外す）', card.awakenings.length ? chips : h('p', { className: 'hint', textContent: '覚醒がありません' })),
      field('判定のゆるさ', h('div', { className: 'sub-seg', role: 'radiogroup' }, LEVELS.map(([key, label]) =>
        h('button', { type: 'button', role: 'radio', ariaChecked: String(state.level === key), className: state.level === key ? 'on' : '', textContent: label, onclick: (e) => {
          state.level = key; state.minAwk = null;
          e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => { b.className = b === e.currentTarget ? 'on' : ''; b.ariaChecked = String(b === e.currentTarget); });
          update();
        } })))),
      looseNote,
      field('一致する数（上位互換は強さで数えます）', awkMin, awkMinLabel),
      check('超覚醒を1つ選んだ場合も数える', 'supers'),
    );
    renderChips();
  }
  const attrs = h('div', { className: 'sub-seg' }, [null, 0, 1, 2, 3, 4].map((a) =>
    h('button', { type: 'button', className: a === state.attr ? 'on' : '', textContent: a == null ? '全属性' : ATTRS[a], onclick: (e) => {
      state.attr = a; attrs.querySelectorAll('button').forEach((b) => { b.className = b === e.currentTarget ? 'on' : ''; }); update();
    } })));
  root.append(field('主属性', attrs), check('進化先がないキャラだけ（武器含む）', 'finalOnly'), summary, list, more);
  rebuildReqs();
  render();
  return root;
}
