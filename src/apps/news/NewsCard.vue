<template>
  <article class="news-card" :class="[`news-card--${item.category}`, { 'news-card--hero': hero }]">
    <a class="news-card__link" :href="item.url" target="_blank" rel="noopener" :title="$t('news.openArticle')">
      <span class="news-card__picture">
        <img
          v-if="item.image && !broken"
          :src="item.image"
          alt=""
          loading="lazy"
          referrerpolicy="no-referrer"
          @error="broken = true"
        >
        <!-- No picture: a cover in the category's colours with the source's name -->
        <span v-else class="news-card__cover" aria-hidden="true">
          <span class="news-card__cover-mark">{{ initial }}</span>
          <span class="news-card__cover-name">{{ item.source.name }}</span>
        </span>
        <span class="news-card__category">{{ $t(`news.categories.${item.category}`) }}</span>
      </span>

      <span class="news-card__text">
        <span class="news-card__meta">
          <strong>{{ item.source.name }}</strong>
          <span>{{ time }}</span>
          <span v-if="language" class="news-card__lang" :title="originalTitle">{{ language }}</span>
        </span>
        <strong class="news-card__title" :lang="lang">{{ item.title }}</strong>
        <span v-if="item.summary" class="news-card__summary" :lang="lang">{{ item.summary }}</span>
      </span>
    </a>

    <button
      v-if="admin"
      type="button"
      class="news-card__star"
      :class="{ 'is-on': item.favorite }"
      :aria-pressed="item.favorite ? 'true' : 'false'"
      :aria-label="item.favorite ? $t('news.unfavorite') : $t('news.favorite')"
      :title="item.favorite ? $t('news.unfavorite') : $t('news.favorite')"
      @click="$emit('favorite', item)"
    >★</button>
    <span v-else-if="item.favorite" class="news-card__star is-on is-static" :title="$t('news.favorited')" aria-hidden="true">★</span>
  </article>
</template>

<script>
import { currentLocale } from '../../i18n'
import { formatMonthDay } from '../../i18n/format'

// Languages with a name in news.languages
const NAMED_LANGUAGES = ['ja', 'ko', 'ru', 'fr', 'de', 'es']

export default {
  name: 'NewsCard',
  props: {
    item: { type: Object, required: true },
    hero: { type: Boolean, default: false },
    admin: { type: Boolean, default: false },
    // Show the date as well as the time (favourites and search span many days)
    withDate: { type: Boolean, default: false }
  },
  emits: ['favorite'],
  data() {
    return { broken: false }
  },
  computed: {
    initial() {
      return [...this.item.source.name][0]
    },
    lang() {
      return this.item.lang === 'zh' ? 'zh-CN' : this.item.lang
    },
    time() {
      const date = new Date(this.item.published_at)
      const clock = date.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })
      return this.withDate ? `${formatMonthDay(this.item.day)} ${clock}` : clock
    },
    languageName() {
      const id = this.item.original_lang
      return this.$t(`news.languages.${NAMED_LANGUAGES.includes(id) ? id : 'other'}`)
    },
    // Items that are not in Chinese or English say what they were written in
    language() {
      if (this.item.translated) {
        return this.$t('news.translatedFrom', { language: this.languageName })
      }
      return ['zh', 'en'].includes(this.item.lang) ? '' : this.$t('news.untranslated', { language: this.languageName })
    },
    originalTitle() {
      return this.item.original_title ? this.$t('news.originalTitle', { title: this.item.original_title }) : null
    }
  },
  watch: {
    'item.image'() {
      this.broken = false
    }
  }
}
</script>

<style lang="scss">
.news-card {
  position: relative;
  display: flex;
  min-width: 0;
  border: 1px solid #b9bec6;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
  overflow: hidden;
  transition: box-shadow 0.15s, transform 0.15s;

  &:hover {
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2);
    transform: translateY(-1px);
  }

  // Category colours, used by the badge and the stand-in cover
  --news-tint-top: #8fb4e8;
  --news-tint-bottom: #3c64a8;

  &--model {
    --news-tint-top: #a8b6ff;
    --news-tint-bottom: #4a3fb8;
  }

  &--tools {
    --news-tint-top: #7fe0d0;
    --news-tint-bottom: #13807a;
  }

  &--gamedev {
    --news-tint-top: #ffc07a;
    --news-tint-bottom: #d0471c;
  }

  &--research {
    --news-tint-top: #b6e58e;
    --news-tint-bottom: #3d8a2a;
  }

  &--industry {
    --news-tint-top: #c3cad3;
    --news-tint-bottom: #5c6676;
  }
}

.news-card__link {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  outline: none;

  &:focus-visible {
    box-shadow: inset 0 0 0 3px rgba(61, 128, 223, 0.6);
  }
}

.news-card__picture {
  position: relative;
  display: block;
  flex: none;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #dfe3e8;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.news-card__cover {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #fff;
  background:
    radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0) 55%),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.07) 0 1px, rgba(255, 255, 255, 0) 1px 3px),
    linear-gradient(135deg, var(--news-tint-top), var(--news-tint-bottom));
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

// A glossy Aqua gel bubble holding the source's first letter
.news-card__cover-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border: 1px solid rgba(0, 0, 0, 0.25);
  border-radius: 50%;
  font-size: 26px;
  font-weight: bold;
  background:
    linear-gradient(to bottom, rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0) 50%),
    linear-gradient(to bottom, var(--news-tint-top), var(--news-tint-bottom));
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3), inset 0 -3px 6px rgba(255, 255, 255, 0.35);
}

.news-card__cover-name {
  font-size: 12px;
  font-weight: bold;
  letter-spacing: 0.04em;
}

.news-card__category {
  position: absolute;
  left: 8px;
  top: 8px;
  padding: 1px 8px;
  border: 1px solid rgba(0, 0, 0, 0.25);
  border-radius: 9px;
  font-size: 10px;
  font-weight: bold;
  color: #fff;
  background:
    linear-gradient(to bottom, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 55%),
    linear-gradient(to bottom, var(--news-tint-top), var(--news-tint-bottom));
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

.news-card__text {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 12px 12px;
  min-width: 0;
}

.news-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  padding-right: 18px;
  font-size: 10px;
  color: #6a6a6a;

  strong {
    color: #333;
  }
}

.news-card__lang {
  padding: 0 5px;
  border: 1px solid #c9ced5;
  border-radius: 3px;
  background: #f1f3f6;
}

.news-card__title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  font-size: 13px;
  line-height: 1.38;
  overflow: hidden;
}

.news-card__summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  font-size: 11px;
  line-height: 1.5;
  color: #4a4a4a;
  overflow: hidden;
}

.news-card__star {
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  font-size: 15px;
  line-height: 22px;
  color: #c2c7ce;
  background: none;
  cursor: default;
  text-shadow: 0 1px 0 #fff;

  &:hover {
    color: #e0a100;
  }

  &.is-on {
    color: #f2b400;
    text-shadow: 0 1px 1px rgba(120, 70, 0, 0.45);
  }

  &.is-static {
    font-size: 13px;
  }

  &:focus-visible {
    outline: 2px solid rgba(61, 128, 223, 0.7);
    border-radius: 4px;
  }
}

// The day's lead story: picture beside the text
.news-card--hero {
  .news-card__link {
    flex-direction: row;
  }

  .news-card__picture {
    width: 58%;
    aspect-ratio: auto;
    min-height: 260px;

    // The text decides the card's height, not the picture's own size
    img {
      position: absolute;
      inset: 0;
    }
  }

  .news-card__cover-mark {
    width: 80px;
    height: 80px;
    font-size: 38px;
  }

  .news-card__text {
    flex: 1;
    justify-content: center;
    gap: 9px;
    padding: 18px 22px 24px;
  }

  .news-card__meta {
    font-size: 11px;
  }

  .news-card__title {
    font-size: 19px;
    line-height: 1.3;
    -webkit-line-clamp: 4;
  }

  .news-card__summary {
    font-size: 12px;
    -webkit-line-clamp: 6;
  }
}

// Narrow windows stack the lead story like the other cards
@container news (max-width: 620px) {
  .news-card--hero {
    .news-card__link {
      flex-direction: column;
    }

    .news-card__picture {
      width: auto;
      min-height: 0;
      aspect-ratio: 16 / 9;
    }

    .news-card__title {
      font-size: 16px;
    }
  }
}
</style>
