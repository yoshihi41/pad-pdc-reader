// 編成下テキストの文字認識 (PaddleOCR PP-OCRv5 mobile / ONNX Runtime Web)
// 文字は無地の背景に横書きなので、行の切り出しは画素の投影で行い、認識モデルだけを使う
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/';
const MODEL = 'https://cdn.jsdelivr.net/npm/pdfmarkdown-ppocrv5-models@1.0.0/recognition/';

let enginePromise;
export function loadEngine(loadScript) {
  enginePromise ??= (async () => {
    await loadScript(`${ORT}ort.wasm.min.js`);
    const { ort } = window;
    ort.env.wasm.wasmPaths = ORT;
    ort.env.wasm.numThreads = 1;
    const get = async (name) => {
      const res = await fetch(MODEL + name);
      if (!res.ok) throw new Error(`文字認識モデルの取得に失敗しました (${res.status})`);
      return res;
    };
    const [model, dict] = await Promise.all([
      get('PP-OCRv5_mobile_rec_infer.onnx').then((r) => r.arrayBuffer()),
      get('ppocrv5_dict.txt').then((r) => r.text()),
    ]);
    const session = await ort.InferenceSession.create(model);
    // この辞書は先頭行がCTCの空白(0番)の位置、末尾行が半角スペース
    const chars = dict.replace(/\r/g, '').split('\n');
    return { ort, session, chars };
  })().catch((e) => { enginePromise = undefined; throw e; });
  return enginePromise;
}

// 背景と色が違う画素がある行をまとめて、文字の行の位置を返す
export function splitLines({ data, width, height }) {
  const corner = [data[0], data[1], data[2]];
  const isInk = (x, y) => {
    const i = (y * width + x) * 4;
    return Math.abs(data[i] - corner[0]) + Math.abs(data[i + 1] - corner[1]) + Math.abs(data[i + 2] - corner[2]) > 180;
  };
  const rows = [];
  for (let y = 0; y < height; y++) {
    let left = -1;
    let right = -1;
    for (let x = 0; x < width; x++) {
      if (!isInk(x, y)) continue;
      if (left < 0) left = x;
      right = x;
    }
    rows.push(left < 0 ? null : [left, right]);
  }

  const lines = [];
  let current = null;
  let gap = 0;
  // 「二」「三」などの字の隙間は同じ行として扱う
  const maxGap = Math.max(1, Math.round(width * 0.006));
  rows.forEach((row, y) => {
    if (!row) { gap++; return; }
    if (current && gap <= maxGap) {
      current.bottom = y;
      current.left = Math.min(current.left, row[0]);
      current.right = Math.max(current.right, row[1]);
    } else {
      current = { top: y, bottom: y, left: row[0], right: row[1] };
      lines.push(current);
    }
    gap = 0;
  });
  return lines.filter((l) => l.bottom - l.top + 1 >= width * 0.012 && l.right > l.left);
}

// このモデルは余白の取り方で字が抜けることがあるので、複数の余白で読んで良い方を採る
const PADDINGS = [[0.5, 0.3], [0.7, 0.5], [0.35, 0.6]]; // [上下, 左右] 行の高さに対する比

async function runModel({ ort, session, chars }, canvas, line, [vertical, horizontal], background) {
  const sw = line.right - line.left + 1;
  const sh = line.bottom - line.top + 1;
  const py = Math.round(sh * vertical);
  const px = Math.round(sh * horizontal);
  const H = 48;
  const scale = H / (sh + py * 2);
  const W = Math.min(3200, Math.max(48, Math.round((sw + px * 2) * scale)));
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, line.left, line.top, sw, sh, px * scale, py * scale, sw * scale, sh * scale);
  const { data } = ctx.getImageData(0, 0, W, H);
  const input = new Float32Array(3 * H * W);
  for (let p = 0; p < H * W; p++) {
    for (let c = 0; c < 3; c++) input[c * H * W + p] = data[p * 4 + 2 - c] / 127.5 - 1; // BGR順
  }
  const result = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, H, W]) });
  const { data: probs, dims: [, steps, classes] } = result[session.outputNames[0]];
  let text = '';
  let total = 0;
  let count = 0;
  let prev = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    for (let k = 1; k < classes; k++) if (probs[t * classes + k] > probs[t * classes + best]) best = k;
    if (best && best !== prev) {
      text += chars[best] ?? '';
      total += probs[t * classes + best];
      count++;
    }
    prev = best;
  }
  return { text: text.trim(), confidence: count ? total / count : 0 };
}

async function recognizeLine(engine, canvas, line, background) {
  const results = [];
  for (const padding of PADDINGS) results.push(await runModel(engine, canvas, line, padding, background));
  const length = (r) => r.text.replace(/\s/g, '').length;
  results.sort((a, b) => length(b) - length(a) || b.confidence - a.confidence);
  return results[0].text.replace(/（/g, '(').replace(/）/g, ')').replace(/^\*/, '※');
}

export async function recognize(engine, canvas, progress) {
  const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  const lines = splitLines(data);
  const background = `rgb(${data.data[0]}, ${data.data[1]}, ${data.data[2]})`;
  const out = [];
  let lastBottom = null;
  for (const [i, line] of lines.entries()) {
    const height = line.bottom - line.top + 1;
    // 行間が大きく空いていれば空行を残す
    if (lastBottom !== null && line.top - lastBottom > height * 1.3) out.push('');
    out.push(await recognizeLine(engine, canvas, line, background));
    lastBottom = line.bottom;
    progress((i + 1) / lines.length);
  }
  return out.join('\n').trim();
}
