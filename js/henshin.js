// ゲーム内の図鑑は変身前しか表示できないので、変身後の番号は変身前に置き換える
// evo は { ID: [進化元ID, 進化の種類, 変身先IDの配列] }
export function originResolver(evo = {}) {
  const sources = new Map(); // 変身先 -> 変身元
  const evolvable = new Set(); // 進化先があるキャラ
  for (const [key, [base, , targets]] of Object.entries(evo)) {
    if (base) evolvable.add(base);
    for (const to of targets) {
      if (!sources.has(to)) sources.set(to, []);
      sources.get(to).push(Number(key));
    }
  }
  // 変身でしかなれない姿。進化できるキャラは単体で入手できるので置き換えない
  const transformedOnly = (id) => sources.has(id) && !evolvable.has(id);

  return (id) => {
    if (!transformedOnly(id)) return id;
    const seen = new Set([id]);
    const queue = [id];
    const origins = [];
    while (queue.length) {
      for (const from of sources.get(queue.shift())) {
        if (seen.has(from)) continue;
        seen.add(from);
        if (transformedOnly(from)) queue.push(from);
        else origins.push(from);
      }
    }
    // 互いに変身し合うだけの組は、番号が一番小さい姿にする
    return Math.min(...(origins.length ? origins : seen));
  };
}
