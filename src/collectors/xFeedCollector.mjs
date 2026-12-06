import { normalizeAccountOffer } from '../schema.mjs'

/**
 * Compliant X (Twitter) intelligence collector:
 * 1. Official X API v2 Recent Search when X_BEARER_TOKEN env var is configured.
 * 2. Community-curated / PR-submitted JSON intel feed (zero scraping/anti-bot bypass).
 */

export function parseXApiTweets(tweets, source, usdToCny = 7.25) {
  const list = Array.isArray(tweets) ? tweets : []
  const out = []

  for (const tw of list) {
    const text = String(tw.text || '').replace(/\s+/g, ' ').trim()
    const priceMatch =
      text.match(/(?:¥|￥)\s*(\d+(?:\.\d{1,4})?)/) || text.match(/\$\s*(\d+(?:\.\d{1,3})?)/)
    if (!priceMatch) continue
    const isUsd = priceMatch[0].startsWith('$')
    const rawNum = Number(priceMatch[1])
    const priceCny = isUsd ? Math.round(rawNum * usdToCny * 100) / 100 : rawNum

    const product = /claude/i.test(text)
      ? 'Claude 情报'
      : /cursor/i.test(text)
        ? 'Cursor 情报'
        : /gpt-image|image/i.test(text)
          ? 'AI 生图情报'
          : /chatgpt|openai/i.test(text)
            ? 'OpenAI / ChatGPT 情报'
            : 'AI 折扣情报'

    out.push(
      normalizeAccountOffer({
        id: `x-${tw.id}`,
        product,
        vendor: 'X Deal',
        sourceType: 'x',
        sourceName: source.name || 'X (Twitter)',
        form: /api|relay|token/i.test(text) ? '按量 API' : '社媒情报',
        priceCny,
        originalPrice: priceMatch[0],
        billingCycle: '见原帖',
        warranty: '第三方发帖，下单前请自行核验',
        riskLevel: 'medium',
        payment: '见原帖',
        url: tw.id ? `https://x.com/i/web/status/${tw.id}` : '',
        notes: text.slice(0, 140),
        observedAt: tw.created_at || new Date().toISOString(),
        isLiveFetched: true,
      })
    )
  }

  return out
}

export async function collectXFeeds(config, fetchImpl = globalThis.fetch) {
  const usdToCny = Number(config.usdToCny) || 7.25
  const offers = []
  const logs = []

  for (const src of config.xFeeds || []) {
    if (!src.enabled) continue

    if (src.type === 'community-json') {
      const normalized = (src.offers || []).map((o, idx) =>
        normalizeAccountOffer({
          ...o,
          id: o.id || `${src.id}-${idx}`,
          sourceType: 'x',
          isLiveFetched: false,
        })
      )
      offers.push(...normalized)
      logs.push({ sourceId: src.id, sourceName: src.name, status: 'community', count: normalized.length })
      continue
    }

    if (src.type === 'x-api-v2') {
      const token = src.bearerTokenEnv ? process.env[src.bearerTokenEnv] : ''
      if (!token) {
        logs.push({
          sourceId: src.id,
          sourceName: src.name,
          status: 'skipped',
          count: 0,
          error: `未设置 ${src.bearerTokenEnv || 'X_BEARER_TOKEN'}`,
        })
        continue
      }
      try {
        const q = encodeURIComponent(src.query || 'Claude API relay')
        const url = `https://api.x.com/2/tweets/search/recent?max_results=20&tweet.fields=created_at&query=${q}`
        const res = await fetchImpl(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(15_000),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        const parsed = parseXApiTweets(json.data || [], src, usdToCny)
        offers.push(...parsed)
        logs.push({ sourceId: src.id, sourceName: src.name, status: 'ok', count: parsed.length })
      } catch (err) {
        logs.push({
          sourceId: src.id,
          sourceName: src.name,
          status: 'error',
          count: 0,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  return { offers, logs }
}
