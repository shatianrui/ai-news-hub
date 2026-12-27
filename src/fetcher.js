import crypto from 'node:crypto';
import Parser from 'rss-parser';
import { XMLParser } from 'fast-xml-parser';

const parser = new Parser({
  timeout: 15000,
  headers: {
    // 清晰标识自己的抓取器身份，便于站点管理员识别
    'User-Agent': 'AI-News-Hub/1.0 (personal RSS aggregator; contact: local-user)',
    'Accept': 'application/rss+xml, application/atom+xml, application/rdf+xml, application/xml;q=0.9, text/xml;q=0.8, */*',
  },
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail'],
      ['itunes:image', 'itunesImage'],
      ['dc:date', 'dcDate'],
    ],
  },
});

/** 去掉 HTML 标签并解码常见实体，压缩空白 */
export function stripHtml(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

/** 单条新闻保留的站内全文上限（字符数），避免 data 文件过大 */
export const MAX_CONTENT_CHARS = 150000;

/**
 * 清洗文章正文 HTML，防止 XSS：
 * 移除危险标签、on* 事件属性、javascript:/data:text/html 协议的链接。
 * 超长时在最后一个完整段落处截断，避免切断标签中间。
 */
export function sanitizeContentHtml(html = '') {
  let s = String(html)
    .replace(/<(script|style|iframe|object|embed|form|link|meta|base|svg|math)[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(script|style|iframe|object|embed|form|link|meta|base|svg|math)[^>]*\/?>/gi, ' ')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ' ')
    .replace(/(href|src|xlink:href)\s*=\s*(["']?)\s*(?:javascript|vbscript|data:text\/html)[^"'\s>]*/gi, '$1=$2#');
  if (s.length > MAX_CONTENT_CHARS) {
    const cut = s.lastIndexOf('</p>', MAX_CONTENT_CHARS);
    s = cut > MAX_CONTENT_CHARS * 0.5 ? s.slice(0, cut + 4) : s.slice(0, MAX_CONTENT_CHARS);
  }
  return s;
}

/** 从 RSS 各种扩展字段里尽量找一张配图 */
function pickImage(item) {
  const enc = item.enclosure;
  if (enc && enc.url && (!enc.type || enc.type.startsWith('image/'))) return enc.url;
  const mc = item.mediaContent || item['media:content'];
  if (Array.isArray(mc) && mc[0]) return mc[0].$?.url || mc[0].url || null;
  if (mc && !Array.isArray(mc) && (mc.$?.url || mc.url)) return mc.$?.url || mc.url;
  const mt = item.mediaThumbnail || item['media:thumbnail'];
  if (mt && (mt.$?.url || mt.url)) return mt.$?.url || mt.url;
  const it = item.itunesImage;
  if (typeof it === 'string' && it) return it;
  if (it && it.href) return it.href;
  const html = item['content:encoded'] || item.content || '';
  const m = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function parseDate(item, fallbackISO) {
  const raw = item.isoDate || item.pubDate || item.published || item.updated || item.dcDate || null;
  const d = raw ? new Date(raw) : null;
  if (d && !Number.isNaN(d.getTime())) return d.toISOString();
  return fallbackISO;
}

export function hashId(s) {
  return crypto.createHash('md5').update(String(s)).digest('hex').slice(0, 16);
}

/** 关键词规则，自动给新闻打标签（中英双语） */
const TAG_RULES = [
  ['大模型',   /大模型|LLM|GPT|Claude|Gemini|Qwen|通义千问|文心一言|豆包|DeepSeek|Llama|Mistral|Grok|o1|o3|Sonnet|Haiku/i],
  ['Agent',    /agent|智能体/i],
  ['开源',     /开源|open[\s-]?source/i],
  ['芯片',     /芯片|GPU|TPU|英伟达|NVIDIA|AMD|华为|昇腾|寒武纪|燧原|半导体|Blackwell|H100|B200/i],
  ['机器人',   /机器人|robot|具身智能/i],
  ['生成式AI', /Sora|Midjourney|Stable Diffusion|视频生成|图像生成|文生图|文生视频|AIGC|生成式/i],
  ['融资并购', /融资|投资|估值|funding|raised|acquisition|收购|IPO|并购/i],
  ['政策监管', /监管|法规|政策|法案|伦理|安全|监管机构|备案|生成式人工智能|EU AI Act|白宫|工信部/i],
  ['研究论文', /论文|paper|arxiv|研究报告|Nature|Science|顶刊|突破/i],
  ['产品发布', /发布|上线|推出|launch|release|正式版|公测|内测/i],
];

export function tagItem(title, summary) {
  const text = `${title} ${summary}`;
  return TAG_RULES.filter(([, re]) => re.test(text)).map(([tag]) => tag);
}

/**
 * 清洗“脏” XML：有些源会在 feed 里嵌入 <script> 或裸 &，导致严格解析失败。
 * 先保护 CDATA，再移除 script/style 块，最后把裸 & 转义成 &amp;。
 */
export function sanitizeXml(xml) {
  const cdatas = [];
  let s = String(xml).replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, (m) => {
    cdatas.push(m);
    return `\u0000CDATA${cdatas.length - 1}\u0000`;
  });
  s = s
    .replace(/<script[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  return s.replace(/\u0000CDATA(\d+)\u0000/g, (_, i) => cdatas[Number(i)]);
}

// 宽松解析器：不做 XML 校验，尽力解析（兜底处理嵌套 HTML/脏数据的 feed）
const lenientParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '$',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  alwaysCreateTextNode: true,
});

const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const textOf = (x) => {
  if (x == null) return '';
  if (typeof x === 'object') return String(x['#text'] ?? '');
  return String(x);
};

/** 把宽松解析结果转换成 rss-parser 风格的 item 列表 */
function lenientToItems(doc) {
  const toItem = (it) => ({
    title: textOf(it.title),
    link: textOf(it.link) || textOf(it.guid),
    pubDate: textOf(it.pubDate),
    description: textOf(it.description),
    'content:encoded': textOf(it['content:encoded']),
    enclosure: it.enclosure ? { url: it.enclosure.$?.url, type: it.enclosure.$?.type } : undefined,
    'media:content': arr(it['media:content']).map((m) => ({ $: { url: m.$?.url } })),
    'media:thumbnail': it['media:thumbnail'] ? { $: { url: it['media:thumbnail'].$?.url } } : undefined,
  });
  if (doc?.rss?.channel) return arr(doc.rss.channel.item).map(toItem);
  if (doc?.['rdf:RDF']?.channel) return arr(doc['rdf:RDF'].channel.item).map(toItem);
  if (doc?.feed) {
    return arr(doc.feed.entry).map((en) => {
      const links = arr(en.link);
      const alt = links.find((l) => !l.$?.rel || l.$?.rel === 'alternate') || links[0];
      const updated = textOf(en.updated) || textOf(en.published);
      return {
        title: textOf(en.title),
        link: alt?.$?.href || '',
        published: textOf(en.published),
        updated,
        isoDate: updated,
        summary: textOf(en.summary),
        content: textOf(en.content),
      };
    });
  }
  throw new Error('无法识别的 feed 结构');
}

async function fetchRaw(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'AI-News-Hub/1.0 (personal RSS aggregator; contact: local-user)',
      'Accept': 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** 原文页补抓的并发数 */
const ARTICLE_FETCH_CONCURRENCY = 8;
/** 单篇原文页抓取超时 */
const ARTICLE_FETCH_TIMEOUT = 8000;

/** 抓取原文页面 HTML */
async function fetchArticlePage(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'AI-News-Hub/1.0 (personal RSS aggregator; contact: local-user)',
      'Accept': 'text/html, application/xhtml+xml;q=0.9, */*',
    },
    signal: AbortSignal.timeout(ARTICLE_FETCH_TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** 从原文页面中启发式提取正文容器 HTML；容器都不匹配时，回退到按段落密度拼接正文 */
export function extractMainHtml(html) {
  const patterns = [
    /<article[\s\S]*?<\/article>/i,
    /<div[^>]+class=["'][^"']*(?:article-content|post-content|entry-content|content-body|post-body|article-body|story-body|article__content|post__content|main-content|entry|post|content|body-text|story)[^"']*["'][^>]*>[\s\S]*?<\/div>/i,
    /<main[\s\S]*?<\/main>/i,
    /<body[\s\S]*?<\/body>/i,
  ];
  for (const re of patterns) {
    const m = String(html).match(re);
    if (m && stripHtml(m[0]).length > 300) return m[0];
  }
  // 回退：收集所有长度足够的 <p> 段落，拼成纯正文
  const paras = [...String(html).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => m[1])
    .filter((p) => stripHtml(p).length > 40);
  if (paras.length >= 2) return paras.map((p) => `<p>${p}</p>`).join('');
  return '';
}

/** 抓取并规范化单个源：严格解析 → 清洗后解析 → 宽松解析，失败时抛错由调用方捕获 */
export async function fetchSource(source, fallbackISO) {
  let rawItems;
  try {
    const feed = await parser.parseURL(source.url);
    rawItems = feed.items || [];
  } catch {
    const raw = await fetchRaw(source.url);
    try {
      const feed = await parser.parseString(sanitizeXml(raw));
      rawItems = feed.items || [];
    } catch {
      rawItems = lenientToItems(lenientParser.parse(raw));
    }
  }
  const items = rawItems
    .map((it) => {
      const title = stripHtml(it.title || '').trim();
      const link = String(it.link || '').trim();
      const contentHtml = it['content:encoded'] || it.content || it.summary || it.description || '';
      const summary = truncate(stripHtml(contentHtml), 280);
      const content = sanitizeContentHtml(contentHtml);
      return {
        id: hashId(link || title),
        title: title || '(无标题)',
        link: link || source.site,
        source: source.id,
        sourceName: source.name,
        lang: source.lang,
        publishedAt: parseDate(it, fallbackISO),
        summary,
        content,
        hasContent: stripHtml(content).length > 280,
        image: pickImage(it),
        tags: tagItem(title, summary),
      };
    })
    .filter((it) => it.title && it.title !== '(无标题)')
    // 每个源最多取最新 40 条，避免单个源（如带完整档案的 feed）刷屏
    .slice(0, 40);
  // RSS 未提供全文（或全文被截断）的条目，抓取原文页面补全正文（并发池控制节奏）
  const needFetch = items.filter((it) => !it.hasContent || it.content.length >= MAX_CONTENT_CHARS - 200);
  const queue = [...needFetch];
  await Promise.all(
    Array.from({ length: Math.min(ARTICLE_FETCH_CONCURRENCY, queue.length) }, async () => {
      while (queue.length) {
        const it = queue.shift();
        try {
          const html = await withHardTimeout(fetchArticlePage(it.link), ARTICLE_FETCH_TIMEOUT + 2000, it.id);
          const main = sanitizeContentHtml(extractMainHtml(html));
          const mainLen = stripHtml(main).length;
          if (mainLen > 300 && mainLen > stripHtml(it.content).length) {
            it.content = main;
            it.hasContent = mainLen > 280;
          }
        } catch { /* 原文页抓取失败则保留 RSS 摘要 */ }
      }
    }),
  );
  return { source, items, status: 'ok', count: items.length };
}

/** 单源硬超时，保证任何情况下单个源都不会卡死整体抓取 */
function withHardTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`抓取超时（${label}，${ms / 1000}s）`)), ms).unref?.()),
  ]);
}

/** 并发抓取全部源（限制并发数，单源失败/超时不影响其他源） */
export async function fetchAll(sources) {
  const results = [];
  const queue = [...sources];
  const workerCount = Math.min(6, queue.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (queue.length) {
        const source = queue.shift();
        const fallbackISO = new Date().toISOString();
        try {
          const r = await withHardTimeout(fetchSource(source, fallbackISO), 120000, source.id);
          results.push({ ...r, error: null });
        } catch (e) {
          results.push({
            source,
            items: [],
            status: 'error',
            count: 0,
            error: String(e?.message || e).slice(0, 200),
          });
        }
      }
    }),
  );
  return results;
}
