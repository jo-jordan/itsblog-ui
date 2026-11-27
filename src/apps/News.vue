<template>
  <div class="news" :class="{ 'is-inactive': !focused, 'is-compact': compact }">
    <nav v-if="!compact" class="news__sidebar aqua-scroll" :aria-label="$t('news.sourceList')">
      <h3 class="news__heading">{{ $t('news.sections.feed') }}</h3>
      <button
        v-for="row in feedRows"
        :key="row.id"
        type="button"
        class="aqua-row news__row"
        :class="{ 'is-selected': view === row.id }"
        :aria-current="view === row.id ? 'page' : null"
        @click="show(row.id)"
      >
        <span class="news__row-glyph" aria-hidden="true">{{ row.glyph }}</span>
        <span class="news__row-name">{{ row.label }}</span>
        <small v-if="row.count">{{ row.count }}</small>
      </button>

      <template v-for="month in months" :key="month.id">
        <h3 class="news__heading">{{ month.label }}</h3>
        <button
          v-for="day in month.days"
          :key="day.day"
          type="button"
          class="aqua-row news__row"
          :class="{ 'is-selected': view === day.day }"
          :aria-current="view === day.day ? 'page' : null"
          @click="show(day.day)"
        >
          <span class="news__row-name">{{ dayLabel(day.day) }}</span>
          <small>{{ day.count }}</small>
        </button>
      </template>
    </nav>

    <div v-else class="news__picker">
      <label for="news-picker">{{ $t('news.picker') }}</label>
      <select id="news-picker" class="aqua-popup" :value="view" @change="show($event.target.value)">
        <option v-for="row in feedRows" :key="row.id" :value="row.id">{{ row.label }}</option>
        <optgroup v-for="month in months" :key="month.id" :label="month.label">
          <option v-for="day in month.days" :key="day.day" :value="day.day">{{ dayLabel(day.day) }} ({{ day.count }})</option>
        </optgroup>
      </select>
    </div>

    <section class="news__pane">
      <header class="news__header">
        <img :src="icon" alt="" class="news__header-icon">
        <div class="news__header-text">
          <h2>{{ headline }}</h2>
          <p>{{ subline }}</p>
        </div>
        <input
          v-model.trim="query"
          type="search"
          class="aqua-search news__search"
          :placeholder="$t('news.search')"
          :aria-label="$t('news.searchLabel')"
          @keydown.enter="runSearch"
          @search="onSearchField"
        >
        <button v-if="admin" type="button" class="aqua-button news__refresh" :disabled="refreshing" @click="refresh">
          <img v-if="refreshing" :src="spinner" alt="" class="news__spinner">
          {{ refreshing ? $t('news.refreshing') : $t('news.refresh') }}
        </button>
      </header>

      <div class="news__filters">
        <div class="aqua-segmented" role="tablist" :aria-label="$t('news.categories.label')">
          <button
            v-for="option in categoryOptions"
            :key="option.id"
            type="button"
            role="tab"
            :class="{ 'is-selected': category === option.id }"
            :aria-selected="category === option.id ? 'true' : 'false'"
            :disabled="option.id !== 'all' && !option.count"
            @click="category = option.id"
          >{{ option.label }}<small v-if="option.count"> {{ option.count }}</small></button>
        </div>
        <p v-if="notice" class="news__notice" :class="{ 'is-error': notice.error }" role="status">{{ notice.text }}</p>
      </div>

      <div ref="content" class="news__content aqua-scroll selectable">
        <div v-if="error" class="news__state">
          <img :src="icon" alt="">
          <p>{{ $t('news.loadFailed', { message: error }) }}</p>
          <button type="button" class="aqua-button" @click="reload">{{ $t('news.retry') }}</button>
        </div>

        <p v-else-if="loading && !items.length" class="news__state">{{ $t('news.loading') }}</p>

        <div v-else-if="!filtered.length" class="news__state">
          <img :src="icon" alt="">
          <p>{{ emptyText }}</p>
          <small v-if="view === 'favorites' && !admin">{{ $t('news.emptyFavoritesHint') }}</small>
        </div>

        <template v-else>
          <news-card
            v-if="lead"
            :item="lead"
            hero
            :admin="admin"
            :with-date="withDate"
            class="news__lead"
            @favorite="toggleFavorite"
          />
          <!-- Everything at once is grouped by category; one category is a plain grid -->
          <section v-for="group in groups" :key="group.id" class="news__group">
            <h3 v-if="group.label" class="news__group-title" :class="`news__group-title--${group.id}`">
              {{ group.label }} <small>{{ group.items.length }}</small>
            </h3>
            <div class="news__grid">
              <news-card
                v-for="item in group.items"
                :key="item.id"
                :item="item"
                :admin="admin"
                :with-date="withDate"
                @favorite="toggleFavorite"
              />
            </div>
          </section>
        </template>
      </div>

      <footer class="news__status">
        {{ $tc('news.items', filtered.length) }} · {{ $tc('news.sourcesCount', sourceCount) }} · {{ lastRunText }}
      </footer>
    </section>
  </div>
</template>

<script>
import { useSessionStore } from '../store/session'
import { news as api } from '../api/client'
import NewsCard from './news/NewsCard.vue'
import { formatMonthDay, formatYearMonth, formatLongDate, relativeTime, weekdayName } from '../i18n/format'
import { viewport } from '../utils/viewport'
import { apps } from './registry'
import icon from '../assets/icons/news.svg'
import spinner from '../assets/apple-loading.gif'

const CATEGORIES = ['model', 'tools', 'gamedev', 'research', 'industry']
const DAY = /^\d{4}-\d{2}-\d{2}$/

function weekday(day) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export default {
  name: 'News',
  components: { NewsCard },
  props: {
    win: { type: Object, required: true },
    focused: { type: Boolean, default: false }
  },
  emits: ['title'],
  data() {
    return {
      icon,
      spinner,
      overview: null,
      // 'today', 'favorites', 'search' or a YYYY-MM-DD day of the archive
      view: 'today',
      category: 'all',
      query: '',
      searched: '',
      items: [],
      loading: true,
      error: '',
      refreshing: false,
      notice: null,
      // Ticks once a minute so "updated 5 minutes ago" stays true
      now: Date.now()
    }
  },
  computed: {
    admin() {
      return useSessionStore().loggedIn
    },
    compact() {
      return viewport.compact
    },
    today() {
      return this.overview ? this.overview.today : null
    },
    dayCounts() {
      return this.overview ? this.overview.days : []
    },
    feedRows() {
      const today = this.dayCounts.find(day => day.day === this.today)
      const rows = [
        { id: 'today', glyph: '✦', label: this.$t('news.views.today'), count: today ? today.count : 0 },
        { id: 'favorites', glyph: '★', label: this.$t('news.views.favorites'), count: this.overview ? this.overview.favorites : 0 }
      ]
      if (this.searched) {
        rows.push({ id: 'search', glyph: '⌕', label: this.$t('news.views.search'), count: this.view === 'search' ? this.items.length : 0 })
      }
      return rows
    },
    // Archive days (today is under 资讯) grouped by month
    months() {
      const months = []
      this.dayCounts.filter(day => day.day !== this.today).forEach(day => {
        const id = day.day.slice(0, 7)
        let month = months[months.length - 1]
        if (!month || month.id !== id) {
          month = { id, label: formatYearMonth(`${id}-01`), days: [] }
          months.push(month)
        }
        month.days.push(day)
      })
      return months
    },
    currentDay() {
      return this.view === 'today' ? this.today : DAY.test(this.view) ? this.view : null
    },
    withDate() {
      return !this.currentDay
    },
    headline() {
      if (this.view === 'favorites') return this.$t('news.headline.favorites')
      if (this.view === 'search') return this.$t('news.headline.search', { q: this.searched })
      return this.view === 'today' ? this.$t('news.headline.today') : this.$t('news.headline.archive')
    },
    subline() {
      if (this.currentDay) {
        return `${formatLongDate(this.currentDay)} ${weekdayName(weekday(this.currentDay), 'long')} · ${this.$t('news.schedule')}`
      }
      return this.$tc('news.items', this.items.length)
    },
    viewName() {
      if (this.currentDay && this.view !== 'today') {
        return this.dayLabel(this.currentDay)
      }
      return this.$t(`news.views.${this.view}`)
    },
    title() {
      return this.$t('news.titleWithView', { view: this.viewName })
    },
    categoryOptions() {
      const counts = {}
      this.items.forEach(item => {
        counts[item.category] = (counts[item.category] || 0) + 1
      })
      return [{ id: 'all', label: this.$t('news.categories.all'), count: 0 }]
        .concat(CATEGORIES.map(id => ({ id, label: this.$t(`news.categories.${id}`), count: counts[id] || 0 })))
    },
    filtered() {
      return this.category === 'all' ? this.items : this.items.filter(item => item.category === this.category)
    },
    // The lead story: the newest item with a picture, models and tools first
    lead() {
      if (this.view !== 'today' && !this.currentDay) {
        return null
      }
      const pictured = this.filtered.filter(item => item.image)
      for (const category of CATEGORIES) {
        const found = pictured.find(item => item.category === category)
        if (found) {
          return found
        }
      }
      return null
    },
    groups() {
      const rest = this.filtered.filter(item => item !== this.lead)
      if (this.category !== 'all' || !this.currentDay) {
        return [{ id: 'all', label: '', items: rest }]
      }
      return CATEGORIES
        .map(id => ({ id, label: this.$t(`news.categories.${id}`), items: rest.filter(item => item.category === id) }))
        .filter(group => group.items.length)
    },
    emptyText() {
      if (this.items.length) return this.$t('news.emptyCategory')
      if (this.view === 'favorites') return this.$t('news.emptyFavorites')
      if (this.view === 'search') return this.$t('news.emptySearch')
      return this.view === 'today' ? this.$t('news.emptyToday') : this.$t('news.emptyDay')
    },
    sourceCount() {
      return new Set(this.filtered.map(item => item.source.id)).size
    },
    lastRunText() {
      const run = this.overview && this.overview.last_run
      if (!run) {
        return this.$t('news.neverRun')
      }
      return this.$t('news.lastRun', { time: relativeTime(new Date(run.finished_at).getTime() - this.now) })
    }
  },
  watch: {
    title: {
      immediate: true,
      handler(title) {
        this.$emit('title', title || apps.news.name)
      }
    }
  },
  created() {
    this.reload()
    this.timer = setInterval(() => {
      this.now = Date.now()
    }, 60000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
  },
  methods: {
    dayLabel(day) {
      return `${formatMonthDay(day)} ${weekdayName(weekday(day))}`
    },
    async reload() {
      this.error = ''
      try {
        this.overview = await api.overview()
        this.now = Date.now()
      } catch (e) {
        this.error = e.message
        this.loading = false
        return
      }
      await this.load()
    },
    async load() {
      const view = this.view
      this.loading = true
      this.error = ''
      try {
        let items
        if (view === 'favorites') {
          items = await api.favorites()
        } else if (view === 'search') {
          items = await api.search(this.searched)
        } else {
          items = await api.day(this.currentDay)
        }
        // A slow answer for a view that is no longer shown is dropped
        if (view === this.view) {
          this.items = items
        }
      } catch (e) {
        if (view === this.view) {
          this.error = e.message
        }
      } finally {
        if (view === this.view) {
          this.loading = false
        }
      }
    },
    show(view) {
      if (view === this.view && !this.error) {
        return
      }
      this.view = view
      this.category = 'all'
      this.items = []
      if (this.$refs.content) {
        this.$refs.content.scrollTop = 0
      }
      this.load()
    },
    runSearch() {
      if (!this.query) {
        return
      }
      this.searched = this.query
      this.view = ''
      this.show('search')
    },
    // Clearing the search field leaves the results
    onSearchField() {
      if (!this.query && this.view === 'search') {
        this.searched = ''
        this.show('today')
      }
    },
    async refresh() {
      this.refreshing = true
      this.notice = null
      try {
        const result = await api.refresh()
        const failed = result.errors.length ? ` · ${this.$tc('news.feedsFailed', result.errors.length)}` : ''
        this.notice = { text: `${this.$t('news.refreshed', { n: result.added })}${failed}` }
        this.overview = await api.overview()
        this.now = Date.now()
        if (this.view !== 'favorites' && this.view !== 'search') {
          await this.load()
        }
      } catch (e) {
        this.notice = { text: this.$t('news.refreshFailed', { message: e.message }), error: true }
      } finally {
        this.refreshing = false
      }
    },
    async toggleFavorite(item) {
      const on = !item.favorite
      item.favorite = on
      try {
        await api.favorite(item.id, on)
        this.overview.favorites += on ? 1 : -1
        if (!on && this.view === 'favorites') {
          this.items = this.items.filter(other => other.id !== item.id)
        }
      } catch (e) {
        item.favorite = !on
        this.notice = { text: e.message, error: true }
      }
    }
  }
}
</script>

<style lang="scss">
.news {
  flex: 1;
  display: flex;
  min-height: 0;
  border-top: 1px solid #9c9c9c;

  &.is-compact {
    flex-direction: column;
  }
}

// ---- Source list -----------------------------------------------------------------
.news__sidebar {
  flex: none;
  width: 176px;
  padding-bottom: 8px;
  border-right: 1px solid #9c9c9c;
  background: #e8edf4;
}

.news__heading {
  margin: 0;
  padding: 8px 10px 2px;
  font-size: 11px;
  font-weight: bold;
  color: #5a6576;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
}

.news__row {
  width: 100%;
  padding-left: 16px;
  border: 0;
  font: inherit;
  font-size: 12px;
  text-align: left;
  color: inherit;
  background: none;
  outline: none;

  &:focus-visible {
    box-shadow: inset 0 0 0 2px rgba(61, 128, 223, 0.7);
  }

  &.is-selected {
    color: #fff;
    background: linear-gradient(to bottom, var(--aqua-highlight-top), var(--aqua-highlight) 50%, var(--aqua-highlight-bottom));
  }

  .is-inactive &.is-selected {
    color: #000;
    background: linear-gradient(to bottom, #e2e2e2, #c8c8c8);
  }

  small {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 8px;
    font-size: 10px;
    line-height: 14px;
    text-align: center;
    color: #fff;
    background: #8d99ab;
  }

  &.is-selected small {
    color: var(--aqua-highlight-bottom);
    background: #fff;
  }
}

.news__row-glyph {
  width: 14px;
  text-align: center;
  color: #4b6ea8;

  .is-selected > & {
    color: inherit;
  }
}

.news__row-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

.news__picker {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid #9c9c9c;

  select {
    flex: 1;
  }
}

// ---- Content pane ----------------------------------------------------------------
.news__pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.news__header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-bottom: 1px solid #b4b4b4;

  .is-compact & {
    flex-wrap: wrap;
  }
}

.news__header-icon {
  flex: none;
  width: 36px;
  height: 36px;
}

.news__header-text {
  flex: 1;
  min-width: 0;

  h2 {
    margin: 0;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  p {
    margin: 1px 0 0;
    font-size: 11px;
    color: #555;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.news__search {
  flex: none;
  width: 170px;

  .is-compact & {
    flex: 1;
  }
}

.news__refresh {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.news__spinner {
  width: 14px;
  height: 14px;
}

.news__filters {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 7px 14px;
  border-bottom: 1px solid #9c9c9c;
  overflow-x: auto;

  .aqua-segmented {
    flex: none;

    button {
      padding: 0 10px;
      white-space: nowrap;

      &:disabled {
        color: #9a9a9a;
      }
    }

    small {
      font-size: 10px;
      color: #555;
    }
  }
}

.news__notice {
  margin: 0;
  font-size: 11px;
  color: #2c5a1e;

  &.is-error {
    color: #a3160c;
  }
}

.news__content {
  flex: 1;
  min-height: 0;
  padding: 14px 16px 24px;
  container: news / inline-size;
  background:
    linear-gradient(to bottom, #fff, rgba(255, 255, 255, 0) 120px),
    #f3f5f8;
}

.news__lead {
  margin-bottom: 18px;
}

.news__group + .news__group {
  margin-top: 20px;
}

.news__group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 9px;
  padding-bottom: 4px;
  font-size: 13px;
  border-bottom: 1px solid #d3d8df;

  &::before {
    content: '';
    width: 10px;
    height: 10px;
    border: 1px solid rgba(0, 0, 0, 0.25);
    border-radius: 50%;
    background: linear-gradient(to bottom, #fff 0%, var(--dot, #8fb4e8) 55%);
  }

  &--model { --dot: #6a5ce0; }
  &--tools { --dot: #1aa69c; }
  &--gamedev { --dot: #e8692e; }
  &--research { --dot: #57a83a; }
  &--industry { --dot: #7a8494; }

  small {
    font-weight: normal;
    color: #777;
  }
}

.news__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 14px;
}

.news__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin: 60px auto;
  font-size: 12px;
  text-align: center;
  color: #555;

  img {
    width: 64px;
    height: 64px;
    opacity: 0.85;
  }

  p {
    margin: 0;
  }
}

.news__status {
  flex: none;
  height: 18px;
  padding: 0 10px;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
  color: #333;
  border-top: 1px solid #9c9c9c;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

// Default buttons only pulse in the front window
.news.is-inactive .aqua-button--default {
  animation: none;
}
</style>
