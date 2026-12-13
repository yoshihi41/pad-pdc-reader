// 進化ツリー: 進化元と変身先のつながりを木にする
export function buildTree(cardId, { list, byId, evo }) {
  const card = byId.get(cardId);
  // 変身後の姿を開いたときは、変身元の系統を表示する
  const origin = !evo[cardId]?.[0]
    ? Object.entries(evo).find(([id, [, , to]]) => to.includes(cardId) && Number(id) < cardId)
    : null;
  const rootId = (origin ? byId.get(Number(origin[0])) : card).root || cardId;
  const family = list.filter((c) => c.root === rootId).map((c) => c.id).sort((a, b) => a - b);
  if (byId.has(rootId) && !family.includes(rootId)) family.unshift(rootId);

  const children = new Map();
  for (const id of family) {
    const base = evo[id]?.[0];
    if (!base) continue;
    if (!children.has(base)) children.set(base, []);
    children.get(base).push(id);
  }

  const seen = new Set();
  const node = (id, kind) => {
    seen.add(id);
    const next = [];
    for (const child of children.get(id) ?? []) {
      if (!seen.has(child)) next.push(node(child, evo[child][1]));
    }
    for (const to of evo[id]?.[2] ?? []) {
      if (!seen.has(to) && byId.has(to)) next.push(node(to, '変身'));
    }
    return { id, kind, children: next };
  };

  const trees = [];
  if (byId.has(rootId)) trees.push(node(rootId, '進化前'));
  // つながりが途切れている形態も落とさない
  for (const id of family) if (!seen.has(id)) trees.push(node(id, evo[id]?.[1] || '別形態'));
  return trees;
}
