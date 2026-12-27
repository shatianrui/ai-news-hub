import fs from 'node:fs';
import path from 'node:path';
import { DATA_FILE, MAX_ITEMS } from './config.js';

let items = [];            // 全部新闻（按时间倒序）
let updatedAt = null;      // 最近一次成功抓取时间
let sourceStats = [];      // 每个源的抓取状态

function save() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ updatedAt, items }, null, 0));
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) {
    console.error('[store] 保存缓存失败:', e.message);
  }
}

export function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    items = Array.isArray(raw.items) ? raw.items : [];
    updatedAt = raw.updatedAt || null;
    console.log(`[store] 从缓存加载 ${items.length} 条新闻`);
  } catch {
    console.log('[store] 无缓存文件，等待首次抓取');
  }
}

/** 合并新抓取的新闻：按 id 去重，保留最新版本，整体按时间倒序并截断 */
export function merge(newItems) {
  const byId = new Map(items.map((it) => [it.id, it]));
  for (const it of newItems) {
    const old = byId.get(it.id);
    if (!old || new Date(it.publishedAt) >= new Date(old.publishedAt)) byId.set(it.id, it);
  }
  items = [...byId.values()].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, MAX_ITEMS);
  updatedAt = new Date().toISOString();
  save();
}

export function setSourceStats(stats) {
  sourceStats = stats;
}

export function query({ q = '', source = '', tag = '', lang = '', limit = 100 } = {}) {
  const needle = String(q).trim().toLowerCase();
  const max = Math.min(Number(limit) || 100, 500);
  return items
    .filter((it) => {
      if (source && it.source !== source) return false;
      if (lang && it.lang !== lang) return false;
      if (tag && !it.tags?.includes(tag)) return false;
      if (needle) {
        const hay = `${it.title} ${it.summary} ${it.sourceName}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    })
    .slice(0, max);
}

export function meta() {
  const counts = {};
  for (const it of items) counts[it.source] = (counts[it.source] || 0) + 1;
  return {
    updatedAt,
    count: items.length,
    sources: sourceStats.map((s) => ({ ...s, cached: counts[s.id] || 0 })),
  };
}
