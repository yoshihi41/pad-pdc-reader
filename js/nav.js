// 画面の切り替え。モーダルの代わりに、全画面を重ねて「戻る」で前の画面に戻る
// ブラウザ(スマホ)の戻る操作も履歴で受け取る。外側のタップでは閉じない
const stack = [];

const el = (tag, className, ...children) => {
  const e = document.createElement(tag);
  e.className = className;
  e.append(...children.filter(Boolean));
  return e;
};

history.replaceState({ depth: 0 }, '');

function sync() {
  document.body.classList.toggle('has-screen', stack.length > 0);
  stack.forEach((s, i) => { s.el.inert = i < stack.length - 1; });
}

function removeTop() {
  const top = stack.pop();
  top?.el.remove();
  sync();
}

window.addEventListener('popstate', (e) => {
  const depth = e.state?.depth ?? 0;
  while (stack.length > depth) removeTop();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) back(); });

export const back = () => { if (stack.length) history.back(); };
export const topScreen = () => stack.at(-1) ?? null;

// 画面を重ねる。title, body(要素), footer(要素・省略可), kind(同じ種類を見分ける用)
// 返り値の screen.update({title, body, footer}) で中身だけ差し替えられる
export function pushScreen({ title, body, footer, kind = '' }) {
  const bar = el('div', 'screen-bar');
  const backButton = el('button', 'screen-back');
  backButton.type = 'button';
  backButton.textContent = '‹ 戻る';
  backButton.addEventListener('click', back);
  const heading = el('h2', 'screen-title');
  bar.append(backButton, heading);
  const content = el('div', 'screen-body');
  const foot = el('div', 'screen-foot');
  const root = el('div', 'screen', bar, content, foot);
  root.setAttribute('role', 'dialog');
  const screen = {
    el: root, kind, content,
    update({ title: t, body: b, footer: f, keepScroll = false } = {}) {
      if (t !== undefined) { heading.textContent = t; root.ariaLabel = t; }
      if (b !== undefined) content.replaceChildren(b);
      if (f !== undefined) { foot.replaceChildren(...(f ? [f] : [])); foot.hidden = !f; }
      if (!keepScroll) content.scrollTop = 0;
    },
  };
  screen.update({ title, body, footer });
  stack.push(screen);
  history.pushState({ depth: stack.length }, '');
  document.body.append(root);
  sync();
  return screen;
}
