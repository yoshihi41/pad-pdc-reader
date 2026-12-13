import { parsePdc, isPdcString, assistIds } from './pdc.js';
import { toCanvas, readQr, guessTextTop, readText } from './image.js';
import { loadZukan, icon, detail, search, h, ATTRS } from './zukan.js';

const $ = (s) => document.querySelector(s);
const state = { canvas: null, qrBox: null, job: 0, ocrQueue: Promise.resolve() };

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

async function openDetail(id) {
  const zukan = await loadZukan();
  const card = zukan.byId.get(id);
  if (!card) return toast(`No.${id} は図鑑データにありません`);
  const dialog = $('#dialog');
  $('#dialog-body').replaceChildren(detail(card, zukan, openDetail));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

/* ---------- 読み取り ---------- */
async function renderTeams(formation) {
  const zukan = await loadZukan().catch(() => ({ byId: new Map() }));
  const slot = (id, label) => {
    if (!id) return h('span', { className: 'empty', textContent: '—' });
    const card = zukan.byId.get(id);
    return h('button', { type: 'button', className: 'slot', ariaLabel: `${label} ${card?.name ?? ''} No.${id}`, onclick: () => openDetail(id) },
      icon(card, id), h('small', { textContent: id }));
  };
  $('#teams').replaceChildren(...formation.teams.map((team, i) =>
    h('div', { className: 'team' },
      formation.teams.length > 1 && h('h3', { textContent: `マルチ${'ABC'[i] ?? i + 1}` }),
      h('div', { className: 'row' }, h('b', { textContent: 'アシスト' }), team.map((m) => slot(m.assist, 'アシスト'))),
      h('div', { className: 'row' }, h('b', { textContent: 'モンスター' }), team.map((m) => slot(m.id, 'モンスター'))),
    )));
}

function showAssists(formation) {
  const ids = assistIds(formation);
  $('#numbers').value = ids.join(' ');
  $('#numbers-count').textContent = `${ids.length}体`;
  renderTeams(formation);
}

function updateRange() {
  const top = Number($('#range-top').value);
  const bottom = Math.max(top + 1, Number($('#range-bottom').value));
  $('#shade-top').style.height = `${top}%`;
  $('#shade-bottom').style.height = `${100 - bottom}%`;
  return [top / 100, bottom / 100];
}

async function runOcr() {
  const { canvas, qrBox, job } = state;
  if (!canvas) return;
  const [top, bottom] = updateRange();
  const button = $('#ocr');
  const status = $('#ocr-status');
  button.disabled = true;
  status.textContent = '文字を読み取り中…（初回は少し時間がかかります）';
  // OCRは1件ずつ実行する
  state.ocrQueue = state.ocrQueue.then(async () => {
    if (job !== state.job) return;
    try {
      const text = await readText(canvas, top, bottom, qrBox, (p) => {
        if (job === state.job) status.textContent = `文字を読み取り中… ${Math.round(p * 100)}%`;
      });
      if (job !== state.job) return;
      $('#text').value = text;
      $('#text').rows = Math.min(24, Math.max(8, text.split('\n').length + 2));
      status.textContent = text ? '誤字があれば直してからコピーしてください。' : '文字が見つかりません。下の範囲を調整してください。';
    } catch (e) {
      console.error(e);
      if (job === state.job) status.textContent = '文字を読み取れませんでした。通信環境を確認して、もう一度お試しください。';
    } finally {
      if (job === state.job) button.disabled = false;
    }
  });
}

async function handleFile(file) {
  if (!file?.type.startsWith('image/')) return toast('画像ファイルを選んでください');
  const job = ++state.job;
  const status = $('#qr-status');
  status.className = 'status';
  status.textContent = 'QRコードを読み取り中…';
  $('#result').hidden = false;
  $('#numbers').value = '';
  $('#numbers-count').textContent = '';
  $('#text').value = '';
  $('#teams').replaceChildren();
  $('#ocr-status').textContent = '';
  $('#ocr').disabled = true;
  state.canvas = null;
  state.qrBox = null;

  try {
    const canvas = await toCanvas(file);
    if (job !== state.job) return;
    state.canvas = canvas;
    canvas.toBlob((blob) => {
      const img = $('#preview');
      URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
    });

    try {
      const qr = await readQr(canvas, isPdcString);
      if (job !== state.job) return;
      if (qr) {
        state.qrBox = qr.box;
        showAssists(parsePdc(qr.text));
        status.textContent = 'QRコードを読み取りました';
        status.classList.add('ok');
      } else {
        status.textContent = 'PDCのQRコードが見つかりません。QRが表示された画像を、縮小せずに選んでください。';
        status.classList.add('ng');
      }
    } catch (e) {
      console.error(e);
      status.textContent = e.message;
      status.classList.add('ng');
    }

    $('#range-top').value = (guessTextTop(canvas) * 100).toFixed(1);
    $('#range-bottom').value = 100;
    updateRange();
    runOcr();
  } catch (e) {
    console.error(e);
    status.textContent = '画像を開けませんでした';
    status.classList.add('ng');
  }
}

/* ---------- 図鑑 ---------- */
let attr = null;
async function renderZukan() {
  const info = $('#zukan-info');
  try {
    const zukan = await loadZukan();
    const { total, items } = search(zukan, $('#query').value, attr);
    info.textContent = total > items.length ? `${total}件中 ${items.length}件を表示` : `${total}件`;
    $('#zukan-list').replaceChildren(...items.map((c) =>
      h('button', { type: 'button', className: 'card', onclick: () => openDetail(c.id) },
        icon(c, c.id), h('span', {}, h('small', { textContent: `No.${c.id}` }), c.name))));
  } catch (e) {
    info.textContent = e.message;
  }
}

/* ---------- 初期化 ---------- */
$('#file').addEventListener('change', (e) => { handleFile(e.target.files[0]); e.target.value = ''; });
document.addEventListener('paste', (e) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
  if (file) { showTab('read'); handleFile(file); }
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  if (e.dataTransfer?.files[0]) { showTab('read'); handleFile(e.dataTransfer.files[0]); }
});
$('#copy-numbers').addEventListener('click', () => copy($('#numbers').value, '図鑑番号をコピーしました'));
$('#copy-text').addEventListener('click', () => copy($('#text').value, 'テキストをコピーしました'));
$('#range-top').addEventListener('input', updateRange);
$('#range-bottom').addEventListener('input', updateRange);
$('#ocr').addEventListener('click', runOcr);
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
$('#close').addEventListener('click', () => $('#dialog').close());
$('#dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

let timer;
$('#query').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(renderZukan, 200); });
$('#attr-filter').append(...ATTRS.map((name, i) =>
  h('button', {
    type: 'button', className: `orb a${i}`, textContent: name, ariaPressed: 'false',
    onclick: (e) => {
      attr = attr === i ? null : i;
      document.querySelectorAll('#attr-filter button').forEach((b) => { b.ariaPressed = String(b === e.currentTarget && attr !== null); });
      renderZukan();
    },
  })));
loadZukan().catch(() => {});
