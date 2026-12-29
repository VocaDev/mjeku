// Live health news, read by the app from the sources' public RSS feeds.
// Rules for Mjeku: show only a short excerpt, the source's name and a link to the original.
// No full articles. A story may carry the picture its own feed publishes (a link, never a copy), and one official
// video feed adds videos that open in the browser. Later a backend job (Supabase + AI summaries in Albanian) takes this over.
import { XMLParser } from 'fast-xml-parser';

export type NewsScope = 'kosove' | 'rajoni' | 'bote';

export const SCOPE_LABEL: Record<NewsScope, string> = {
  kosove: 'Kosovë',
  rajoni: 'Rajoni',
  bote: 'Botë',
};

export type NewsSource = {
  id: string;
  name: string;
  url: string;
  scope: NewsScope;
  lang: 'sq' | 'en';
  category: string;
  /** A general news feed: keep only the health stories. */
  healthOnly?: boolean;
  /** Drop items whose title matches, e.g. veterinary news from EMA. */
  skip?: RegExp;
  /** A YouTube channel feed: every entry is a video. */
  kind?: 'video';
  /** How many items to keep from this source (default 12). */
  max?: number;
};

// All feeds checked on 11 November 2026.
export const NEWS_SOURCES: NewsSource[] = [
  { id: 'kallxo', name: 'Kallxo', url: 'https://kallxo.com/shendeti/feed/', scope: 'kosove', lang: 'sq', category: 'Shëndeti' },
  { id: 'telegrafi', name: 'Telegrafi', url: 'https://telegrafi.com/feed/', scope: 'kosove', lang: 'sq', category: 'Shëndeti', healthOnly: true },
  { id: 'insajderi', name: 'Insajderi', url: 'https://insajderi.org/feed/', scope: 'kosove', lang: 'sq', category: 'Shëndeti', healthOnly: true },
  { id: 'akbpm', name: 'AKBPM, Shqipëri', url: 'https://akbpm.gov.al/feed/', scope: 'rajoni', lang: 'sq', category: 'Barnat' },
  { id: 'ishp', name: 'ISHP, Shqipëri', url: 'https://www.ishp.gov.al/feed/', scope: 'rajoni', lang: 'sq', category: 'Shëndet publik' },
  {
    id: 'ema',
    name: 'EMA',
    url: 'https://www.ema.europa.eu/en/news.xml',
    scope: 'bote',
    lang: 'en',
    category: 'Barnat',
    // Office news and committee meetings are for professionals, not for ordinary people.
    skip: /veterinar|CVMP|animal|closed on|meeting highlights|agenda|minutes|holiday/i,
  },
  { id: 'ecdc', name: 'ECDC', url: 'https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed', scope: 'bote', lang: 'en', category: 'Shëndet publik' },
  // The World Health Organization's own YouTube channel (channel id checked against its page and the feed's author).
  {
    id: 'who',
    name: 'WHO',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC07-dOwgza1IguKA86jqxNA',
    scope: 'bote',
    lang: 'en',
    category: 'Video',
    kind: 'video',
    max: 5,
  },
];

export type NewsItem = {
  id: string;
  sourceId: string;
  source: string;
  scope: NewsScope;
  lang: 'sq' | 'en';
  category: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: number;
  /** The story's own picture: an absolute https link taken from its feed. */
  image?: string;
  /** A video story: it opens at `url` (the video page); `thumbnail` is its picture. */
  video?: { url: string; thumbnail?: string };
};

const MAX_PER_SOURCE = 12;
const MAX_AGE_MS = 60 * 24 * 60 * 60_000;
const SUMMARY_CHARS = 260;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile Mjeku/1.0';

// ---------- text helpers ----------

/** Lower case without accents, so "Shëndetësi" matches "shendet". */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

// Word roots of health stories in Albanian, matched on folded text.
const HEALTH =
  /\b(shendet|spital|mjek|barn|ilac|vaksin|grip|semundj|pacient|farmac|epidemi|pandemi|kancer|diabet|infarkt|ambulanc|kirurg|infermier|qkuk|shskuk|akppm|ikshpk|qkmf|alergji|vitamin|antibiotik)\w*/;

// Stories that mention health in passing but are not about it.
const NOT_HEALTH = /horoskop|showbiz|big brother|lotari|kuiz|recet[ae] gatimi/;

/** For general news feeds: the TITLE must be about health, not just one word in the text. */
export const isHealthStory = (title: string) => {
  const t = fold(title);
  return HEALTH.test(t) && !NOT_HEALTH.test(t);
};

/** "DITA BOTËRORE E SHIKIMIT" -> "Dita botërore e shikimit". Mixed-case titles stay as they are. */
export function tidyTitle(title: string): string {
  const letters = title.replace(/[^\p{L}]/gu, '');
  if (letters.length < 12 || letters !== letters.toUpperCase()) return title;
  const lower = title.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', euml: 'ë', Euml: 'Ë', ccedil: 'ç', Ccedil: 'Ç',
};

/** A numeric entity as a character; an invalid code point (e.g. &#x110000;) stays as written instead of throwing. */
function codePoint(n: number, fallback: string): string {
  try {
    return String.fromCodePoint(n);
  } catch {
    return fallback;
  }
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (m, h: string) => codePoint(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d: string) => codePoint(Number(d), m))
    .replace(/&([a-z]+);/gi, (m, name: string) => NAMED[name] ?? m);
}

/** HTML from a feed to one line of plain text, without WordPress footers. */
export function plainText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/The post .+? appeared first on .+$/i, '')
    .replace(/\[(…|\.\.\.)\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clip(text: string, max = SUMMARY_CHARS): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max * 0.6 ? space : max).replace(/[\s,;:.–-]+$/, '')}…`;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** RSS dates ("Fri, 06 Nov 2026 14:20:00 +0100") and ISO dates, without relying on Date.parse for RFC 822. */
export function parseDate(s: string): number {
  const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:(GMT|UTC|UT|Z)|([+-])(\d{2}):?(\d{2}))?/.exec(s);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month !== undefined) {
      const utc = Date.UTC(+m[3], month, +m[1], +m[4], +m[5], +(m[6] ?? 0));
      const offset = m[8] ? (m[8] === '+' ? 1 : -1) * (+m[9] * 60 + +m[10]) * 60_000 : 0;
      return utc - offset;
    }
  }
  const iso = Date.parse(s);
  return Number.isNaN(iso) ? 0 : iso;
}

// ---------- feed parsing ----------

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  isArray: (name) =>
    name === 'item' || name === 'entry' || name === 'media:content' || name === 'media:thumbnail' || name === 'enclosure',
});

type Node = Record<string, unknown>;

const text = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === 'object') return text((v as Node)['#text']);
  return '';
};

const atomLink = (v: unknown): string => {
  const links = Array.isArray(v) ? v : [v];
  for (const l of links) {
    if (typeof l === 'string') return l;
    if (l && typeof l === 'object' && typeof (l as Node)['@_href'] === 'string') return (l as Node)['@_href'] as string;
  }
  return '';
};

// ---------- pictures and videos ----------

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;
// Not a story picture: WordPress emoji, avatars, tracking pixels, site logos.
const JUNK_IMAGE = /\/wp-includes\/|emoji|gravatar|avatar|pixel|spacer|blank\.|1x1|logo/i;

/** An absolute https link, or nothing. Feeds also carry http and relative links: those are dropped. */
const httpsUrl = (u: unknown): string | undefined => {
  if (typeof u !== 'string') return undefined;
  const url = decodeEntities(u).trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(url) ? url : undefined;
};

const nodes = (v: unknown): Node[] => (v == null ? [] : ((Array.isArray(v) ? v : [v]) as Node[]));
const attr = (n: Node, name: string): string => (typeof n['@_' + name] === 'string' ? (n['@_' + name] as string) : '');

/** The largest picture of an <img> tag: its biggest srcset entry, else its src. Skips tiny and junk images. */
function imageFromHtml(html: string): string | undefined {
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const width = Number(/\bwidth\s*=\s*["']?(\d+)/i.exec(tag)?.[1] ?? 0);
    if (width && width < 120) continue;
    let best: string | undefined;
    let bestWidth = 0;
    const srcset = /\bsrcset\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    for (const part of srcset?.split(/,\s+/) ?? []) {
      const [u, size] = part.trim().split(/\s+/);
      const w = parseInt(size ?? '', 10) || 0;
      if (w > bestWidth && httpsUrl(u)) {
        best = u;
        bestWidth = w;
      }
    }
    best ??= /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const url = httpsUrl(best);
    if (url && !JUNK_IMAGE.test(url)) return url;
  }
  return undefined;
}

/** media:content / media:thumbnail first, then an image enclosure, then the first <img> in the text. */
function pickImage(it: Node): string | undefined {
  const group = (it['media:group'] ?? {}) as Node;
  for (const n of [...nodes(it['media:content']), ...nodes(group['media:content'])]) {
    const url = httpsUrl(attr(n, 'url'));
    const medium = attr(n, 'medium');
    const mime = attr(n, 'type');
    const isImage = medium === 'image' || mime.startsWith('image/') || (!medium && !mime && IMAGE_EXT.test(url ?? ''));
    if (url && isImage && !JUNK_IMAGE.test(url)) return url;
  }
  for (const n of [...nodes(it['media:thumbnail']), ...nodes(group['media:thumbnail'])]) {
    const url = httpsUrl(attr(n, 'url'));
    if (url && !JUNK_IMAGE.test(url)) return url;
  }
  for (const n of nodes(it.enclosure)) {
    const url = httpsUrl(attr(n, 'url'));
    if (url && attr(n, 'type').startsWith('image/') && !JUNK_IMAGE.test(url)) return url;
  }
  for (const html of [text(it['content:encoded']), text(it.description), text(it.content), text(it.summary)]) {
    const url = html ? imageFromHtml(html) : undefined;
    if (url) return url;
  }
  return undefined;
}

/** A YouTube feed entry as a video story. */
function pickVideo(it: Node, pageUrl: string): NewsItem['video'] {
  const id = text(it['yt:videoId']);
  const valid = /^[\w-]{11}$/.test(id);
  return {
    url: valid ? `https://www.youtube.com/watch?v=${id}` : pageUrl,
    thumbnail: pickImage(it) ?? (valid ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined),
  };
}

/** Turns one RSS or Atom document into news items. Never throws on odd items; it skips them. */
export function parseFeed(xml: string, source: NewsSource, now = Date.now()): NewsItem[] {
  const doc = parser.parse(xml) as Node;
  const channel = (doc.rss as Node | undefined)?.channel as Node | undefined;
  const raw = ((channel?.item as Node[] | undefined) ?? ((doc.feed as Node | undefined)?.entry as Node[] | undefined) ?? []) as Node[];

  const items: NewsItem[] = [];
  for (const it of raw) {
    const title = tidyTitle(plainText(text(it.title)));
    const url = text(it.link) || atomLink(it.link) || text(it.guid);
    if (!title || !url.startsWith('https:')) continue;
    if (source.skip?.test(title)) continue;

    const group = (it['media:group'] ?? {}) as Node;
    const body = plainText(
      text(it.description) || text(it['content:encoded']) || text(it.summary) || text(it.content) || text(group['media:description']),
    );
    if (source.healthOnly && !isHealthStory(title)) continue;

    const publishedAt = parseDate(text(it.pubDate) || text(it.published) || text(it.updated) || text(it['dc:date']));
    if (publishedAt && now - publishedAt > MAX_AGE_MS) continue;

    items.push({
      id: url,
      sourceId: source.id,
      source: source.name,
      scope: source.scope,
      lang: source.lang,
      category: source.category,
      title,
      summary: clip(body && body !== title ? body : ''),
      url,
      publishedAt,
      ...(source.kind === 'video' ? { video: pickVideo(it, url) } : { image: pickImage(it) }),
    });
  }
  return items.slice(0, source.max ?? MAX_PER_SOURCE);
}

/** A source that did answer, but not with news. Any other failure means that it was not reached. */
export class SourceError extends Error {}

/** Whether to blame the connection when no source could be read. A browser that is online hides why a request failed. */
export const connectionLost = (failures: unknown[], browserOnline?: boolean) =>
  !browserOnline && !failures.some((failure) => failure instanceof SourceError);

export async function fetchSource(source: NewsSource, timeoutMs = 12_000): Promise<NewsItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'User-Agent': UA },
    });
    if (!res.ok) throw new SourceError(`${source.name}: HTTP ${res.status}`);
    return parseFeed(await res.text(), source);
  } finally {
    clearTimeout(timer);
  }
}

/** Newest first, the same story only once. */
export function mergeNews(lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .filter((n) => {
      const key = fold(n.title).replace(/[^a-z0-9]/g, '');
      if (seen.has(key) || seen.has(n.url)) return false;
      seen.add(key);
      seen.add(n.url);
      return true;
    });
}
