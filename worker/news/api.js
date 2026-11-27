import { Hono } from 'hono'
import { apiError } from '../messages'
import { id } from '../validate'
import { CATEGORIES, SOURCES, SOURCE_BY_ID } from './sources'
import { NEWS_TIME_ZONE, newsDay, refreshNews, runningRefresh } from './refresh'

// AI 日报: anyone can read the archive and the favourites; refreshing and
// (un)starring is for the signed-in owner.
const DAY = /^\d{4}-\d{2}-\d{2}$/
const ITEM_COLUMNS = `n.id, n.url, n.source, n.lang, n.original_lang, n.translated, n.title, n.summary, n.original_title,
  n.image, n.category, n.published_at, n.day, f.created_at AS favorited_at`
const ITEMS = `SELECT ${ITEM_COLUMNS} FROM news_items n LEFT JOIN news_favorites f ON f.item_id = n.id`

function sourceJson(sourceId) {
  const source = SOURCE_BY_ID[sourceId]
  return source ? { id: source.id, name: source.name, home: source.home } : { id: sourceId, name: sourceId, home: null }
}

function itemJson(row) {
  return {
    id: row.id,
    url: row.url,
    source: sourceJson(row.source),
    lang: row.lang,
    original_lang: row.original_lang,
    translated: row.original_lang !== row.lang,
    title: row.title,
    summary: row.summary,
    original_title: row.original_lang !== row.lang ? row.original_title : null,
    image: row.image,
    category: row.category,
    published_at: row.published_at,
    day: row.day,
    favorite: Boolean(row.favorited_at),
    favorited_at: row.favorited_at || null
  }
}

function runJson(row) {
  return row
    ? { trigger: row.trigger, started_at: row.started_at, finished_at: row.finished_at, added: row.added, errors: JSON.parse(row.errors || '[]') }
    : null
}

export const news = new Hono()

// The archive's days with how many items each has, the last refresh and what
// the reader needs to know to draw the source list
news.get('/', async c => {
  const db = c.env.DB
  const [days, lastRun, favorites] = await db.batch([
    db.prepare('SELECT day, COUNT(*) AS count FROM news_items GROUP BY day ORDER BY day DESC LIMIT 400'),
    db.prepare('SELECT * FROM news_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1'),
    db.prepare('SELECT COUNT(*) AS count FROM news_favorites')
  ])
  return c.json({
    today: newsDay(new Date()),
    time_zone: NEWS_TIME_ZONE,
    days: days.results,
    favorites: favorites.results[0].count,
    last_run: runJson(lastRun.results[0]),
    categories: CATEGORIES,
    sources: SOURCES.map(source => ({ id: source.id, name: source.name, home: source.home, lang: source.lang }))
  })
})

news.get('/days/:day', async c => {
  const day = c.req.param('day')
  if (!DAY.test(day)) {
    throw apiError(400, 'badRequest')
  }
  const { results } = await c.env.DB.prepare(`${ITEMS} WHERE n.day = ? ORDER BY n.published_at DESC, n.id DESC`).bind(day).all()
  return c.json(results.map(itemJson))
})

news.get('/favorites', async c => {
  const { results } = await c.env.DB.prepare(`${ITEMS} WHERE f.item_id IS NOT NULL ORDER BY f.created_at DESC`).all()
  return c.json(results.map(itemJson))
})

// Search over the whole archive, newest first
news.get('/search', async c => {
  const q = (c.req.query('q') || '').trim().slice(0, 100)
  if (!q) {
    return c.json([])
  }
  const pattern = `%${q.replace(/[\\%_]/g, ch => `\\${ch}`)}%`
  const { results } = await c.env.DB.prepare(`${ITEMS}
    WHERE n.title LIKE ?1 ESCAPE '\\' OR n.summary LIKE ?1 ESCAPE '\\' OR n.original_title LIKE ?1 ESCAPE '\\'
    ORDER BY n.published_at DESC LIMIT 100`).bind(pattern).all()
  return c.json(results.map(itemJson))
})

// ---- Owner ------------------------------------------------------------------

export const newsAdmin = new Hono()

newsAdmin.post('/refresh', async c => {
  if (await runningRefresh(c.env.DB)) {
    throw apiError(409, 'newsBusy')
  }
  return c.json(await refreshNews(c.env, 'manual'))
})

newsAdmin.put('/:id/favorite', async c => {
  const itemId = id(c.req.param('id'))
  const { meta } = await c.env.DB.prepare(`INSERT INTO news_favorites (item_id)
    SELECT id FROM news_items WHERE id = ? ON CONFLICT(item_id) DO NOTHING`).bind(itemId).run()
  if (!meta.changes && !(await c.env.DB.prepare('SELECT 1 FROM news_items WHERE id = ?').bind(itemId).first())) {
    throw apiError(404, 'newsNotFound')
  }
  return c.json({ id: itemId, favorite: true })
})

newsAdmin.delete('/:id/favorite', async c => {
  const itemId = id(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM news_favorites WHERE item_id = ?').bind(itemId).run()
  return c.json({ id: itemId, favorite: false })
})
