// きせかえ(季節・イベント)。見た目はCSS変数で切り替え、飾りは軽い演出レイヤーで出す
import { pushScreen } from './nav.js';

const KEY = 'pdc-theme';
const FX_KEY = 'pdc-theme-fx';

export const THEMES = [
  { id: 'pad', name: 'ノーマル', emoji: '🐉', period: '通年', swatch: 'linear-gradient(#7a3f12, #24130a)', color: '#2a1608' },
  { id: 'xmas', name: 'クリスマス', emoji: '🎄', period: '12/1〜12/25', swatch: 'linear-gradient(#b3202a, #0e2416)', color: '#0e2416',
    greeting: 'メリークリスマス！', deco: ['🎄', '🎁'], fx: ['❄', '❅', '❆', '✦'], size: [12, 22] },
  { id: 'newyear', name: 'お正月', emoji: '🎍', period: '12/26〜1/7', swatch: 'linear-gradient(#c4232f, #2a0a0e)', color: '#2a0a0e',
    greeting: 'あけましておめでとう！', deco: ['🎍', '🌅'], fx: ['✨', '🎊', '🧧', '🪭'], size: [14, 22] },
  { id: 'sakura', name: 'さくら', emoji: '🌸', period: '3/15〜4/15', swatch: 'linear-gradient(#d9769f, #2e1a28)', color: '#2e1a28',
    greeting: 'お花見シーズン！', deco: ['🌸', '🌸'], fx: ['🌸', '🌸', '🌸', '❀'], size: [12, 20] },
  { id: 'summer', name: 'なつ', emoji: '🏖️', period: '7/1〜8/31', swatch: 'linear-gradient(#1aa3c8, #0a2438)', color: '#0a2438',
    greeting: '夏休みイベント開催中！', deco: ['🍉', '🌻'], fx: ['🫧', '🫧', '✨', '🫧'], size: [12, 26], mode: 'rise' },
  { id: 'halloween', name: 'ハロウィン', emoji: '🎃', period: '10/1〜10/31', swatch: 'linear-gradient(#7a3fb3, #1a0e26)', color: '#1a0e26',
    greeting: 'トリック・オア・トリート！', deco: ['🎃', '🦇'], fx: ['🦇', '🎃', '🍬', '👻'], size: [14, 24] },
];

// 月日からおすすめのテーマを決める(おまかせ用)
export function seasonOf(date = new Date()) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const md = m * 100 + d;
  if (md >= 1226 || md <= 107) return 'newyear';
  if (md >= 1201) return 'xmas';
  if (md >= 315 && md <= 415) return 'sakura';
  if (md >= 701 && md <= 831) return 'summer';
  if (md >= 1001 && md <= 1031) return 'halloween';
  return 'pad';
}

const read = (k, fallback) => { try { return localStorage.getItem(k) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても使える */ } };

const root = document.documentElement;
let fxLayer = null;

function paintFx(theme, on) {
  fxLayer?.remove();
  fxLayer = null;
  if (!on || !theme.fx) return;
  fxLayer = document.createElement('div');
  fxLayer.className = `fx${theme.mode === 'rise' ? ' rise' : ''}`;
  fxLayer.setAttribute('aria-hidden', 'true');
  const [lo, hi] = theme.size;
  const count = 22;
  for (let i = 0; i < count; i += 1) {
    const s = document.createElement('span');
    s.textContent = theme.fx[i % theme.fx.length];
    // 見た目がばらけるよう、決まった式で位置・速さ・大きさをずらす
    s.style.left = `${(i * 37) % 100}%`;
    s.style.setProperty('--s', `${lo + ((i * 7) % (hi - lo + 1))}px`);
    s.style.setProperty('--d', `${10 + ((i * 5) % 9)}s`);
    s.style.setProperty('--delay', `${-((i * 13) % 17)}s`);
    s.style.setProperty('--sway', `${((i % 2) ? 1 : -1) * (12 + ((i * 11) % 30))}px`);
    fxLayer.append(s);
  }
  document.body.append(fxLayer);
}

export function currentChoice() { return read(KEY, 'auto'); }
export function effectsOn() { return read(FX_KEY, '1') === '1'; }

export function applyTheme() {
  const choice = currentChoice();
  const id = new URLSearchParams(location.search).get('theme') || (choice === 'auto' ? seasonOf() : choice);
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  if (theme.id === 'pad') delete root.dataset.theme; else root.dataset.theme = theme.id;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.color);
  const greeting = document.getElementById('greeting');
  greeting.hidden = !theme.greeting;
  greeting.textContent = theme.greeting ?? '';
  document.getElementById('deco-l').textContent = theme.deco?.[0] ?? '';
  document.getElementById('deco-r').textContent = theme.deco?.[1] ?? '';
  paintFx(theme, effectsOn());
  return theme;
}

function openThemeScreen() {
  const list = document.createElement('div');
  list.className = 'theme-list';
  const card = (id, name, emoji, desc, swatch) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-card';
    b.dataset.id = id;
    b.innerHTML = '<span class="sw"></span><span><b></b><small></small></span>';
    b.querySelector('.sw').textContent = emoji;
    b.querySelector('.sw').style.background = swatch;
    b.querySelector('b').textContent = name;
    b.querySelector('small').textContent = desc;
    b.onclick = () => { write(KEY, id); applyTheme(); paint(); };
    return b;
  };
  const today = THEMES.find((t) => t.id === seasonOf());
  list.append(card('auto', 'おまかせ（日付で自動）', '🗓️', `今日は「${today.name}」になります`, 'linear-gradient(135deg, #b3202a, #1aa3c8, #d9769f)'),
    ...THEMES.map((t) => card(t.id, t.name, t.emoji, t.period, t.swatch)));
  const fx = document.createElement('label');
  fx.className = 'theme-opt';
  fx.innerHTML = '<input type="checkbox"><span>飾りを動かす（雪・花びらなど）</span>';
  fx.querySelector('input').checked = effectsOn();
  fx.querySelector('input').onchange = (e) => { write(FX_KEY, e.target.checked ? '1' : '0'); applyTheme(); };
  const body = document.createElement('div');
  body.className = 'group-screen';
  body.append(list, fx);
  const paint = () => list.querySelectorAll('.theme-card').forEach((b) => { b.ariaPressed = String(b.dataset.id === currentChoice()); });
  paint();
  const done = document.createElement('div');
  done.className = 'group-actions';
  done.innerHTML = '<button type="button" class="btn">とじる</button>';
  done.querySelector('button').onclick = () => history.back();
  pushScreen({ title: 'きせかえ', body, footer: done, kind: 'theme' });
}

export function initTheme() {
  applyTheme();
  document.getElementById('theme-btn').addEventListener('click', openThemeScreen);
}
