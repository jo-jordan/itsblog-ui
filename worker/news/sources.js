// Feeds the AI 日报 reads, as close to the people making the news as possible:
// the labs' own blogs first, then the tech press, Hacker News, game-engine
// blogs and Chinese and Japanese outlets. `lang` is what the feed is written
// in: zh and en are shown as they are, anything else is translated to Chinese.
// `filter` keeps only items that mention AI (for feeds that cover more than AI);
// `kind: 'gamedev'` files everything from the feed under game development.
// `maxBytes` caps how much of a feed is read: the newest items come first, and
// some feeds carry whole articles.
export const SOURCES = [
  // ---- The labs ----
  { id: 'openai', name: 'OpenAI', home: 'https://openai.com/news/', url: 'https://openai.com/news/rss.xml', lang: 'en' },
  // Anthropic publishes no feed of its own; this one mirrors anthropic.com/news
  { id: 'anthropic', name: 'Anthropic', home: 'https://www.anthropic.com/news', url: 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml', lang: 'en' },
  { id: 'deepmind', name: 'Google DeepMind', home: 'https://deepmind.google/discover/blog/', url: 'https://deepmind.google/blog/rss.xml', lang: 'en' },
  { id: 'google', name: 'Google AI', home: 'https://blog.google/technology/ai/', url: 'https://blog.google/technology/ai/rss/', lang: 'en' },
  { id: 'huggingface', name: 'Hugging Face', home: 'https://huggingface.co/blog', url: 'https://huggingface.co/blog/feed.xml', lang: 'en' },
  { id: 'mistral', name: 'Mistral AI', home: 'https://mistral.ai/news', url: 'https://mistral.ai/rss.xml', lang: 'en' },
  { id: 'nvidia', name: 'NVIDIA', home: 'https://blogs.nvidia.com/', url: 'https://blogs.nvidia.com/feed/', lang: 'en', filter: true, maxBytes: 600000 },
  { id: 'github', name: 'GitHub Blog', home: 'https://github.blog/ai-and-ml/', url: 'https://github.blog/ai-and-ml/feed/', lang: 'en', maxBytes: 2000000 },

  // ---- Press and community ----
  { id: 'simonw', name: 'Simon Willison', home: 'https://simonwillison.net/', url: 'https://simonwillison.net/atom/everything/', lang: 'en', filter: true },
  { id: 'techcrunch', name: 'TechCrunch', home: 'https://techcrunch.com/category/artificial-intelligence/', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', lang: 'en' },
  { id: 'verge', name: 'The Verge', home: 'https://www.theverge.com/ai-artificial-intelligence', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', lang: 'en' },
  { id: 'mittr', name: 'MIT Technology Review', home: 'https://www.technologyreview.com/topic/artificial-intelligence/', url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed', lang: 'en' },
  { id: 'decoder', name: 'The Decoder', home: 'https://the-decoder.com/', url: 'https://the-decoder.com/feed/', lang: 'en' },
  { id: 'hn', name: 'Hacker News', home: 'https://news.ycombinator.com/', url: 'https://hnrss.org/newest?q=AI+OR+LLM+OR+Claude+OR+GPT+OR+Gemini+OR+agent&points=150', lang: 'en', filter: true },

  // ---- Game development ----
  { id: 'unity', name: 'Unity Blog', home: 'https://unity.com/blog', url: 'https://unity.com/blog/rss', lang: 'en', kind: 'gamedev', filter: true },
  { id: 'godot', name: 'Godot Engine', home: 'https://godotengine.org/blog/', url: 'https://godotengine.org/rss.xml', lang: 'en', kind: 'gamedev', filter: true, maxBytes: 600000 },
  { id: 'gamedeveloper', name: 'Game Developer', home: 'https://www.gamedeveloper.com/', url: 'https://www.gamedeveloper.com/rss.xml', lang: 'en', kind: 'gamedev', filter: true },
  { id: 'hn-gamedev', name: 'Hacker News', home: 'https://news.ycombinator.com/', url: 'https://hnrss.org/newest?q=%22game+dev%22+OR+gamedev+OR+Unity+OR+Godot+OR+Unreal&points=40', lang: 'en', kind: 'gamedev', filter: true },

  // ---- Chinese ----
  { id: 'qbitai', name: '量子位', home: 'https://www.qbitai.com/', url: 'https://www.qbitai.com/feed', lang: 'zh' },
  { id: 'ithome', name: 'IT之家', home: 'https://www.ithome.com/', url: 'https://www.ithome.com/rss/', lang: 'zh', filter: true, maxBytes: 400000 },
  { id: 'infoq', name: 'InfoQ 中文', home: 'https://www.infoq.cn/', url: 'https://www.infoq.cn/feed', lang: 'zh', filter: true },
  { id: 'sspai', name: '少数派', home: 'https://sspai.com/', url: 'https://sspai.com/feed', lang: 'zh', filter: true },

  // ---- Japanese (translated to Chinese) ----
  { id: 'itmedia', name: 'ITmedia AI＋', home: 'https://www.itmedia.co.jp/aiplus/', url: 'https://rss.itmedia.co.jp/rss/2.0/aiplus.xml', lang: 'ja' },
  { id: 'gigazine', name: 'GIGAZINE', home: 'https://gigazine.net/', url: 'https://gigazine.net/news/rss_2.0/', lang: 'ja', filter: true }
]

export const SOURCE_BY_ID = Object.fromEntries(SOURCES.map(source => [source.id, source]))

// Mentions of AI in English, Chinese and Japanese. Bare "model" is left out on
// purpose: game and 3D feeds use it for meshes.
const AI_PATTERN = new RegExp([
  String.raw`\b(?:A\.?I|AGI|LLMs?|GPT[-\w.]*|ChatGPT|Claude|Gemini|Gemma|Llama|Qwen|DeepSeek|Mistral|Grok|Copilot|Cursor|OpenAI|Anthropic|DeepMind|Hugging ?Face)\b`,
  String.raw`\b(?:machine learning|deep learning|neural|diffusion|generative|chatbot|agents?|agentic|MCP|transformer|inference|fine-?tun\w*|language models?|foundation models?|text-to-\w+|embeddings?)\b`,
  '人工智能|大模型|智能体|生成式|机器学习|深度学习|神经网络|具身智能|算力|AIGC',
  '人工知能|機械学習|エージェント|チャットボット|大規模言語'
].join('|'), 'i')

export function mentionsAi(text) {
  return AI_PATTERN.test(text)
}

// The first rule that matches files the item; everything else is "industry"
const CATEGORY_RULES = [
  ['gamedev', /\b(?:games?|gaming|gamedev|Unity|Unreal|Godot|NPCs?|Roblox|Steam)\b|游戏|ゲーム/i],
  ['tools', /\b(?:skills?|agents?|agentic|MCP|SDK|APIs?|CLI|plugins?|extensions?|Copilot|Cursor|Claude Code|Codex|IDE|open[- ]source[d]? tool|framework|library|toolkit)\b|技能|智能体|插件|工具|框架|开源项目|エージェント|ツール/i],
  ['model', /\b(?:GPT-?\d[\w.]*|o\d(?:-\w+)?|Claude (?:Opus|Sonnet|Haiku|Fable|\d)|Gemini \d|Gemma|Llama|Qwen|DeepSeek|Mistral|Grok|Kimi|GLM|weights|checkpoint|(?:language|foundation|frontier|reasoning|video|image|open) models?)\b|大模型|模型|モデル/i],
  ['research', /\b(?:paper|research|researchers|arXiv|benchmark|study|dataset|evaluation)\b|论文|研究|数据集|基准|論文/i]
]

export function categorize(text, source) {
  if (source.kind === 'gamedev') {
    return 'gamedev'
  }
  const rule = CATEGORY_RULES.find(([, pattern]) => pattern.test(text))
  return rule ? rule[0] : 'industry'
}

export const CATEGORIES = ['model', 'tools', 'gamedev', 'research', 'industry']
