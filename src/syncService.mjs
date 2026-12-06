import fs from 'node:fs/promises'
import { normalizeAccountOffer } from './schema.mjs'
import { collectAllRelays } from './collectors/relayApiCollector.mjs'
import { collectCardShops } from './collectors/cardShopCollector.mjs'
import { collectTelegramChannels } from './collectors/telegramCollector.mjs'
import { collectXFeeds } from './collectors/xFeedCollector.mjs'
import {
  collectArtificialAnalysisMit,
  collectWelfareMitDirectory,
} from './collectors/externalBenchAndWelfareCollector.mjs'
import {
  cleanAndClassifyOffer,
  canonicalizeModelMeta,
  computeMerchantStability,
  computeOfferRisk,
  OFFICIAL_TIER_REFS_CNY,
} from './cleanerAndRisk.mjs'
import {
  appendPriceHistoryPoints,
  getMerchant7dStats,
  listWelfareSites,
  recordProbeLog,
  replaceOffersForMerchant,
  replaceRelayModelsForProvider,
  replaceWelfareSites,
  safeParseJson,
  setMeta,
  upsertChangelogEvents,
  upsertMerchant,
} from './db.mjs'
import { buildConsumerSotaBundle } from './sotaAggregator.mjs'

/**
 * Runs a full live synchronization across all configured relays, official registries,
 * card shops, Telegram and X feeds, persists cleaned rows, 7-day probe logs,
 * price history points, and model changelog into SQLite.
 */
export async function runFullSyncToDb({
  db,
  config,
  fetchImpl = globalThis.fetch,
  legacySnapshotPath = '',
  benchJsonPath = '',
}) {
  const syncedAt = new Date().toISOString()
  const [relays, cardShops, tg, xFeeds, aaMit, welfareMit] = await Promise.all([
    collectAllRelays(config, fetchImpl),
    collectCardShops(config, fetchImpl),
    collectTelegramChannels(config, fetchImpl),
    collectXFeeds(config, fetchImpl),
    collectArtificialAnalysisMit(fetchImpl),
    collectWelfareMitDirectory(fetchImpl),
  ])

  if (aaMit.ok) {
    setMeta(db, 'aaBenchSnapshot', {
      snapshotDate: aaMit.snapshotDate,
      imageTop: aaMit.imageTop,
      videoTop: aaMit.videoTop,
      llmTop: aaMit.llmMetrics.slice(0, 20),
    })
  }
  if (welfareMit.ok && welfareMit.items.length > 0) {
    replaceWelfareSites(db, welfareMit.items)
  }

  // Load legacy snapshot as fallback ONLY for models of a relay that is currently experiencing transient 522/timeout
  // while STILL honestly recording its live probe failure!
  let legacyRelayByProvider = new Map()
  if (legacySnapshotPath) {
    try {
      const rawSnap = JSON.parse(await fs.readFile(legacySnapshotPath, 'utf8'))
      for (const m of rawSnap.relayModels || []) {
        const list = legacyRelayByProvider.get(m.providerId) || []
        list.push(m)
        legacyRelayByProvider.set(m.providerId, list)
      }
    } catch {
      // ignore if no legacy snapshot exists
    }
  }

  const historyPoints = []
  const changelogEvents = [...(relays.changelogEvents || [])]

  // 1. Persist official subscriptions baseline
  const officialOffersRaw = (config.officialSubscriptions || []).map((o) =>
    normalizeAccountOffer({ ...o, sourceType: 'official', sourceId: 'official-baseline', engine: 'official', isLiveFetched: false })
  )
  const officialClean = officialOffersRaw.map((raw) => {
    const cleaned = cleanAndClassifyOffer(raw)
    const risk = computeOfferRisk(cleaned, 98)
    return {
      ...cleaned,
      merchantId: 'official-baseline',
      merchantName: raw.sourceName,
      riskScore: risk.score,
      riskTier: risk.tier,
      riskReasons: risk.reasons,
      observedAt: syncedAt,
    }
  })
  upsertMerchant(db, {
    id: 'official-baseline',
    kind: 'official',
    name: '官方直购基准 (OpenAI / Anthropic / Google / Cursor / xAI)',
    homepage: 'https://openai.com',
    engine: 'official',
    paymentMethods: ['外币卡', 'Apple Pay', 'Google Play'],
    warrantyPolicy: '官方账单直保',
    pricingTransparent: true,
    stabilityScore: 98,
    stabilityTier: 'stable',
    stabilityReasons: ['官方源头直购正价基线'],
    uptime7d: 100,
    activeItemCount: officialClean.length,
    lastStatus: 'ok',
    lastProbedAt: syncedAt,
  })
  replaceOffersForMerchant(db, 'official-baseline', officialClean)

  // 2. Persist API Relays & Official Registries (models.dev)
  for (const item of relays.bySource) {
    const src = item.source
    const log = item.log
    recordProbeLog(db, {
      merchantId: src.id,
      status: log.status,
      httpStatus: log.httpStatus,
      latencyMs: log.latencyMs,
      itemCount: log.count,
      errorMsg: log.error || '',
      probedAt: syncedAt,
    })

    if (src.type === 'models-dev') {
      // Split models.dev into official provider rows in relay_models
      const byOfficialProv = new Map()
      for (const m of item.models) {
        const list = byOfficialProv.get(m.providerId) || []
        list.push(m)
        byOfficialProv.set(m.providerId, list)
      }
      for (const [provId, list] of byOfficialProv.entries()) {
        replaceRelayModelsForProvider(db, provId, list)
      }
      const stats = getMerchant7dStats(db, src.id)
      const stab = computeMerchantStability({
        kind: 'official',
        uptime7d: stats.uptime7d,
        avgLatencyMs: stats.avgLatencyMs,
        lastStatus: log.status,
        pricingTransparent: true,
        activeItemCount: item.models.length,
        paymentMethods: src.paymentMethods,
        warrantyPolicy: '官方公开文档基准',
      })
      upsertMerchant(db, {
        id: src.id,
        kind: 'official',
        name: src.name,
        homepage: src.homepage,
        engine: src.type,
        endpointUrl: src.pricingUrl,
        paymentMethods: src.paymentMethods,
        regionNote: src.regionNote,
        pricingTransparent: true,
        stabilityScore: stab.score,
        stabilityTier: stab.tier,
        stabilityReasons: stab.reasons,
        uptime7d: stats.uptime7d,
        avgLatencyMs: stats.avgLatencyMs,
        activeItemCount: item.models.length,
        lastStatus: log.status,
        lastError: log.error || '',
        lastProbedAt: syncedAt,
      })
      continue
    }

    let modelsToSave = item.models
    if (log.status === 'ok' && modelsToSave.length > 0) {
      replaceRelayModelsForProvider(db, src.id, modelsToSave)
    } else {
      // Keep existing DB models if already present, else seed last-known-good from legacy snapshot if available
      const existingCount = db.prepare('SELECT COUNT(*) AS c FROM relay_models WHERE provider_id = ?').get(src.id)?.c || 0
      if (existingCount === 0 && legacyRelayByProvider.has(src.id)) {
        const seeded = legacyRelayByProvider.get(src.id).map((m) => {
          const meta = canonicalizeModelMeta(m.model, m.category)
          const blended =
            m.inputCnyPer1M !== null && m.outputCnyPer1M !== null
              ? Math.round((m.inputCnyPer1M * 0.75 + m.outputCnyPer1M * 0.25) * 10000) / 10000
              : null
          return {
            ...m,
            id: `${src.id}::${m.model}`,
            providerKind: 'relay',
            canonicalModel: meta.canonicalModel,
            category: meta.category,
            modelFamily: meta.modelFamily,
            blendedCnyPer1M: blended,
            note: `${m.note || ''}（当前探活波动，显示最近一次有效快照）`.trim(),
            observedAt: syncedAt,
          }
        })
        replaceRelayModelsForProvider(db, src.id, seeded)
        modelsToSave = seeded
      }
    }

    const activeCount = db.prepare('SELECT COUNT(*) AS c FROM relay_models WHERE provider_id = ?').get(src.id)?.c || 0
    const stats = getMerchant7dStats(db, src.id)
    const stab = computeMerchantStability({
      kind: 'relay',
      uptime7d: stats.uptime7d,
      avgLatencyMs: stats.avgLatencyMs,
      lastStatus: log.status,
      pricingTransparent: true,
      activeItemCount: activeCount,
      paymentMethods: src.paymentMethods,
      warrantyPolicy: src.regionNote || '公开价目按量计费',
    })

    upsertMerchant(db, {
      id: src.id,
      kind: 'relay',
      name: src.name,
      homepage: src.homepage,
      engine: src.type,
      endpointUrl: src.pricingUrl,
      statusUrl: src.statusUrl || src.healthUrl || '',
      paymentMethods: src.paymentMethods || [],
      warrantyPolicy: '按量计费 · 公开接口价目',
      regionNote: src.regionNote || '',
      pricingTransparent: true,
      stabilityScore: stab.score,
      stabilityTier: stab.tier,
      stabilityReasons: stab.reasons,
      uptime7d: stats.uptime7d,
      avgLatencyMs: stats.avgLatencyMs,
      activeItemCount: activeCount,
      lastStatus: log.status,
      lastError: log.error || '',
      lastProbedAt: syncedAt,
    })

    // Record price history points for flagship models when live ok
    if (log.status === 'ok') {
      for (const m of modelsToSave.slice(0, 12)) {
        const p = m.blendedCnyPer1M || m.perRequestCny
        if (p && p > 0) {
          historyPoints.push({
            entityType: 'relay_model',
            entityKey: m.canonicalModel,
            merchantId: src.id,
            priceCny: p,
            inStock: true,
            recordedAt: syncedAt,
          })
        }
      }
    }
  }

  // 3. Persist Card-Shop Merchants & Strictly Cleaned Offers
  for (const item of cardShops.bySource || []) {
    const src = item.source
    const log = item.log
    recordProbeLog(db, {
      merchantId: src.id,
      status: log.status,
      httpStatus: log.httpStatus,
      latencyMs: log.latencyMs,
      itemCount: log.count,
      errorMsg: log.error || '',
      probedAt: syncedAt,
    })

    const cleanedRaw = item.offers.map((o) => cleanAndClassifyOffer(o))
    const anomalyCount = cleanedRaw.filter((o) => Boolean(o.anomalyNote)).length
    const anomalyRatio = cleanedRaw.length ? anomalyCount / cleanedRaw.length : 0
    const stats = getMerchant7dStats(db, src.id)
    const payList = String(src.payment || '支付宝 / 微信').split(/[\/、,]+/).map((s) => s.trim()).filter(Boolean)
    const sampleWarranty = cleanedRaw.find((o) => o.warranty && !o.warranty.includes('为准'))?.warranty || '以商品详情页售后口径为准'

    const stab = computeMerchantStability({
      kind: 'cardshop',
      uptime7d: stats.uptime7d,
      avgLatencyMs: stats.avgLatencyMs,
      lastStatus: log.status,
      pricingTransparent: src.type !== 'html-pattern',
      activeItemCount: cleanedRaw.filter((o) => o.inStock).length,
      paymentMethods: payList,
      warrantyPolicy: sampleWarranty,
      anomalyRatio,
    })

    upsertMerchant(db, {
      id: src.id,
      kind: 'cardshop',
      name: src.name,
      homepage: src.url,
      engine: src.type,
      endpointUrl: src.url,
      paymentMethods: payList,
      warrantyPolicy: sampleWarranty,
      pricingTransparent: src.type !== 'html-pattern',
      stabilityScore: stab.score,
      stabilityTier: stab.tier,
      stabilityReasons: stab.reasons,
      uptime7d: stats.uptime7d,
      avgLatencyMs: stats.avgLatencyMs,
      activeItemCount: cleanedRaw.filter((o) => o.inStock && o.isCleanComparable).length,
      lastStatus: log.status,
      lastError: log.error || '',
      lastProbedAt: syncedAt,
    })

    if (log.status === 'ok' && cleanedRaw.length > 0) {
      const scoredOffers = cleanedRaw.map((o) => {
        const risk = computeOfferRisk(o, stab.score)
        return {
          ...o,
          merchantId: src.id,
          merchantName: src.name,
          riskScore: risk.score,
          riskTier: risk.tier,
          riskReasons: risk.reasons,
          observedAt: syncedAt,
        }
      })
      replaceOffersForMerchant(db, src.id, scoredOffers)
    }
  }

  // 4. Record clean dedicated-tier minimum price history points & detect real price drops!
  for (const tierKey of Object.keys(OFFICIAL_TIER_REFS_CNY)) {
    const bestDed = db
      .prepare(
        `SELECT merchant_id, merchant_name, price_cny
         FROM account_offers
         WHERE tier_key = ? AND is_clean_comparable = 1 AND in_stock = 1
           AND delivery_tier IN ('dedicated_topup', 'dedicated_account', 'cdk_code')
         ORDER BY price_cny ASC LIMIT 1`
      )
      .get(tierKey)
    if (bestDed) {
      const prevPoint = db
        .prepare(
          `SELECT price_cny FROM price_history
           WHERE entity_type = 'account_tier' AND entity_key = ?
           ORDER BY recorded_at DESC LIMIT 1`
        )
        .get(tierKey)
      historyPoints.push({
        entityType: 'account_tier',
        entityKey: tierKey,
        merchantId: bestDed.merchant_id,
        priceCny: bestDed.price_cny,
        inStock: true,
        recordedAt: syncedAt,
      })
      if (prevPoint && bestDed.price_cny < prevPoint.price_cny * 0.94) {
        const label = OFFICIAL_TIER_REFS_CNY[tierKey].label
        changelogEvents.push({
          id: `drop-${tierKey}-${syncedAt.slice(0, 10)}`,
          eventType: 'price_drop',
          vendor: OFFICIAL_TIER_REFS_CNY[tierKey].vendor,
          modelName: label,
          summary: `${label} 独享最低价回落至 ¥${bestDed.price_cny}（上次 ¥${prevPoint.price_cny}，渠道：${bestDed.merchant_name}）`,
          sourceUrl: '#offers',
          publishedAt: syncedAt.slice(0, 10),
        })
      }
    }
  }

  appendPriceHistoryPoints(db, historyPoints)
  upsertChangelogEvents(db, changelogEvents)

  // Save officialRegionComparison + sync metadata
  setMeta(db, 'officialRegionComparison', config.officialRegionComparison || [])
  setMeta(db, 'usdToCny', Number(config.usdToCny) || 7.25)
  setMeta(db, 'lastSyncedAt', syncedAt)

  return buildOverviewPayload(db, benchJsonPath)
}

/**
 * Builds clean Spotlight cards strictly separating Dedicated Lowest vs Shared Carpool reference!
 */
export function buildCleanSpotlights(db) {
  const keys = [
    'chatgpt-plus',
    'chatgpt-pro-5x',
    'chatgpt-pro-20x',
    'claude-pro',
    'claude-max-5x',
    'claude-max-20x',
    'gemini-pro',
    'gemini-ultra',
    'cursor-pro',
    'supergrok',
  ]

  return keys.map((tierKey) => {
    const ref = OFFICIAL_TIER_REFS_CNY[tierKey]
    const dedRows = db
      .prepare(
        `SELECT merchant_id, merchant_name, price_cny, delivery_label, risk_score, url
         FROM account_offers
         WHERE tier_key = ? AND is_clean_comparable = 1 AND in_stock = 1
           AND delivery_tier IN ('dedicated_topup', 'dedicated_account', 'cdk_code')
         ORDER BY price_cny ASC`
      )
      .all(tierKey)

    const sharedRows = db
      .prepare(
        `SELECT merchant_id, merchant_name, price_cny, delivery_label, risk_score, url
         FROM account_offers
         WHERE tier_key = ? AND is_clean_comparable = 1 AND in_stock = 1
           AND delivery_tier = 'shared_pool'
         ORDER BY price_cny ASC`
      )
      .all(tierKey)

    const bestDed = dedRows[0] || null
    const bestShared = sharedRows[0] || null
    const merchants = new Set([...dedRows, ...sharedRows].map((r) => r.merchant_id))
    const history = db
      .prepare(
        `SELECT price_cny, recorded_at FROM price_history
         WHERE entity_type = 'account_tier' AND entity_key = ?
         ORDER BY recorded_at DESC LIMIT 14`
      )
      .all(tierKey)
      .reverse()

    return {
      tierKey,
      label: ref.label,
      category: ref.category,
      vendor: ref.vendor,
      officialRefCny: ref.refCny,
      dedicatedLowestCny: bestDed ? bestDed.price_cny : null,
      dedicatedMerchant: bestDed ? bestDed.merchant_name : null,
      dedicatedForm: bestDed ? bestDed.delivery_label : null,
      dedicatedRiskScore: bestDed ? bestDed.risk_score : null,
      dedicatedUrl: bestDed ? bestDed.url : null,
      sharedLowestCny: bestShared ? bestShared.price_cny : null,
      sharedMerchant: bestShared ? bestShared.merchant_name : null,
      offerCount: dedRows.length + sharedRows.length,
      merchantCount: merchants.size,
      history,
    }
  })
}

export function buildOverviewPayload(db, benchJsonPath = '') {
  const relayMerchants = db.prepare("SELECT * FROM merchants WHERE kind = 'relay' AND status = 'approved'").all()
  const cardMerchants = db.prepare("SELECT * FROM merchants WHERE kind = 'cardshop' AND status = 'approved'").all()
  const cleanOffersCount = db.prepare('SELECT COUNT(*) AS c FROM account_offers WHERE is_clean_comparable = 1 AND in_stock = 1').get()?.c || 0
  const filteredNoiseCount = db.prepare('SELECT COUNT(*) AS c FROM account_offers WHERE is_clean_comparable = 0').get()?.c || 0
  const relayModelsCount = db.prepare('SELECT COUNT(*) AS c FROM relay_models').get()?.c || 0
  const pendingSubsCount = db.prepare("SELECT COUNT(*) AS c FROM merchant_submissions WHERE status = 'pending'").get()?.c || 0
  const probeLogsCount = db.prepare('SELECT COUNT(*) AS c FROM probe_logs').get()?.c || 0

  const changelog = db
    .prepare('SELECT * FROM model_changelog ORDER BY published_at DESC, id DESC LIMIT 14')
    .all()
    .map((r) => ({
      id: r.id,
      eventType: r.event_type,
      vendor: r.vendor,
      modelName: r.model_name,
      summary: r.summary,
      sourceUrl: r.source_url,
      publishedAt: r.published_at,
    }))

  const sotaBundle = buildConsumerSotaBundle(db, benchJsonPath)
  const welfareSites = listWelfareSites(db)

  return {
    schemaVersion: '4.0',
    lastSyncedAt: db.prepare("SELECT value FROM meta_kv WHERE key = 'lastSyncedAt'").get()?.value || new Date().toISOString(),
    usdToCny: safeParseJson(db.prepare("SELECT value FROM meta_kv WHERE key = 'usdToCny'").get()?.value, 7.25),
    summary: {
      liveRelayCount: relayMerchants.filter((m) => m.last_status === 'ok').length,
      totalRelayCount: relayMerchants.length,
      liveCardShopCount: cardMerchants.filter((m) => m.last_status === 'ok').length,
      totalCardShopCount: cardMerchants.length,
      cleanOffersCount,
      filteredNoiseCount,
      relayModelsCount,
      pendingSubmissionsCount: pendingSubsCount,
      probeLogsCount,
      welfareOnlineCount: welfareSites.filter((w) => w.apiOnline).length,
    },
    sotaMatrix: sotaBundle.sotaMatrix,
    scenarioGuides: sotaBundle.scenarioGuides,
    officialQuickLinks: sotaBundle.officialQuickLinks,
    aaSnapshotDate: sotaBundle.aaSnapshotDate,
    spotlights: buildCleanSpotlights(db),
    officialRegionComparison: safeParseJson(
      db.prepare("SELECT value FROM meta_kv WHERE key = 'officialRegionComparison'").get()?.value,
      []
    ),
    changelog,
    welfareSites: welfareSites.slice(0, 12),
  }
}
