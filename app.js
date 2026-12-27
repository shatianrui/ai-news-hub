const $ = (s) => document.querySelector(s);
const PAGE_SIZE = 24;
// 本地开发（npm start）走实时 API；GitHub Pages 等静态托管走 data/news.json
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

const state = {
  q: '',
  source: '',
  tag: '',
  lang: '',
  shown: PAGE_SIZE,
  all: [],      // 全量新闻
  items: [],    // 过滤后
  updatedAt: null,
  sources: [],
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

async function fetchJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
}

function timeAgo(iso) {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' });
}

function deriveSources(items) {
  const map = new Map();
  for (const it of items) {
    if (!map.has(it.source)) map.set(it.source, { id: it.source, name: it.sourceName, lang: it.lang, status: 'ok', count: 0 });
    map.get(it.source).count++;
  }
  return [...map.values()];
}

async function loadDataset() {
  setStatus('加载中…');
  let data = null;
  if (isLocal) {
    try { data = await fetchJSON('/api/news?limit=500'); } catch { /* 回退到静态文件 */ }
  }
  if (!data) data = await fetchJSON('data/news.json', { cache: 'no-store' });
  state.all = data.items || [];
  state.updatedAt = data.updatedAt || null;
  state.sources = data.sources?.length ? data.sources : deriveSources(state.all);
  applyFilters();
  renderMeta();
  renderFooter();
  setStatus(`${state.items.length} 条新闻${state.updatedAt ? ' · 更新于 ' + new Date(state.updatedAt).toLocaleString('zh-CN') : ''}`);
}

function applyFilters() {
  const needle = state.q.trim().toLowerCase();
  state.items = state.all.filter((it) => {
    if (state.source && it.source !== state.source) return false;
    if (state.lang && it.lang !== state.lang) return false;
    if (state.tag && !(it.tags || []).includes(state.tag)) return false;
    if (needle) {
      const hay = `${it.title} ${it.summary} ${it.sourceName}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  renderSourceOptions();
  renderTagBar();
  renderCards();
}

function setStatus(text, isErr = false) {
  const el = $('#status');
  el.innerHTML = isErr ? `<span class="err">${esc(text)}</span>` : esc(text);
}

function renderMeta() {
  $('#updatedAt').textContent = state.updatedAt ? '🕒 ' + timeAgo(state.updatedAt) : '';
}

function renderSourceOptions() {
  const sel = $('#sourceSelect');
  const counts = {};
  for (const it of state.all) counts[it.source] = (counts[it.source] || 0) + 1;
  sel.innerHTML = '<option value="">全部来源</option>' + state.sources
    .map((s) => `<option value="${esc(s.id)}" ${s.id === state.source ? 'selected' : ''}>${esc(s.name)} (${counts[s.id] || 0})</option>`)
    .join('');
}

function renderTagBar() {
  const counts = {};
  for (const it of state.items) for (const t of it.tags || []) counts[t] = (counts[t] || 0) + 1;
  const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 12);
  const bar = $('#tagBar');
  bar.innerHTML = `<button class="tag ${state.tag === '' ? 'active' : ''}" data-tag="">全部</button>` +
    tags.map((t) => `<button class="tag ${state.tag === t ? 'active' : ''}" data-tag="${esc(t)}">${esc(t)} ${counts[t]}</button>`).join('');
  bar.querySelectorAll('.tag').forEach((b) => b.addEventListener('click', () => {
    state.tag = b.dataset.tag;
    state.shown = PAGE_SIZE;
    applyFilters();
  }));
}

function cardHTML(it) {
  const tags = (it.tags || []).map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('');
  const img = it.image
    ? `<img class="card-img" loading="lazy" src="${esc(it.image)}" alt="" onerror="this.style.display='none'">`
    : '';
  const readLabel = it.hasContent ? '站内阅读 →' : '阅读原文 →';
  return `<article class="card" data-id="${esc(it.id)}" tabindex="0">
    ${img}
    <div class="card-body">
      <div class="card-meta">
        <span class="badge">${esc(it.sourceName)}</span>
        <span class="badge lang-en">${it.lang === 'zh' ? '中文' : 'EN'}</span>
        <span>${esc(timeAgo(it.publishedAt))}</span>
      </div>
      <h3 class="card-title"><a href="${esc(it.link)}" target="_blank" rel="noopener noreferrer" data-open="${esc(it.id)}">${esc(it.title)}</a></h3>
      ${it.summary ? `<p class="card-summary">${esc(it.summary)}</p>` : ''}
      <div class="card-foot">
        <div class="card-tags">${tags}</div>
        <a class="read-more" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">${readLabel}</a>
      </div>
    </div>
  </article>`;
}

function renderCards() {
  const grid = $('#grid');
  const visible = state.items.slice(0, state.shown);
  grid.innerHTML = visible.length
    ? visible.map(cardHTML).join('')
    : '<div class="empty">没有匹配的新闻，换个关键词或筛选条件试试 🤔</div>';
  $('#loadMore').classList.toggle('hidden', state.shown >= state.items.length);
}

// —— 站内阅读器 ——
/** 前端二次清洗：抓取端已清洗，这里再用 DOM 移除危险节点/属性，确保渲染安全 */
function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,form,link,meta,base,svg,math').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const val = String(attr.value).trim().toLowerCase().replace(/\s/g, '');
      if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

function openReader(id) {
  const it = state.all.find((x) => x.id === id);
  if (!it) return;
  $('#readerSource').textContent = it.sourceName;
  $('#readerLang').textContent = it.lang === 'zh' ? '中文' : 'EN';
  $('#readerTime').textContent = timeAgo(it.publishedAt);
  $('#readerTitle').textContent = it.title;
  $('#readerTags').innerHTML = (it.tags || []).map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('');
  $('#readerContent').innerHTML = it.content
    ? sanitizeHtml(it.content)
    : `<p>${esc(it.summary || '该来源未提供全文，请前往原文阅读。')}</p>`;
  $('#readerLink').href = it.link;
  $('#reader').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  $('.reader-scroll').scrollTop = 0;
}

function closeReader() {
  $('#reader').classList.add('hidden');
  document.body.style.overflow = '';
}

function renderFooter() {
  $('#sourceList').innerHTML = '来源：' + state.sources
    .map((s) => `<span class="${s.status === 'ok' ? 'dot-ok' : 'dot-err'}" title="${s.status === 'ok' ? (s.count || 0) + ' 条' : esc(s.error || '抓取失败')}">${esc(s.name)}</span>`)
    .join('');
}

// —— 事件绑定 ——
let searchTimer = null;
$('#search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = e.target.value;
    state.shown = PAGE_SIZE;
    applyFilters();
  }, 300);
});
$('#sourceSelect').addEventListener('change', (e) => {
  state.source = e.target.value;
  state.shown = PAGE_SIZE;
  applyFilters();
});
$('#langSeg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  $('#langSeg').querySelectorAll('button').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  state.lang = b.dataset.lang;
  state.shown = PAGE_SIZE;
  applyFilters();
}));
$('#loadMore').addEventListener('click', () => {
  state.shown += PAGE_SIZE;
  renderCards();
});
// 点击卡片（标题或卡片空白处）：有全文则站内打开阅读器；否则跳转原文
$('#grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  if (e.target.closest('.read-more')) return; // “阅读原文”保持新标签页打开
  const id = e.target.closest('[data-open]')?.dataset.open || card.dataset.id;
  const it = state.all.find((x) => x.id === id);
  if (!it) return;
  if (it.hasContent) {
    e.preventDefault();
    openReader(id);
  }
});
$('#grid').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const card = e.target.closest('.card');
  if (!card) return;
  const it = state.all.find((x) => x.id === card.dataset.id);
  if (it?.hasContent) {
    e.preventDefault();
    openReader(it.id);
  }
});
$('#readerClose').addEventListener('click', closeReader);
$('#reader').addEventListener('click', (e) => { if (e.target.dataset.close !== undefined) closeReader(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeReader(); });
$('#refreshBtn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = '抓取中…';
  try {
    if (isLocal) {
      await fetchJSON('/api/refresh', { method: 'POST' });
    }
    state.shown = PAGE_SIZE;
    await loadDataset();
  } catch (err) {
    setStatus('刷新失败：' + err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '🔄 刷新';
  }
});

// 深色模式
const themeBtn = $('#themeBtn');
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('theme', t);
}
themeBtn.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});
applyTheme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

// 轮询：本地比对 /api/meta，静态托管比对 data/meta.json
async function poll() {
  try {
    const updatedAt = isLocal
      ? (await fetchJSON('/api/meta')).updatedAt
      : (await fetchJSON('data/meta.json', { cache: 'no-store' })).updatedAt;
    if (updatedAt && updatedAt !== state.updatedAt) {
      state.shown = PAGE_SIZE;
      await loadDataset();
    }
  } catch { /* 网络抖动忽略 */ }
}

loadDataset();
setInterval(poll, 60000);
