// 自检脚本：node scripts/selftest.mjs [port]
const port = process.argv[2] || 3210;
const base = `http://localhost:${port}`;

let failed = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failed++;
};

const meta = await (await fetch(`${base}/api/meta`)).json();
check('meta.updatedAt 存在', !!meta.updatedAt, meta.updatedAt);
check('meta.count > 0', meta.count > 0, `count=${meta.count}`);
check('全部源状态 ok', meta.sources.every((s) => s.status === 'ok'), `${meta.sources.filter((s) => s.status === 'ok').length}/${meta.sources.length}`);

const news = await (await fetch(`${base}/api/news?limit=10`)).json();
check('news 返回条目', news.items.length > 0, `items=${news.items.length}`);
const it = news.items[0];
check('条目字段完整', ['id', 'title', 'link', 'source', 'sourceName', 'lang', 'publishedAt', 'summary', 'tags', 'content', 'hasContent'].every((k) => k in it), Object.keys(it).join(','));
check('至少部分条目带站内全文', news.items.some((x) => typeof x.content === 'string' && x.content.length > 0), `带全文 ${news.items.filter((x) => x.hasContent).length}/${news.items.length}`);
check('全文已做 XSS 清洗', news.items.every((x) => !/<script[\s>]|<[^>]*\son\w+\s*=|<[^>]*\s(href|src)\s*=\s*["']?\s*(javascript|vbscript|data:text\/html)/i.test(x.content || '')), '');
check('按时间倒序', news.items.every((a, i, arr) => i === 0 || new Date(arr[i - 1].publishedAt) >= new Date(a.publishedAt)));
check('tags 为数组', Array.isArray(it.tags), JSON.stringify(it.tags));

const zh = await (await fetch(`${base}/api/news?lang=zh&limit=100`)).json();
check('lang=zh 全部为中文源', zh.items.every((x) => x.lang === 'zh'), `zh=${zh.items.length}`);

const q = await (await fetch(`${base}/api/news?q=openai&limit=20`)).json();
check('q=openai 命中且相关', q.items.length > 0 && q.items.every((x) => /openai/i.test(`${x.title} ${x.summary} ${x.sourceName}`)), `hits=${q.items.length}`);

const tag = await (await fetch(`${base}/api/news?tag=${encodeURIComponent('大模型')}&limit=20`)).json();
check('tag=大模型 全部带该标签', tag.items.every((x) => x.tags.includes('大模型')), `hits=${tag.items.length}`);

const src = await (await fetch(`${base}/api/news?source=huggingface&limit=20`)).json();
check('source 过滤只返回该源', src.items.every((x) => x.source === 'huggingface'), `hits=${src.items.length}`);
check('huggingface 源抓取成功且有数据', meta.sources.some((s) => s.id === 'huggingface' && s.status === 'ok' && (s.count || s.cached || 0) > 0), JSON.stringify(meta.sources.find((s) => s.id === 'huggingface')));

const html = await (await fetch(`${base}/`)).text();
check('首页 HTML 正常', html.includes('AI 新闻聚合') && html.includes('app.js'));
for (const p of ['styles.css', 'app.js', 'data/news.json', 'data/meta.json']) {
  const r = await fetch(`${base}/${p}`);
  check(`静态资源 ${p}`, r.status === 200);
}
const staticNews = await (await fetch(`${base}/data/news.json`)).json();
check('静态 data/news.json 有效', Array.isArray(staticNews.items) && staticNews.items.length > 0 && !!staticNews.updatedAt, `items=${staticNews.items?.length}`);

console.log(failed === 0 ? '\n🎉 全部通过' : `\n⚠️ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
