// 画像解析: QRコード読み取り / テキスト領域の推定
import { loadEngine, recognize } from './ocr.js';
const ZXING = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/';

const scripts = new Map();
function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => { scripts.delete(src); el.remove(); reject(new Error('読み込みに失敗しました。通信環境を確認してください')); };
      document.head.append(el);
    }));
  }
  return scripts.get(src);
}

export async function toCanvas(file) {
  const bitmap = await createImageBitmap(file);
  // 縦長画像でもブラウザの上限を超えないように縮小
  const scale = Math.min(1, Math.sqrt(12e6 / (bitmap.width * bitmap.height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export async function readQr(canvas, accept) {
  await loadScript(`${ZXING}iife/reader/index.js`);
  window.ZXingWASM.prepareZXingModule({
    overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? `${ZXING}reader/${path}` : prefix + path) },
  });
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const results = await window.ZXingWASM.readBarcodes(data, {
    formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 4,
  });
  const hit = results.find((r) => r.isValid && accept(r.text));
  if (!hit) return null;
  const pts = Object.values(hit.position);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = (Math.max(...xs) - Math.min(...xs)) * 0.08;
  return {
    text: hit.text,
    box: {
      x: Math.min(...xs) - pad, y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2,
    },
  };
}

// PDCの画像は編成の直下に青字の「Created by PDC …」があるので、その下をテキストとする
function findCredit(canvas) {
  const w = 750;
  const h = Math.max(1, Math.round(canvas.height * (w / canvas.width)));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let found = 0;
  let start = -1;
  for (let y = 0; y <= h; y++) {
    let white = 0;
    let blueRight = 0;
    let blueLeft = 0;
    for (let x = 0; y < h && x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 235 && g > 235 && b > 235) white++;
      else if (b - r > 50 && b < 220 && g > 80 && g < 190) {
        if (x > w / 2) blueRight++;
        else if (x < w * 0.35) blueLeft++;
      }
    }
    const hit = white > w * 0.65 && blueRight > 12 && blueLeft === 0;
    if (hit && start < 0) start = y;
    if (!hit && start >= 0) {
      if (y - start >= 9 && y - start <= 34) found = (y + 5) / h;
      start = -1;
    }
  }
  return found;
}

export const guessTextTop = (canvas) => findCredit(canvas) || 0.6;

function crop(canvas, top, bottom, mask) {
  const sy = Math.round(canvas.height * top);
  const sh = Math.max(1, Math.round(canvas.height * bottom) - sy);
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = sh;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
  if (mask) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(mask.x, mask.y - sy, mask.w, mask.h);
  }
  return out;
}

export async function readText(canvas, top, bottom, mask, progress) {
  const engine = await loadEngine(loadScript);
  return recognize(engine, crop(canvas, top, bottom, mask), progress);
}
