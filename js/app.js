import { parsePdc, isPdcString, assistIds, baseIds, missingTeams } from './pdc.js';
import { partyOf, teamPower, formatOku } from './power.js';
import { toCanvas, readQr, guessTextTop, readText } from './image.js';
import { pushScreen, topScreen, back } from './nav.js';
import { loadZukan, icon, detail, search, normalize, h, ATTRS } from './zukan.js';
import { originResolver } from './henshin.js';
import { substitutePanel } from './substitute-ui.js';
import { initTheme } from './theme.js';

initTheme();

const $ = (s) => document.querySelector(s);
const MAX_ITEMS = 5;
const TEAM_NAMES = 'ABC';
const state = { items: [], active: null, qrQueue: Promise.resolve(), ocrQueue: Promise.resolve() };

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function copy(text, done) {
  if (!text) return toast('コピーする内容がありません');
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { value: text });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) return toast('コピーできませんでした。長押しでコピーしてください');
  }
  toast(done);
}

/* ---------- タブと詳細 ---------- */
function showTab(name) {
  document.querySelectorAll('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== name; });
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === name));
  if (name === 'zukan') renderZukan();
  window.scrollTo(0, 0);
}

// 今のキャラを変えずに、別のキャラの詳細だけ見る(戻るで元の画面に戻る)
async function peekDetail(id) {
  const zukan = await loadZukan();
  const card = zukan.byId.get(id);
  if (!card) return toast(`No.${id} は図鑑データにありません`);
  pushScreen({ title: card.name, body: detail(card, zukan, peekDetail), kind: 'peek' });
}

// キャラの詳細。タブは下のフッターに置く。別のキャラに変えるときは画面を重ねずに中身を差し替える
async function openDetail(id, use) {
  const zukan = await loadZukan();
  const card = zukan.byId.get(id);
  if (!card) return toast(`No.${id} は図鑑データにありません`);
  let screen = topScreen();
  const reuse = screen?.kind === 'detail';
  // アシスト枠から開いたか、モンスター枠から開いたか。差し替えのときは前の指定を引き継ぐ
  use ??= reuse ? screen.use : 'assist';
  const switchTo = (next) => openDetail(next, use);
  const handlers = { onSwitch: switchTo, onPeek: peekDetail, onCopy: copy, use };
  const tabs = [
    ['図鑑', () => detail(card, zukan, switchTo)],
    ['スキル代用', () => substitutePanel(card, zukan, 'skill', handlers)],
    ['覚醒代用', () => substitutePanel(card, zukan, 'awakening', handlers)],
    ['スキル&覚醒', () => substitutePanel(card, zukan, 'both', handlers)],
  ];
  const bar = h('div', { className: 'dialog-tabs', role: 'tablist' });
  const built = new Map();
  const show = (i) => {
    if (!built.has(i)) built.set(i, tabs[i][1]());
    screen.update({ body: built.get(i) });
    bar.querySelectorAll('button').forEach((b, j) => { b.ariaSelected = String(i === j); b.className = i === j ? 'on' : ''; });
  };
  bar.append(...tabs.map(([label], i) => h('button', { type: 'button', role: 'tab', textContent: label, onclick: () => show(i) })));
  if (reuse) screen.update({ title: card.name, footer: bar });
  else screen = pushScreen({ title: card.name, body: h('div'), footer: bar, kind: 'detail' });
  screen.use = use;
  show(0);
}

/* ---------- 読み取り ---------- */
const current = () => state.items.find((i) => i === state.active);

function numberBox(title, ids, prefix, ghost) {
  const numbers = ids.join(' ');
  return h('div', { className: 'number-box' },
    h('b', { textContent: title }),
    h('output', { className: 'numbers', textContent: numbers || 'なし' }),
    h('button', {
      type: 'button', className: `btn${ghost ? ' ghost' : ''}`, disabled: !ids.length,
      textContent: `${prefix}${title}番号をコピー`,
      onclick: () => copy(numbers, `${prefix}${title}番号をコピーしました`),
    }));
}

function powerBlock(formation, index, zukan) {
  if (!zukan.caps) return null;
  const { rows, total, passive } = teamPower(partyOf(formation, index), zukan);
  if (!rows.length) return null;
  return h('div', { className: 'power' },
    h('b', { textContent: '最大火力（全員カンスト時の理論値）' }),
    h('strong', { textContent: formatOku(total) }),
    h('small', { textContent: `スキルなし ${formatOku(passive)}` }),
    h('details', {},
      h('summary', { textContent: 'キャラごとの内訳と条件' }),
      rows.map((row) => h('div', { className: 'power-row' },
        h('button', { type: 'button', className: 'slot', ariaLabel: zukan.byId.get(row.id).name, onclick: () => openDetail(row.id, 'monster') }, icon(zukan.byId.get(row.id), row.id)),
        h('ul', {}, row.hits.map((hit) => h('li', {},
          h('span', { className: `drop-icon d${hit.attr}`, role: 'img', ariaLabel: `${ATTRS[hit.attr]}属性` }),
          h('em', { textContent: formatOku(hit.cap) }),
          h('small', { textContent: hit.source })))))),
      h('p', { className: 'hint', textContent: '敵1体あたり、主・副・第3属性の攻撃がすべて上限に届き、編成内の上限アップスキルをすべて使えた場合の値です。上限は重複せず高い方を使います。キラー、敵の属性で変わる効果、ランダム効果、追い打ちは含みません。' })));
}

function teamBlock(formation, index, zukan) {
  const team = formation.teams[index];
  const multi = formation.teams.length > 1;
  const label = multi ? (TEAM_NAMES[index] ?? String(index + 1)) : '';
  const prefix = multi ? `マルチ${label}の` : '';
  const one = { teams: [team] };
  const origin = originResolver(zukan.evo);
  const replaced = [...new Set(team.flatMap((m) => [m.assist, m.id]))].filter((id) => id && origin(id) !== id);
  const slot = (id, kind) => {
    if (!id) return h('span', { className: 'empty', textContent: '—' });
    const card = zukan.byId.get(id);
    return h('button', { type: 'button', className: 'slot', ariaLabel: `${kind} ${card?.name ?? ''} No.${id}`, onclick: () => openDetail(id, kind === 'モンスター' ? 'monster' : 'assist') },
      icon(card, id), h('small', { textContent: id }));
  };
  return h('div', { className: `team${multi ? ` team-${label}` : ''}` },
    multi && h('h3', {}, `マルチ${label}`, h('small', { textContent: `アシスト${team.filter((m) => m.assist).length}体` })),
    numberBox('アシスト', assistIds(one, origin), prefix, false),
    numberBox('モンスター', baseIds(one, origin), prefix, true),
    replaced.length ? h('p', { className: 'hint', textContent: `変身後のキャラは、図鑑で見られる変身前の番号に置き換えています（${replaced.map((id) => `${id}→${origin(id)}`).join('、')}）` }) : null,
    h('div', { className: 'row' }, h('b', { textContent: 'アシスト' }), team.map((m) => slot(m.assist, 'アシスト'))),
    h('div', { className: 'row' }, h('b', { textContent: 'モンスター' }), team.map((m) => slot(m.id, 'モンスター'))),
    powerBlock(formation, index, zukan),
  );
}

async function renderTeams(item) {
  const zukan = await loadZukan().catch(() => ({ byId: new Map() }));
  if (item !== current()) return;
  const teams = item.formation?.teams ?? [];
  $('#teams-panel').hidden = !teams.length;
  $('#teams').replaceChildren(...teams.map((_, i) => teamBlock(item.formation, i, zukan)));
}

function renderTabs() {
  $('#result').hidden = !state.items.length;
  $('#pickers').classList.toggle('compact', state.items.length > 0);
  $('#image-tabs').replaceChildren(...state.items.map((item, i) => {
    const selected = item === current();
    return h('div', { className: `image-tab${selected ? ' selected' : ''}` },
      h('button', { type: 'button', className: 'pick', ariaLabel: `画像${i + 1}を表示`, ariaPressed: String(selected), onclick: () => select(item) },
        h('img', { src: item.url, alt: '' }),
        h('span', { textContent: `${i + 1}${item.busy ? '…' : ''}` })),
      h('button', { type: 'button', className: 'remove', ariaLabel: `画像${i + 1}を消す`, textContent: '×', onclick: () => remove(item) }));
  }));
}

function renderStatus(item) {
  if (item !== current()) return;
  const qr = $('#qr-status');
  qr.textContent = item.qr.text;
  qr.className = `status ${item.qr.kind}`;
  $('#ocr-status').textContent = item.ocr;
  $('#ocr').disabled = item.busy;
}

function setText(item) {
  if (item !== current()) return;
  const el = $('#text');
  el.value = item.text;
  el.rows = Math.min(24, Math.max(8, item.text.split('\n').length + 2));
}

function select(item) {
  state.active = item;
  renderTabs();
  if (!item) return;
  $('#preview').src = item.url;
  $('#range-top').value = item.top;
  $('#range-bottom').value = item.bottom;
  updateRange();
  renderStatus(item);
  setText(item);
  $('#teams-panel').hidden = true;
  $('#teams').replaceChildren();
  renderTeams(item);
}

function remove(item) {
  item.removed = true;
  URL.revokeObjectURL(item.url);
  const i = state.items.indexOf(item);
  state.items.splice(i, 1);
  select(item === state.active ? (state.items[Math.min(i, state.items.length - 1)] ?? null) : state.active);
}

function updateRange() {
  const top = Number($('#range-top').value);
  const bottom = Math.max(top + 1, Number($('#range-bottom').value));
  $('#shade-top').style.height = `${top}%`;
  $('#shade-bottom').style.height = `${100 - bottom}%`;
  const item = current();
  if (item) Object.assign(item, { top, bottom });
}

// OCRは1件ずつ実行する
function queueOcr(item) {
  item.busy = true;
  item.ocr = '文字を読み取り中…（初回は少し時間がかかります）';
  renderStatus(item);
  renderTabs();
  state.ocrQueue = state.ocrQueue.then(async () => {
    if (item.removed) return;
    try {
      const canvas = await toCanvas(item.file);
      item.text = await readText(canvas, item.top / 100, item.bottom / 100, item.qrBox, (p) => {
        item.ocr = `文字を読み取り中… ${Math.round(p * 100)}%`;
        renderStatus(item);
      });
      item.ocr = item.text ? '誤字があれば直してからコピーしてください。' : '文字が見つかりません。下の範囲を調整してください。';
      setText(item);
    } catch (e) {
      console.error(e);
      item.ocr = '文字を読み取れませんでした。通信環境を確認して、もう一度お試しください。';
    } finally {
      item.busy = false;
      if (!item.removed) { renderStatus(item); renderTabs(); }
    }
  });
}

// 先に全画像のQRを読み、そのあと順番に文字認識する
function queueQr(item) {
  state.qrQueue = state.qrQueue.then(async () => {
    if (item.removed) return;
    try {
      const canvas = await toCanvas(item.file);
      try {
        const qr = await readQr(canvas, isPdcString);
        if (qr) {
          item.qrBox = qr.box;
          item.formation = parsePdc(qr.text);
          const missing = missingTeams(item.formation).map((i) => `マルチ${TEAM_NAMES[i] ?? i + 1}`);
          item.qr = missing.length
            ? { kind: 'ng', text: `${missing.join('・')}がQRコードから読み取れませんでした。` }
            : { kind: 'ok', text: 'QRコードを読み取りました' };
        } else {
          item.qr = { kind: 'ng', text: 'PDCのQRコードが見つかりません。QRが表示された画像を、縮小せずに選んでください。' };
        }
      } catch (e) {
        console.error(e);
        item.qr = { kind: 'ng', text: e.message };
      }
      item.top = Number((guessTextTop(canvas) * 100).toFixed(1));
      if (item === current()) select(item);
      queueOcr(item);
    } catch (e) {
      console.error(e);
      item.busy = false;
      item.qr = { kind: 'ng', text: '画像を開けませんでした' };
      renderStatus(item);
      renderTabs();
    }
  });
}

function addFiles(files) {
  const images = [...files].filter((f) => f.type.startsWith('image/'));
  if (!images.length) return toast('画像ファイルを選んでください');
  const room = MAX_ITEMS - state.items.length;
  if (images.length > room) toast(`画像は${MAX_ITEMS}枚までです。×で消してから追加してください`);
  const added = images.slice(0, room).map((file) => ({
    file, url: URL.createObjectURL(file), formation: null, qrBox: null, text: '',
    top: 60, bottom: 100, busy: true, ocr: '', qr: { kind: '', text: 'QRコードを読み取り中…' },
  }));
  if (!added.length) return;
  state.items.push(...added);
  showTab('read');
  select(added[0]);
  added.forEach(queueQr);
}

// スマホはCtrl+Vが使えないので、ボタンからクリップボードを読む
async function pasteImages() {
  if (!navigator.clipboard?.read) return toast('このブラウザは貼り付けに対応していません。画像を選んでください');
  try {
    const images = [];
    for (const entry of await navigator.clipboard.read()) {
      const type = entry.types.find((t) => t.startsWith('image/'));
      if (type) images.push(await entry.getType(type));
    }
    if (!images.length) return toast('クリップボードに画像がありません');
    addFiles(images);
  } catch (e) {
    console.error(e);
    toast(e.name === 'NotAllowedError' ? '貼り付けが許可されませんでした' : 'クリップボードに画像がありません');
  }
}

/* ---------- 図鑑 ---------- */
const PAGE = 60;
const CATEGORIES = ['季節イベント', 'シリーズ', 'コラボ'];
const selected = new Set();
let attr = null;
let limit = PAGE;

async function renderZukan() {
  const info = $('#zukan-info');
  try {
    const zukan = await loadZukan();
    const { total, items } = search(zukan, $('#query').value, attr, selected, limit);
    info.textContent = total > items.length ? `${total}件中 ${items.length}件を表示` : `${total}件`;
    $('#more').hidden = total <= items.length;
    $('#zukan-list').replaceChildren(...items.map((c) =>
      h('button', { type: 'button', className: 'card', onclick: () => openDetail(c.id, c.awakenings.includes(49) ? 'assist' : 'monster') },
        icon(c, c.id), h('span', {}, h('small', { textContent: `No.${c.id}` }), c.name))));
    renderChips(zukan);
  } catch (e) {
    info.textContent = e.message;
  }
}

// 条件が変わったら先頭から表示し直す
function refresh() {
  limit = PAGE;
  renderZukan();
}

function renderChips(zukan) {
  $('#group-count').textContent = selected.size ? `${selected.size}件選択中` : '';
  $('#chips').replaceChildren(...zukan.groups.filter((g) => selected.has(g.key)).map((g) =>
    h('button', { type: 'button', className: 'chip', ariaLabel: `${g.name}の選択を外す`, onclick: () => { selected.delete(g.key); refresh(); } },
      g.name, h('b', { textContent: '×' }))));
}

async function openGroups() {
  const zukan = await loadZukan().catch(() => null);
  if (!zukan) return toast('図鑑データを読み込めませんでした');
  const query = h('input', { type: 'search', id: 'group-query', placeholder: 'コラボ名で探す', ariaLabel: 'コラボ名で探す', oninput: filterGroups });
  const list = h('div', { id: 'group-list' }, CATEGORIES.map((title, category) =>
    h('fieldset', {}, h('legend', { textContent: title }),
      zukan.groups.filter((g) => g.category === category).map((g) =>
        h('label', {},
          h('input', {
            type: 'checkbox', checked: selected.has(g.key),
            onchange: (e) => { if (e.target.checked) selected.add(g.key); else selected.delete(g.key); refresh(); },
          }),
          h('span', { textContent: g.name }), h('small', { textContent: g.ids.size }))))));
  const footer = h('div', { className: 'group-actions' },
    h('button', { type: 'button', className: 'btn ghost', textContent: 'すべて外す', onclick: () => {
      selected.clear();
      list.querySelectorAll('input').forEach((i) => { i.checked = false; });
      refresh();
    } }),
    h('button', { type: 'button', className: 'btn', textContent: '決定', onclick: back }));
  pushScreen({ title: 'コラボ・イベントを選ぶ', body: h('div', { className: 'group-screen' }, query, list), footer, kind: 'groups' });
}

function filterGroups() {
  const q = normalize($('#group-query').value.trim());
  document.querySelectorAll('#group-list fieldset').forEach((set) => {
    let shown = 0;
    set.querySelectorAll('label').forEach((label) => {
      label.hidden = q && !normalize(label.querySelector('span').textContent).includes(q);
      if (!label.hidden) shown++;
    });
    set.hidden = !shown;
  });
}

/* ---------- 初期化 ---------- */
document.querySelectorAll('input[type="file"]').forEach((input) =>
  input.addEventListener('change', () => { if (input.files.length) addFiles(input.files); input.value = ''; }));
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
  if (files.length) addFiles(files);
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files);
});
$('#paste').addEventListener('click', pasteImages);
$('#copy-text').addEventListener('click', () => copy($('#text').value, 'テキストをコピーしました'));
$('#range-top').addEventListener('input', updateRange);
$('#range-bottom').addEventListener('input', updateRange);
$('#ocr').addEventListener('click', () => { const item = current(); if (item) queueOcr(item); });
$('#text').addEventListener('input', (e) => { const item = current(); if (item) item.text = e.target.value; });
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

let timer;
$('#query').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 200); });
$('#more').addEventListener('click', () => { limit += PAGE; renderZukan(); });
$('#open-groups').addEventListener('click', openGroups);
$('#attr-filter').append(...ATTRS.map((name, i) =>
  h('button', {
    type: 'button', className: `orb d${i}`, ariaLabel: name, title: name, ariaPressed: 'false',
    onclick: (e) => {
      attr = attr === i ? null : i;
      document.querySelectorAll('#attr-filter button').forEach((b) => { b.ariaPressed = String(b === e.currentTarget && attr !== null); });
      refresh();
    },
  })));
loadZukan().catch(() => {});
