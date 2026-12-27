import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PORT = Number(process.env.PORT || 3000);
export const REFRESH_MINUTES = Number(process.env.REFRESH_MINUTES || 15);
export const MAX_ITEMS = Number(process.env.MAX_ITEMS || 1500);
export const PER_SOURCE_ITEMS = Number(process.env.PER_SOURCE_ITEMS || 60);
export const DATA_FILE = path.join(__dirname, '..', 'data', 'cache.json');

/**
 * 新闻源配置。
 * 全部使用媒体官方公开的 RSS/Atom 订阅源抓取（网站主动提供给订阅者的公开数据）。
 * 新增来源：在下面数组里加一条 { id, name, lang, url, site } 即可，重启服务生效。
 * lang: 'zh' 中文媒体，'en' 英文媒体。
 */
export const SOURCES = [
  // —— 国际媒体 / 官方博客 ——
  { id: 'openai',      name: 'OpenAI',                lang: 'en', url: 'https://openai.com/news/rss.xml',                          site: 'https://openai.com' },
  { id: 'deepmind',    name: 'Google DeepMind',       lang: 'en', url: 'https://deepmind.google/blog/rss.xml',                     site: 'https://deepmind.google' },
  { id: 'google-ai',   name: 'Google AI Blog',        lang: 'en', url: 'https://blog.google/technology/ai/rss/',                   site: 'https://blog.google' },
  { id: 'msr',         name: 'Microsoft Research',    lang: 'en', url: 'https://www.microsoft.com/en-us/research/blog/feed/',       site: 'https://www.microsoft.com/en-us/research' },
  { id: 'aws-ml',      name: 'AWS Machine Learning',  lang: 'en', url: 'https://aws.amazon.com/blogs/machine-learning/feed/',       site: 'https://aws.amazon.com/blogs/machine-learning' },
  { id: 'nvidia',      name: 'NVIDIA Blog',           lang: 'en', url: 'https://blogs.nvidia.com/feed/',                           site: 'https://blogs.nvidia.com' },
  { id: 'apple-ml',    name: 'Apple Machine Learning',lang: 'en', url: 'https://machinelearning.apple.com/rss.xml',                 site: 'https://machinelearning.apple.com' },
  { id: 'huggingface', name: 'Hugging Face',          lang: 'en', url: 'https://huggingface.co/blog/feed.xml',                     site: 'https://huggingface.co/blog' },
  { id: 'mit-tr',      name: 'MIT Technology Review', lang: 'en', url: 'https://www.technologyreview.com/feed/',                    site: 'https://www.technologyreview.com' },
  { id: 'zdnet-ai',   name: 'ZDNET · AI',            lang: 'en', url: 'https://www.zdnet.com/topic/artificial-intelligence/rss.xml',  site: 'https://www.zdnet.com' },
  { id: 'techcrunch',  name: 'TechCrunch · AI',       lang: 'en', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', site: 'https://techcrunch.com' },
  { id: 'bbc',         name: 'BBC Technology',        lang: 'en', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',             site: 'https://www.bbc.com/news/technology' },
  { id: 'guardian',    name: 'The Guardian · Tech',  lang: 'en', url: 'https://www.theguardian.com/uk/technology/rss',                site: 'https://www.theguardian.com/uk/technology' },
  { id: 'nyt',         name: 'NYTimes Technology',    lang: 'en', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml',   site: 'https://www.nytimes.com' },
  { id: 'tomshw',      name: "Tom's Hardware",        lang: 'en', url: 'https://www.tomshardware.com/feeds/all',                       site: 'https://www.tomshardware.com' },
  { id: 'ars',         name: 'Ars Technica',          lang: 'en', url: 'https://feeds.arstechnica.com/arstechnica/index',           site: 'https://arstechnica.com' },
  { id: 'wired',       name: 'WIRED',                 lang: 'en', url: 'https://www.wired.com/feed/rss',                            site: 'https://www.wired.com' },
  { id: 'latent',      name: 'Latent Space',          lang: 'en', url: 'https://www.latent.space/feed',                             site: 'https://www.latent.space' },
  { id: 'turingpost',  name: 'Turing Post',           lang: 'en', url: 'https://www.turingpost.com/feed',                           site: 'https://www.turingpost.com' },
  { id: 'theinfo',     name: 'The Information',       lang: 'en', url: 'https://www.theinformation.com/feed',                        site: 'https://www.theinformation.com' },
  { id: 'marktechpost',name: 'MarkTechPost',          lang: 'en', url: 'https://www.marktechpost.com/feed/',                       site: 'https://www.marktechpost.com' },
  { id: 'interconnects', name: 'Interconnects',       lang: 'en', url: 'https://www.interconnects.ai/feed',                         site: 'https://www.interconnects.ai' },
  { id: 'samaltman',   name: 'Sam Altman Blog',       lang: 'en', url: 'https://blog.samaltman.com/rss.xml',                        site: 'https://blog.samaltman.com' },
  { id: 'hn',          name: 'Hacker News',           lang: 'en', url: 'https://news.ycombinator.com/rss',                          site: 'https://news.ycombinator.com' },
  { id: 'techradar',   name: 'TechRadar',             lang: 'en', url: 'https://www.techradar.com/rss',                             site: 'https://www.techradar.com' },
  { id: 'engadget',    name: 'Engadget',              lang: 'en', url: 'https://www.engadget.com/rss.xml',                         site: 'https://www.engadget.com' },
  { id: 'bleeping',    name: 'BleepingComputer',      lang: 'en', url: 'https://www.bleepingcomputer.com/feed/',                    site: 'https://www.bleepingcomputer.com' },
  { id: 'register',    name: 'The Register',          lang: 'en', url: 'https://www.theregister.com/headlines.atom',                 site: 'https://www.theregister.com' },

  // —— 中文媒体 ——
  { id: 'qbitai',      name: '量子位',                 lang: 'zh', url: 'https://www.qbitai.com/feed',                              site: 'https://www.qbitai.com' },
  { id: 'ithome',      name: 'IT之家',                lang: 'zh', url: 'https://www.ithome.com/rss/',                               site: 'https://www.ithome.com' },
  { id: 'solidot',     name: 'Solidot',               lang: 'zh', url: 'https://www.solidot.org/index.rss',                         site: 'https://www.solidot.org' },
  { id: 'tmtpost',     name: '钛媒体',                 lang: 'zh', url: 'https://www.tmtpost.com/rss',                                site: 'https://www.tmtpost.com' },
];
