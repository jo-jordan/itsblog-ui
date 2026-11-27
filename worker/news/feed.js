// A small RSS 2.0 / Atom reader. Workers have no DOMParser, and the feeds we
// read are regular enough for a handful of regular expressions.
const MAX_ITEMS = 40
const SUMMARY_LENGTH = 240
const IMAGE_URL = /\.(?:jpe?g|png|webp|gif|avif)(?:[?#]|$)/i

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', copy: '©', reg: '®', trade: '™', laquo: '«', raquo: '»'
}

export function decodeEntities(text) {
  return String(text || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const point = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return point > 0 && point < 0x110000 ? String.fromCodePoint(point) : ''
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match
  })
}

// The text of an element: CDATA unwrapped, entities decoded (so escaped HTML
// comes back as HTML)
function unwrap(raw) {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw)
  return cdata ? cdata[1] : decodeEntities(raw)
}

function escapeName(name) {
  return name.replace(/[:.]/g, ch => `\\${ch}`)
}

function element(block, names) {
  for (const name of names) {
    const match = new RegExp(`<${escapeName(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeName(name)}>`, 'i').exec(block)
    if (match && match[1].trim()) {
      return unwrap(match[1]).trim()
    }
  }
  return ''
}

function attributes(tag) {
  const result = {}
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    result[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3])
  }
  return result
}

function tags(block, name) {
  return [...block.matchAll(new RegExp(`<${escapeName(name)}\\b[^>]*>`, 'gi'))].map(match => attributes(match[0]))
}

export function stripHtml(html) {
  return decodeEntities(String(html || '')
    .replace(/<(script|style|figure|figcaption)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, ' ')
    .replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

export function truncate(text, length = SUMMARY_LENGTH) {
  const chars = [...text]
  return chars.length > length ? `${chars.slice(0, length - 1).join('').trimEnd()}…` : text
}

function absolute(url, base) {
  try {
    const resolved = new URL(url, base)
    return /^https?:$/.test(resolved.protocol) ? resolved.toString() : null
  } catch (e) {
    return null
  }
}

// Tracking parameters and fragments differ between feeds for the same article
export function canonicalUrl(url) {
  try {
    const parsed = new URL(url)
    parsed.hash = ''
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|ref$|source$|rss$|from$|spm$)/i.test(key)) {
        parsed.searchParams.delete(key)
      }
    }
    return parsed.toString()
  } catch (e) {
    return null
  }
}

function imageOf(block, html, base) {
  const candidates = [
    ...tags(block, 'media:content').filter(a => a.medium === 'image' || /^image\//.test(a.type || '') || IMAGE_URL.test(a.url || '')).map(a => a.url),
    ...tags(block, 'media:thumbnail').map(a => a.url),
    ...tags(block, 'enclosure').filter(a => /^image\//.test(a.type || '') || IMAGE_URL.test(a.url || '')).map(a => a.url),
    ...tags(block, 'itunes:image').map(a => a.href),
    ...tags(html, 'img').map(a => a.src || a['data-src'])
  ]
  for (const candidate of candidates) {
    const url = candidate && absolute(candidate, base)
    // Tracking pixels and emoji are not cover pictures
    if (url && !/feedburner|pixel|emoji|gravatar|\/1x1|spacer|\.svg(?:[?#]|$)/i.test(url)) {
      return url
    }
  }
  return null
}

function linkOf(block, base) {
  const links = tags(block, 'link')
  const alternate = links.find(a => a.href && (!a.rel || a.rel === 'alternate'))
  const href = alternate ? alternate.href : element(block, ['link', 'guid'])
  return href ? absolute(href.trim(), base) : null
}

function dateOf(block) {
  const raw = element(block, ['pubDate', 'published', 'dc:date', 'updated', 'a10:updated'])
  const date = raw ? new Date(raw) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

// Parses a feed into { title, url, summary, image, date } items, newest first
// as the feed gives them. A cut-off last item (we only read the start of
// big feeds) simply never matches.
export function parseFeed(xml, feedUrl) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || []
  return blocks.slice(0, MAX_ITEMS).map(block => {
    const html = element(block, ['content:encoded', 'content', 'description', 'summary'])
    const summarySource = element(block, ['description', 'summary', 'content:encoded', 'content'])
    return {
      title: stripHtml(element(block, ['title'])),
      url: linkOf(block, feedUrl),
      summary: truncate(stripHtml(summarySource)),
      image: imageOf(block, html, feedUrl),
      date: dateOf(block)
    }
  }).filter(item => item.title && item.url)
}

// Reads at most maxBytes of a response, so a feed that carries whole articles
// does not cost more than its newest items
export async function readText(response, maxBytes) {
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  while (size < maxBytes) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    chunks.push(value)
    size += value.byteLength
  }
  if (size >= maxBytes) {
    await reader.cancel().catch(() => {})
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8').decode(bytes)
}
