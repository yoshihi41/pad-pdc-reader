// パーティーの最大火力 (全ヒットが上限に届いた場合の理論値)
// 上限は重複せず、基本値・潜在覚醒・スキルのうち一番高いものを使う
export const BASE_CAP = 21.47483647; // 億
const LIMIT_BREAK_LEVEL = 111;
// 以下はPDCの潜在覚醒番号
const CAP_LATENT = 41; // ダメージ上限解放 (5倍)
const SUB_CAP_LATENT = 57; // ダメージ上限解放10倍 (副属性のみのキャラ)
// 超限界突破すると上限が2倍になる6枠潜在 (通常版と×2版の番号)
const DOUBLE_LATENTS = new Set([35, 47, 37, 59, 36, 58, 33, 45, 34, 46, 40, 50, 39, 49, 38, 48, 51, 52, 53, 54, 55, 56]);
const TYPE_AWAKENINGS = { 83: 4, 84: 5, 85: 7, 86: 8, 87: 1, 88: 6, 89: 2, 90: 3 };

const hasAttr = (a) => a >= 0 && a <= 4;

// アシスト武器による副属性・タイプの変化を反映する
function profile(member, byId) {
  const card = byId.get(member.id);
  const assist = byId.get(member.assist);
  const attrs = [...card.attrs];
  const types = new Set(card.types);
  if (assist?.awakenings.includes(49)) {
    const change = assist.awakenings.find((a) => a >= 91 && a <= 95);
    if (change) attrs[1] = change - 91;
    for (const a of assist.awakenings) if (TYPE_AWAKENINGS[a]) types.add(TYPE_AWAKENINGS[a]);
  }
  return { card, attrs, types };
}

function latentCap(member, attrs, index) {
  if (member.level < LIMIT_BREAK_LEVEL) return null;
  if (member.latents.includes(SUB_CAP_LATENT) && index > 0 && !hasAttr(attrs[0])) {
    return { cap: BASE_CAP * 10, source: '上限解放10倍' };
  }
  if (member.latents.includes(CAP_LATENT)) return { cap: BASE_CAP * 5, source: '上限解放5倍' };
  if (member.latents.some((l) => DOUBLE_LATENTS.has(l))) return { cap: BASE_CAP * 2, source: '6枠潜在2倍' };
  return null;
}

// party: 位置(0=リーダー, 1〜4=サブ, 5=助っ人)をキーにした6枠の配列
function slotsFor(effect, caster) {
  const [, kind, flags] = effect;
  if (kind === 0) return [caster];
  const out = [];
  if (kind === 1) {
    if (flags & 1) out.push(caster);
    if (flags & 2) out.push(0);
    if (flags & 4) out.push(5);
    if (flags & 8) out.push(1, 2, 3, 4);
  } else {
    if (flags & 1) out.push(caster + 1);
    if (flags & 2) out.push(caster - 1);
    if (flags & 4) out.push(caster);
  }
  return out;
}

// マルチ(2人)は相手のリーダーが6枠目に入る
export function partyOf(formation, teamIndex) {
  const party = Array(6).fill(null);
  for (const m of formation.teams[teamIndex]) party[m.position] = m;
  if (formation.teamCount === 2) {
    const partner = formation.teams[1 - teamIndex]?.find((m) => m.position === 0);
    if (partner) party[5] = partner;
  }
  return party;
}

export function teamPower(party, { byId, caps }) {
  const members = party.map((m) => (m && byId.has(m.id) ? { member: m, ...profile(m, byId) } : null));

  // 各キャラのスキル + アシストのスキル
  const effects = members.flatMap((caster, position) => {
    if (!caster) return [];
    return [caster.member.id, caster.member.assist].filter(Boolean).flatMap((cardId) =>
      (caps[cardId] ?? []).map((effect) => ({ effect, position, name: byId.get(cardId)?.name ?? '' })));
  });

  const rows = members.flatMap((target, position) => {
    if (!target) return [];
    const hits = target.attrs.flatMap((attr, index) => {
      if (!hasAttr(attr)) return [];
      let passive = { cap: BASE_CAP, source: '基本上限' };
      const latent = latentCap(target.member, target.attrs, index);
      if (latent && latent.cap > passive.cap) passive = latent;
      let best = passive;
      for (const { effect, position: caster, name } of effects) {
        const [cap, kind, attrFlags, typeFlags] = effect;
        const covers = kind === 3
          ? Boolean(attrFlags & (1 << attr)) || [...target.types].some((t) => typeFlags & (1 << t))
          : slotsFor(effect, caster).includes(position);
        if (covers && cap > best.cap) best = { cap, source: `${name}のスキル` };
      }
      return [{ attr, passive: passive.cap, cap: best.cap, source: best.source }];
    });
    return [{ id: target.member.id, position, hits }];
  });

  const sum = (key) => rows.reduce((t, r) => t + r.hits.reduce((s, h) => s + h[key], 0), 0);
  return { rows, total: sum('cap'), passive: sum('passive') };
}

export function formatOku(value) {
  const oku = Math.floor(value);
  const cho = Math.floor(oku / 10000);
  if (!cho) return `${oku.toLocaleString('ja-JP')}億`;
  const rest = oku % 10000;
  return `${cho.toLocaleString('ja-JP')}兆${rest ? `${rest}億` : ''}`;
}
