import { normalizeAccountOffer } from '../schema.mjs'
import { collectAllRelays } from './relayApiCollector.mjs'
import { collectTelegramChannels } from './telegramCollector.mjs'
import { collectCardShops } from './cardShopCollector.mjs'
import { collectXFeeds } from './xFeedCollector.mjs'

const SPOTLIGHT_SPECS = [
  { key: 'chatgpt-plus', label: 'ChatGPT Plus', category: 'chatgpt', match: (o) => o.product === 'ChatGPT Plus' && o.billingCycle === '月付' && o.priceCny >= 30 },
  { key: 'chatgpt-pro-5x', label: 'ChatGPT Pro 5x ($100)', category: 'chatgpt', match: (o) => o.product === 'ChatGPT Pro 5x ($100)' && o.priceCny >= 100 },
  { key: 'chatgpt-pro-20x', label: 'ChatGPT Pro 20x ($200)', category: 'chatgpt', match: (o) => o.product === 'ChatGPT Pro 20x ($200)' && o.priceCny >= 200 },
  { key: 'claude-pro', label: 'Claude Pro', category: 'claude', match: (o) => o.product === 'Claude Pro' && o.billingCycle === '月付' && o.priceCny >= 50 },
  { key: 'claude-max', label: 'Claude Max 5x / 20x', category: 'claude', match: (o) => /Claude Max/i.test(o.product) && o.form !== '按量 API' && o.priceCny >= 150 },
  { key: 'gemini-pro-ultra', label: 'Gemini Pro / Ultra', category: 'gemini', match: (o) => /Gemini/i.test(o.product) && o.priceCny >= 10 },
  { key: 'cursor', label: 'Cursor Pro / AI IDE', category: 'cursor', match: (o) => o.category === 'cursor' && !/普通成品号/.test(o.product) && o.priceCny >= 10 },
  { key: 'codex', label: 'Codex 点数 / 接码', category: 'codex', match: (o) => o.category === 'codex' && o.priceCny >= 1 },
]

function buildSpotlights(offers) {
  const liveCardOffers = offers.filter((o) => o.sourceType === 'cardshop' && o.isLiveFetched && o.inStock && o.priceCny !== null)
  return SPOTLIGHT_SPECS.map((spec) => {
    const matched = liveCardOffers.filter(spec.match).sort((a, b) => a.priceCny - b.priceCny)
    const merchants = new Set(matched.map((m) => m.sourceId))
    const best = matched[0] || null
    return {
      key: spec.key,
      label: spec.label,
      category: spec.category,
      lowestCny: best ? best.priceCny : null,
      lowestMerchant: best ? best.sourceName : null,
      lowestForm: best ? best.form : null,
      lowestUrl: best ? best.url : null,
      offerCount: matched.length,
      merchantCount: merchants.size,
    }
  })
}

export async function runAllCollectors(config, fetchImpl = globalThis.fetch) {
  const [relays, tg, cardShops, xFeeds] = await Promise.all([
    collectAllRelays(config, fetchImpl),
    collectTelegramChannels(config, fetchImpl),
    collectCardShops(config, fetchImpl),
    collectXFeeds(config, fetchImpl),
  ])

  const officialOffers = (config.officialSubscriptions || []).map((o) =>
    normalizeAccountOffer({ ...o, sourceType: 'official', sourceId: o.id, engine: 'official', isLiveFetched: false })
  )

  const accountOffers = [
    ...officialOffers,
    ...cardShops.offers,
    ...tg.offers,
    ...xFeeds.offers,
  ].sort((a, b) => {
    if (a.inStock !== b.inStock) return a.inStock ? -1 : 1
    return (a.priceCny ?? 999999) - (b.priceCny ?? 999999)
  })

  const liveCardMerchants = cardShops.logs.filter((l) => l.status === 'ok' && l.count > 0)
  const liveCardSkus = cardShops.offers.filter((o) => o.isLiveFetched)
  const inStockLiveSkus = liveCardSkus.filter((o) => o.inStock)
  const liveRelays = relays.logs.filter((l) => l.status === 'ok' && l.count > 0)

  return {
    schemaVersion: '2.0',
    generatedAt: new Date().toISOString(),
    usdToCny: Number(config.usdToCny) || 7.25,
    summary: {
      liveCardShopCount: liveCardMerchants.length,
      totalConfiguredCardShops: cardShops.logs.length,
      liveCardSkuCount: liveCardSkus.length,
      inStockLiveSkuCount: inStockLiveSkus.length,
      totalOffers: accountOffers.length,
      liveRelayCount: liveRelays.length,
      relayModelCount: relays.models.length,
    },
    spotlights: buildSpotlights(accountOffers),
    officialRegionComparison: config.officialRegionComparison || [],
    collectorLogs: [
      ...cardShops.logs,
      ...relays.logs,
      ...tg.logs,
      ...xFeeds.logs,
    ],
    accountOffers,
    relayModels: relays.models,
  }
}
