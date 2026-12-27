import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PORT, REFRESH_MINUTES, SOURCES } from './src/config.js';
import { fetchAll } from './src/fetcher.js';
import * as store from './src/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// 本地开发服务器：静态站点文件就在仓库根目录（与 GitHub Pages 部署结构一致）
app.use(express.static(__dirname));

let refreshing = false;

async function refresh() {
  if (refreshing) return store.meta();
  refreshing = true;
  const started = Date.now();
  try {
    console.log(`[refresh] 开始抓取 ${SOURCES.length} 个源 ...`);
    const results = await fetchAll(SOURCES);
    const allItems = results.flatMap((r) => r.items);
    store.merge(allItems);
    store.setSourceStats(
      results.map((r) => ({
        id: r.source.id,
        name: r.source.name,
        lang: r.source.lang,
        status: r.status,
        count: r.count,
        error: r.error || null,
      })),
    );
    const ok = results.filter((r) => r.status === 'ok').length;
    console.log(`[refresh] 完成：${ok}/${results.length} 个源成功，共 ${allItems.length} 条新数据，耗时 ${Date.now() - started}ms`);
    for (const r of results.filter((r) => r.status === 'error')) {
      console.warn(`[refresh] 失败源 ${r.source.id}: ${r.error}`);
    }
    return store.meta();
  } finally {
    refreshing = false;
  }
}

// 新闻列表 API：支持 q / source / tag / lang / limit 查询参数
app.get('/api/news', (req, res) => {
  const { q, source, tag, lang, limit } = req.query;
  res.json({ ...store.meta(), items: store.query({ q, source, tag, lang, limit }) });
});

// 元信息 API：更新时间、各源状态（前端轮询用）
app.get('/api/meta', (_req, res) => res.json(store.meta()));

// 手动触发刷新
app.post('/api/refresh', async (_req, res) => {
  res.json(await refresh());
});

app.listen(PORT, () => {
  console.log(`🤖 AI News Hub 已启动: http://localhost:${PORT}`);
  store.load(); // 先加载本地缓存，页面立刻有内容
  refresh();    // 后台抓取最新数据
  setInterval(refresh, REFRESH_MINUTES * 60 * 1000).unref(); // 定时自动抓取
});
