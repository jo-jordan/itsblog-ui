import { SOURCES, categorize, mentionsAi } from './sources'
import { canonicalUrl, decodeEntities, parseFeed, readText, truncate } from './feed'

// Gathers the day's AI news: reads every feed, keeps what is new, translates
// what is neither Chinese nor English, and finds pictures for items whose feed
// had none. Runs from the cron trigger twice a day and from the owner's
// 立即更新 button.
const USER_AGENT = 'Mozilla/5.0 (compatible; itsblog-news/1.0; +https://edgeless.me)'
const FEED_TIMEOUT = 20000
const PAGE_TIMEOUT = 8000
const DEFAULT_MAX_BYTES = 300000
// Items older than this when first seen are not news any more
const MAX_AGE = 72 * 3600 * 1000
// Work per run is bounded (Workers limit subrequests); what is left over is
// picked up by the next run
const TRANSLATIONS_PER_RUN = 20
const IMAGES_PER_RUN = 18
const TRANSLATION_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const FALLBACK_TRANSLATION_MODEL = '@cf/meta/m2m100-1.2b'
export const NEWS_TIME_ZONE = 'Asia/Shanghai'

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: NEWS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

export function newsDay(date) {
  return dayFormat.format(date)
}

// The script of the text decides over what the feed claims to be in (a
// Japanese title can be all kanji, so the summary is looked at too)
function detectLanguage(text, fallback) {
  if (/[぀-ヿ]/.test(text)) return 'ja'
  if (/[가-힯]/.test(text)) return 'ko'
  if (/[Ѐ-ӿ]/.test(text)) return 'ru'
  if (/[一-鿿]/.test(text)) return 'zh'
  return fallback
}

async function fetchSource(source) {
  const response = await fetch(source.url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(FEED_TIMEOUT)
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  const xml = await readText(response, source.maxBytes || DEFAULT_MAX_BYTES)
  const now = Date.now()
  return parseFeed(xml, source.url)
    .map(item => ({ ...item, url: canonicalUrl(item.url), date: item.date && item.date.getTime() <= now ? item.date : new Date(now) }))
    .filter(item => item.url && now - item.date.getTime() <= MAX_AGE)
    .filter(item => !source.filter || mentionsAi(`${item.title} ${item.summary}`))
    .map(item => {
      const text = `${item.title} ${item.summary}`
      // Chinese feeds quote Japanese now and then; others are judged by their script
      const lang = source.lang === 'zh' ? 'zh' : detectLanguage(text, source.lang)
      return { ...item, source, lang, category: categorize(text, source) }
    })
}

function insertStatement(db, item) {
  const keep = item.lang === 'zh' || item.lang === 'en'
  return db.prepare(`INSERT INTO news_items (url, source, lang, original_lang, title, summary, original_title, original_summary,
      translated, image, image_checked, category, published_at, day)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(url) DO NOTHING`)
    .bind(item.url, item.source.id, item.lang, item.lang, item.title, item.summary,
      keep ? null : item.title, keep ? null : item.summary, keep ? 1 : 0,
      item.image, item.image ? 1 : 0, item.category, item.date.toISOString(), newsDay(item.date))
}

const LANGUAGE_NAMES = { ja: '日语', ko: '韩语', ru: '俄语', fr: '法语', de: '德语', es: '西班牙语' }

function parseTranslation(response) {
  const value = typeof response === 'string' ? JSON.parse(/\{[\s\S]*\}/.exec(response)[0]) : response
  const title = value && typeof value.title === 'string' ? value.title.trim() : ''
  if (!title) {
    throw new Error('empty translation')
  }
  return { title, summary: typeof value.summary === 'string' ? value.summary.trim() : '' }
}

// An instruction-following model keeps product and company names intact and
// writes Simplified Chinese; the plain translation model is the fallback
async function translate(env, row) {
  const original = { title: row.original_title, summary: row.original_summary || '' }
  try {
    const result = await env.AI.run(TRANSLATION_MODEL, {
      messages: [
        {
          role: 'system',
          content: `你是科技新闻编辑。把用户给出的 JSON（${LANGUAGE_NAMES[row.original_lang] || '外语'}）中的 title 和 summary 翻译成通顺的简体中文，` +
            '公司名、产品名、模型名保留原文，不要添加内容。只输出 JSON：{"title":"…","summary":"…"}'
        },
        { role: 'user', content: JSON.stringify(original) }
      ],
      max_tokens: 800,
      temperature: 0.2
    })
    return parseTranslation(result.response)
  } catch (e) {
    const run = text => (text ? env.AI.run(FALLBACK_TRANSLATION_MODEL, { text, source_lang: row.original_lang, target_lang: 'zh' }) : null)
    const [title, summary] = await Promise.all([run(original.title), run(original.summary)])
    return parseTranslation({ title: title && title.translated_text, summary: summary ? summary.translated_text : '' })
  }
}

async function translatePending(env) {
  if (!env.AI) {
    return 0
  }
  const { results } = await env.DB.prepare(`SELECT id, original_lang, original_title, original_summary FROM news_items
    WHERE translated = 0 ORDER BY published_at DESC LIMIT ?`).bind(TRANSLATIONS_PER_RUN).all()
  let done = 0
  await inBatches(results, 5, async row => {
    try {
      const { title, summary } = await translate(env, row)
      await env.DB.prepare('UPDATE news_items SET title = ?, summary = ?, lang = \'zh\', translated = 1 WHERE id = ?')
        .bind(title, truncate(summary), row.id).run()
      done++
    } catch (e) {
      console.warn('news: translation failed', row.id, e.message)
    }
  })
  return done
}

// The article's own preview picture (Open Graph / Twitter card)
async function pageImage(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' }, signal: AbortSignal.timeout(PAGE_TIMEOUT) })
  if (!response.ok || !/html/i.test(response.headers.get('Content-Type') || '')) {
    return null
  }
  let image = null
  // eslint-disable-next-line no-undef -- a Workers runtime global
  await new HTMLRewriter()
    .on('meta', {
      element(el) {
        const key = (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase()
        if (!image && ['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src'].includes(key)) {
          image = el.getAttribute('content')
        }
      }
    })
    .transform(response)
    .arrayBuffer()
  if (!image) {
    return null
  }
  try {
    const resolved = new URL(decodeEntities(image), response.url || url)
    return /^https?:$/.test(resolved.protocol) ? resolved.toString() : null
  } catch (e) {
    return null
  }
}

async function findImages(env) {
  const { results } = await env.DB.prepare(`SELECT id, url FROM news_items WHERE image_checked = 0
    ORDER BY published_at DESC LIMIT ?`).bind(IMAGES_PER_RUN).all()
  let found = 0
  await inBatches(results, 6, async row => {
    const image = await pageImage(row.url).catch(() => null)
    found += image ? 1 : 0
    await env.DB.prepare('UPDATE news_items SET image = ?, image_checked = 1 WHERE id = ?').bind(image, row.id).run()
  })
  return found
}

async function inBatches(items, size, task) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(task))
  }
}

// A refresh that started less than this long ago and has not finished is
// still running
const RUN_LOCK = 3 * 60 * 1000

export async function runningRefresh(db) {
  const row = await db.prepare('SELECT started_at FROM news_runs WHERE finished_at IS NULL ORDER BY id DESC LIMIT 1').first()
  return Boolean(row && Date.now() - new Date(row.started_at).getTime() < RUN_LOCK)
}

export async function refreshNews(env, trigger) {
  const db = env.DB
  const started = new Date().toISOString()
  const run = await db.prepare('INSERT INTO news_runs (trigger, started_at) VALUES (?, ?) RETURNING id').bind(trigger, started).first()

  const errors = []
  const results = await Promise.allSettled(SOURCES.map(fetchSource))
  const items = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      items.push(...result.value)
    } else {
      errors.push({ source: SOURCES[index].id, error: String(result.reason && result.reason.message || result.reason) })
    }
  })

  // One feed can list the same article twice; the database ignores ones it has
  const unique = [...new Map(items.map(item => [item.url, item])).values()]
  let added = 0
  for (let i = 0; i < unique.length; i += 50) {
    const outcomes = await db.batch(unique.slice(i, i + 50).map(item => insertStatement(db, item)))
    added += outcomes.reduce((sum, outcome) => sum + (outcome.meta.changes || 0), 0)
  }

  const [translated, images] = await Promise.all([translatePending(env), findImages(env)])
  const finished = new Date().toISOString()
  await db.batch([
    db.prepare('UPDATE news_runs SET finished_at = ?, added = ?, errors = ? WHERE id = ?').bind(finished, added, JSON.stringify(errors), run.id),
    db.prepare('DELETE FROM news_runs WHERE started_at < ?').bind(new Date(Date.now() - 60 * 86400000).toISOString())
  ])
  console.log(`news: ${trigger} refresh added ${added}, translated ${translated}, images ${images}, ${errors.length} feeds failed`)
  return { started_at: started, finished_at: finished, trigger, added, translated, images, errors }
}
