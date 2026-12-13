// PDCのQRコード文字列を解析する
// 形式: "版,チーム数-1]バッジ}メンバー}メンバー…]…" 各項目は 2桁キー(36進) + 値(36進)
const PATTERN = /^\d+,\d+\]/;

export const isPdcString = (s) => PATTERN.test(s.trim());

export function parsePdc(input) {
  const text = input.trim();
  if (!isPdcString(text)) throw new Error('PDCのQRコードではありません');
  const [head, ...teamStrs] = text.split(']');
  const teamCount = Number(head.split(',')[1]) + 1;

  const teams = teamStrs.map((str) => {
    const [, ...members] = str.split('}');
    return members.filter(Boolean).map((m) => {
      const map = new Map(
        m.split(',').filter(Boolean).map((v) => [parseInt(v.slice(0, 2), 36), v.slice(2)]),
      );
      const num = (key) => {
        const n = parseInt(map.get(key) ?? '', 36);
        return Number.isFinite(n) && n > 0 ? n : 0;
      };
      // 潜在覚醒は36進2桁の番号が並ぶ
      const latents = (map.get(2)?.match(/.{2}/g) ?? []).map((v) => parseInt(v, 36));
      return { id: num(0), assist: num(9), position: num(15), level: num(3), latents };
    });
  });

  // 2人協力は、2P側のリーダーが1P側の6枠目に入っている
  if (teamCount === 2 && teams.length === 2) {
    const i = teams[0].findIndex((m) => m.position === 5);
    if (i >= 0) {
      const [leader] = teams[0].splice(i, 1);
      teams[1].unshift({ ...leader, position: 0 });
    }
  }
  teams.forEach((t) => t.sort((a, b) => a.position - b.position));
  return { teamCount, teams };
}

// 同じ図鑑番号は1つにまとめる (並びは最初に出た順)
const unique = (ids) => [...new Set(ids)];

// origin には変身後の番号を変身前に直す関数を渡す
export const assistIds = (formation, origin = (id) => id) =>
  unique(formation.teams.flatMap((t) => t.map((m) => m.assist)).filter(Boolean).map(origin));

// モンスター (本体)。アシストの有無に関係なく全員
export const baseIds = (formation, origin = (id) => id) =>
  unique(formation.teams.flatMap((t) => t.map((m) => m.id)).filter(Boolean).map(origin));

// 読み取れなかったチーム (QRが示すチーム数に足りない、またはメンバーが0体)
export const missingTeams = ({ teamCount, teams }) =>
  Array.from({ length: teamCount }, (_, i) => i).filter((i) => !teams[i]?.some((m) => m.id || m.assist));
