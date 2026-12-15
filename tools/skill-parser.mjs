// PADDashFormation のスキル解析コードをNodeで動かし、スキルを構造化データにする
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const lines = (text) => text.split('\n');
const pick = (src, from, to) => {
  const start = src.findIndex((l) => l.startsWith(from));
  if (start < 0) throw new Error(`見つかりません: ${from}`);
  let end = start;
  if (to) { end = src.findIndex((l, i) => i > start && l.startsWith(to)); if (end < 0) throw new Error(`見つかりません: ${to}`); end -= 1; }
  else while (!src[end].startsWith('}')) end++;
  return src.slice(start, end + 1).join('\n');
};

export async function createSkillParser(dir, skills) {
  const [universal, parser] = (await Promise.all(['script-universal_function.js', 'script-skill-parser.js']
    .map((f) => readFile(`${dir}/${f}`, 'utf8')))).map(lines);
  const ctx = { console, Skills: skills, Cards: [], merge_skill: false };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext([
    pick(universal, 'class Bin extends Set'),
    pick(universal, 'Array.prototype.distinct'),
    pick(universal, 'Array.prototype.groupBy'),
    pick(universal, 'Number.prototype.keepCounts'),
    'globalThis.Bin = Bin;',
  ].join('\n'), ctx);
  vm.runInContext(`${pick(parser, 'class Attributes', 'function renderSkillEntry')}\nglobalThis.skillParser = skillParser;`, ctx);
  return ctx.skillParser;
}
