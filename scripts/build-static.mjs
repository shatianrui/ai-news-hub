/**
 * 静态数据构建脚本（GitHub Actions 定时运行，也可本地手动跑）：
 * 抓取全部 RSS 源 -> 与已有 data/news.json 合并去重 -> 写出 data/news.json + data/meta.json
 * 产物会被提交到仓库，由 GitHub Pages 直接托管。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, MAX_ITEMS } from '../src/config.js';
import { fetchAll } from '../src/fetcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const NEWS_FILE = path.join(DATA_DIR, 'news.json');
const META_FILE = path.join(DATA_DIR, 'meta.json');

function loadExistingItems() {
  try {
    const raw = JSON.parse(fs.readFileSync(NEWS_FILE, 'utf8'));
    return Array.isArray(raw.items) ? raw.items : [];
  } catch {
    return [];
  }
}

async function main() {
  const existing = loadExistingItems();
  const results = await fetchAll(SOURCES);

  const byId = new Map(existing.map((it) => [it.id, it]));
  let added = 0;
  for (const r of results) {
    for (const it of r.items) {
      const old = byId.get(it.id);
      if (!old) added++;
      if (!old || new Date(it.publishedAt) >= new Date(old.publishedAt)) byId.set(it.id, it);
    }
  }
  const items = [...byId.values()]
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
    .slice(0, MAX_ITEMS);
  const updatedAt = new Date().toISOString();
  const sources = results.map((r) => ({
    id: r.source.id,
    name: r.source.name,
    lang: r.source.lang,
    status: r.status,
    count: r.count,
    error: r.error || null,
  }));

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(NEWS_FILE, JSON.stringify({ updatedAt, count: items.length, sources, items }));
  fs.writeFileSync(META_FILE, JSON.stringify({ updatedAt, count: items.length, sources }));

  const ok = results.filter((r) => r.status === 'ok').length;
  console.log(`[build-static] ${ok}/${results.length} 个源成功，新增 ${added} 条，共 ${items.length} 条 -> data/news.json`);
  for (const r of results.filter((r) => r.status === 'error')) {
    console.warn(`[build-static] 失败源 ${r.source.id}: ${r.error}`);
  }
}

main()
  .then(() => {
    // 个别源的残留连接可能阻止事件循环退出，抓取完成后主动退出
    process.exit(0);
  })
  .catch((e) => {
    console.error('[build-static] 失败:', e);
    process.exit(1);
  });
