# 🤖 AI News Hub —— 全球 AI 新闻聚合网站

自动抓取全球主流媒体、AI 官方博客、大厂研究院的公开新闻（RSS/Atom 订阅源），聚合成一个干净的中文网页，每 15 分钟自动更新一次。

## 功能

- 🌍 20+ 个中英文 AI 新闻源（OpenAI、DeepMind、Google、微软、NVIDIA、Hugging Face、MIT Tech Review、TechCrunch、The Verge、量子位、机器之心、36氪 等）
- 🏷️ 自动关键词打标：大模型 / Agent / 芯片 / 开源 / 机器人 / 融资 / 政策监管 等
- 📖 站内阅读全文：点击卡片直接在站内阅读文章正文（不跳转原站，自动清洗防 XSS）；RSS 只带摘要的条目会自动抓取原文页面补全正文
- 🔍 搜索 + 来源筛选 + 标签筛选 + 中英文切换
- 🌗 深色 / 浅色模式（自动跟随系统，可手动切换）
- 💾 本地 JSON 缓存：重启后立刻有内容，再后台抓取最新
- 🔁 服务端每 15 分钟自动刷新，前端每 60 秒轮询更新

## 运行（本地实时模式）

```bash
cd ai-news-hub
npm install   # 已装好依赖可跳过
npm start     # 启动后访问 http://localhost:3000
```

本地模式下前端直接调用实时 API（`npm start` 启动的 Node 服务每 15 分钟自动抓取）。

## 部署到 GitHub Pages（静态模式）

GitHub Pages 只能托管静态文件，所以采用「Actions 定时抓取 + 提交数据文件」的方案：

1. 把本仓库推送到 GitHub（公开仓库，Pages 免费版要求公开）：
   ```bash
   git init -b main && git add -A && git commit -m "feat: AI news hub"
   gh repo create ai-news-hub --public --source . --push
   gh api -X POST repos/<你的用户名>/ai-news-hub/pages --input - <<< '{"source":{"branch":"main","path":"/"}}'
   ```
2. 仓库里已带 `.github/workflows/fetch-news.yml`：每 15 分钟自动运行 `node scripts/build-static.mjs`，
   把抓取结果写入 `data/news.json` / `data/meta.json` 并提交回 main，Pages 会自动重新部署。
3. 部署完成后访问 `https://<你的用户名>.github.io/ai-news-hub/`。
   静态模式下前端直接读取 `data/news.json`，筛选/搜索全部在浏览器端完成，每 60 秒轮询 `data/meta.json` 检查更新。
4. 也可以手动触发一次抓取：仓库页面 → Actions → Fetch AI news → Run workflow。

本地也可以手动生成静态数据：`npm run build:data`。

开发模式（改代码自动重启）：

```bash
npm run dev
```

启动后跑自检（验证 API、筛选、排序、静态资源）：

```bash
npm test    # 默认检查 http://localhost:3000，可用 node scripts/selftest.mjs 3210 指定端口
```

## 配置（环境变量）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 服务端口 |
| `REFRESH_MINUTES` | `15` | 自动抓取间隔（分钟） |
| `MAX_ITEMS` | `1500` | 保留的最大新闻总数 |
| `PER_SOURCE_ITEMS` | `60` | 每个来源最多保留的新闻数（防止慢更新源被刷屏源挤出） |

## API

- `GET /api/news?q=&source=&tag=&lang=&limit=` —— 新闻列表（q 搜索、source 来源 id、tag 标签、lang 语言、limit 数量上限 500）
- `GET /api/meta` —— 更新时间、各源抓取状态
- `POST /api/refresh` —— 立即触发一次抓取

## 新增新闻源

编辑 `src/config.js` 里的 `SOURCES` 数组，加一条：

```js
{ id: 'my-source', name: '媒体名', lang: 'zh', url: 'https://example.com/feed.xml', site: 'https://example.com' },
```

重启服务即可。没有 RSS 的站点，可以用 [RSSHub](https://rsshub.app) 转成 RSS 后再接入。

## 说明

- 本项目只抓取媒体**官方公开的 RSS/Atom 订阅源**（即网站主动提供给订阅者的公开数据），请求带独立 User-Agent、控制并发、单源失败互不影响。
- 如需抓取无 RSS 的网页，请先确认目标站的 `robots.txt` 与服务条款，自行承担合规责任。
- 新闻内容版权归原作者及原媒体所有，本站仅聚合展示并提供原文跳转。
