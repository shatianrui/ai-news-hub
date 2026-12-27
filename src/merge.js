/**
 * 合并新闻列表：按 id 去重（保留更新版本），按时间倒序，
 * 每个源最多保留 perSource 条（保证慢更新源不会被刷屏源挤出），
 * 全局最多保留 maxItems 条。
 */
export function mergeItems(existing, incoming, { maxItems = 1500, perSource = 60 } = {}) {
  const byId = new Map(existing.map((it) => [it.id, it]));
  for (const it of incoming) {
    const old = byId.get(it.id);
    if (!old || new Date(it.publishedAt) >= new Date(old.publishedAt)) byId.set(it.id, it);
  }
  const sorted = [...byId.values()].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const perSourceCount = {};
  const kept = [];
  for (const it of sorted) {
    perSourceCount[it.source] = (perSourceCount[it.source] || 0) + 1;
    if (perSourceCount[it.source] <= perSource) kept.push(it);
  }
  return kept.slice(0, maxItems);
}
