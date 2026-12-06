import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  createSubmission,
  getMerchant7dStats,
  listSubmissions,
  listWelfareSites,
  reviewSubmission,
  safeParseJson,
} from './db.mjs'
import { buildOverviewPayload, runFullSyncToDb } from './syncService.mjs'
import { formatHumanBill } from './sotaAggregator.mjs'
import { renderNavigationAppHtml } from './htmlTemplate.mjs'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) throw new Error('PAYLOAD_TOO_LARGE')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  return JSON.parse(raw)
}

function isValidHttpUrl(str) {
  try {
    const u = new URL(String(str || '').trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local') || /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
      return false
    }
    return true
  } catch {
    return false
  }
}

async function probeSubmittedEndpoint(urlStr, fetchImpl = globalThis.fetch) {
  if (!isValidHttpUrl(urlStr)) return { checked: false, reason: '无效公网 URL' }
  const t0 = Date.now()
  try {
    const res = await fetchImpl(urlStr, {
      method: 'GET',
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    })
    const latencyMs = Date.now() - t0
    const ct = String(res.headers.get('content-type') || '').split(';')[0]
    return {
      checked: true,
      ok: res.ok,
      httpStatus: res.status,
      latencyMs,
      contentType: ct,
    }
  } catch (err) {
    return {
      checked: true,
      ok: false,
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function sendStaticFile(res, filePath) {
  try {
    const buf = await fs.readFile(filePath)
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
    res.end(buf)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not Found')
  }
}

export function createRadarServer({
  db,
  config,
  benchWebDir,
  benchJsonPath,
  legacySnapshotPath = '',
  syncIntervalMinutes = 60,
  adminToken = process.env.RADAR_ADMIN_TOKEN || '',
  fetchImpl = globalThis.fetch,
}) {
  let syncInFlight = null
  let nextScheduledAt = null
  let schedulerTimer = null

  async function triggerSync() {
    if (syncInFlight) return syncInFlight
    syncInFlight = runFullSyncToDb({
      db,
      config,
      fetchImpl,
      legacySnapshotPath,
      benchJsonPath,
    }).finally(() => {
      syncInFlight = null
    })
    return syncInFlight
  }

  function startScheduler() {
    if (syncIntervalMinutes <= 0) return
    const ms = Math.max(5, syncIntervalMinutes) * 60 * 1000
    nextScheduledAt = new Date(Date.now() + ms).toISOString()
    schedulerTimer = setInterval(() => {
      nextScheduledAt = new Date(Date.now() + ms).toISOString()
      triggerSync().catch((err) => {
        console.error('[scheduler] sync failed:', err instanceof Error ? err.message : String(err))
      })
    }, ms)
    if (schedulerTimer.unref) schedulerTimer.unref()
  }

  function stopScheduler() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer)
      schedulerTimer = null
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = decodeURIComponent(reqUrl.pathname)
      const method = (req.method || 'GET').toUpperCase()

      // 1. Subpage: Everyday Feel Index v4 (/bench/)
      if (pathname === '/bench' || pathname.startsWith('/bench/')) {
        const rel = pathname.replace(/^\/bench\/?/, '') || 'index.html'
        const safe = path.resolve(benchWebDir, rel)
        if (!safe.startsWith(path.resolve(benchWebDir))) {
          res.writeHead(403)
          res.end('Forbidden')
          return
        }
        return sendStaticFile(res, safe)
      }

      // 2. Main Navigation & Price Radar Hub (SSR/Initial Hydration from SQLite)
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        const overview = buildOverviewPayload(db, benchJsonPath)
        const html = renderNavigationAppHtml({
          overview,
          scheduler: {
            intervalMinutes: syncIntervalMinutes,
            syncing: Boolean(syncInFlight),
            nextScheduledAt,
          },
        })
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
        res.end(html)
        return
      }

      // 3. REST API: GET /api/overview
      if (method === 'GET' && pathname === '/api/overview') {
        const overview = buildOverviewPayload(db, benchJsonPath)
        return sendJson(res, 200, {
          ...overview,
          scheduler: {
            intervalMinutes: syncIntervalMinutes,
            syncing: Boolean(syncInFlight),
            nextScheduledAt,
          },
        })
      }

      // 4. REST API: GET /api/merchants
      if (method === 'GET' && pathname === '/api/merchants') {
        const kind = reqUrl.searchParams.get('kind') || ''
        const sort = reqUrl.searchParams.get('sort') || 'stability'
        let sql = "SELECT * FROM merchants WHERE status = 'approved'"
        const params = []
        if (kind === 'relay' || kind === 'cardshop' || kind === 'official') {
          sql += ' AND kind = ?'
          params.push(kind)
        }
        sql +=
          sort === 'items'
            ? ' ORDER BY active_item_count DESC, stability_score DESC'
            : ' ORDER BY stability_score DESC, active_item_count DESC'

        const rows = db.prepare(sql).all(...params).map((m) => {
          const stats = getMerchant7dStats(db, m.id)
          return {
            id: m.id,
            kind: m.kind,
            name: m.name,
            homepage: m.homepage,
            engine: m.engine,
            endpointUrl: m.endpoint_url,
            paymentMethods: safeParseJson(m.payment_methods, []),
            warrantyPolicy: m.warranty_policy,
            regionNote: m.region_note,
            pricingTransparent: Boolean(m.pricing_transparent),
            stabilityScore: m.stability_score,
            stabilityTier: m.stability_tier,
            stabilityReasons: safeParseJson(m.stability_reasons, []),
            uptime7d: m.uptime_7d,
            avgLatencyMs: m.avg_latency_ms,
            activeItemCount: m.active_item_count,
            lastStatus: m.last_status,
            lastError: m.last_error,
            lastProbedAt: m.last_probed_at,
            probePoints: stats.recentPoints,
          }
        })
        return sendJson(res, 200, { count: rows.length, merchants: rows })
      }

      // 5. REST API: GET /api/offers (Strictly Cleaned Subscription & Card-Shop Offers with vendor, risk & price filters)
      if (method === 'GET' && pathname === '/api/offers') {
        const category = reqUrl.searchParams.get('category') || ''
        const vendor = reqUrl.searchParams.get('vendor') || ''
        const delivery = reqUrl.searchParams.get('delivery_tier') || ''
        const tierKey = reqUrl.searchParams.get('tier_key') || ''
        const riskTier = reqUrl.searchParams.get('risk_tier') || ''
        const maxPrice = Number(reqUrl.searchParams.get('max_price'))
        const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase()
        const inStockOnly = reqUrl.searchParams.get('in_stock') !== '0'
        const includeNoise = reqUrl.searchParams.get('include_noise') === '1'
        const sort = reqUrl.searchParams.get('sort') || 'price'

        let sql = 'SELECT * FROM account_offers WHERE 1=1'
        const params = []
        if (!includeNoise) {
          sql += ' AND is_clean_comparable = 1'
        }
        if (inStockOnly) {
          sql += ' AND in_stock = 1'
        }
        if (category && category !== 'all') {
          sql += ' AND category = ?'
          params.push(category)
        }
        if (vendor && vendor !== 'all') {
          sql += ' AND LOWER(vendor) = ?'
          params.push(vendor.toLowerCase())
        }
        if (delivery && delivery !== 'all') {
          sql += ' AND delivery_tier = ?'
          params.push(delivery)
        }
        if (tierKey && tierKey !== 'all') {
          sql += ' AND tier_key = ?'
          params.push(tierKey)
        }
        if (riskTier === 'stable' || riskTier === 'caution' || riskTier === 'elevated') {
          sql += ' AND risk_tier = ?'
          params.push(riskTier)
        } else if (riskTier === 'safe_or_caution') {
          sql += " AND risk_tier IN ('stable', 'caution')"
        }
        if (Number.isFinite(maxPrice) && maxPrice > 0) {
          sql += ' AND price_cny <= ?'
          params.push(maxPrice)
        }
        if (q) {
          sql += ' AND (LOWER(title) LIKE ? OR LOWER(product) LIKE ? OR LOWER(merchant_name) LIKE ? OR LOWER(vendor) LIKE ?)'
          const like = `%${q}%`
          params.push(like, like, like, like)
        }

        sql +=
          sort === 'risk'
            ? ' ORDER BY risk_score DESC, price_cny ASC LIMIT 300'
            : sort === 'price_desc'
              ? ' ORDER BY price_cny DESC, risk_score DESC LIMIT 300'
              : ' ORDER BY in_stock DESC, price_cny ASC, risk_score DESC LIMIT 300'

        const offers = db.prepare(sql).all(...params).map((o) => ({
          id: o.id,
          merchantId: o.merchant_id,
          merchantName: o.merchant_name,
          sourceType: o.source_type,
          title: o.title,
          product: o.product,
          tierKey: o.tier_key,
          category: o.category,
          vendor: o.vendor,
          deliveryTier: o.delivery_tier,
          deliveryLabel: o.delivery_label,
          isCleanComparable: Boolean(o.is_clean_comparable),
          priceCny: o.price_cny,
          originalPrice: o.original_price,
          officialRefCny: o.official_ref_cny,
          priceDeviationPct: o.price_deviation_pct,
          billingCycle: o.billing_cycle,
          inStock: Boolean(o.in_stock),
          stockCount: o.stock_count,
          stockText: o.stock_text,
          warranty: o.warranty,
          riskScore: o.risk_score,
          riskTier: o.risk_tier,
          riskReasons: safeParseJson(o.risk_reasons, []),
          payment: o.payment,
          region: o.region,
          url: o.url,
          notes: o.notes,
          observedAt: o.observed_at,
        }))
        return sendJson(res, 200, { count: offers.length, offers })
      }

      // 6. REST API: GET /api/relays/models (with model vendor, stability & plain-Chinese consumer bill)
      if (method === 'GET' && pathname === '/api/relays/models') {
        const family = reqUrl.searchParams.get('family') || ''
        const provider = reqUrl.searchParams.get('provider') || ''
        const providerKind = reqUrl.searchParams.get('provider_kind') || ''
        const vendor = (reqUrl.searchParams.get('vendor') || '').trim().toLowerCase()
        const minStability = Number(reqUrl.searchParams.get('min_stability'))
        const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase()

        let sql = `
          SELECT rm.*, m.stability_score, m.stability_tier, m.last_status AS provider_status, m.uptime_7d
          FROM relay_models rm
          LEFT JOIN merchants m ON m.id = rm.provider_id
          WHERE 1=1
        `
        const params = []
        if (family && family !== 'all') {
          sql += ' AND rm.model_family = ?'
          params.push(family)
        }
        if (provider && provider !== 'all') {
          sql += ' AND rm.provider_id = ?'
          params.push(provider)
        }
        if (providerKind === 'relay' || providerKind === 'official') {
          sql += ' AND rm.provider_kind = ?'
          params.push(providerKind)
        }
        if (vendor && vendor !== 'all') {
          const vendorMap = {
            openai: "(LOWER(rm.canonical_model) LIKE '%gpt%' OR LOWER(rm.canonical_model) LIKE 'o3%' OR LOWER(rm.canonical_model) LIKE 'o4%' OR LOWER(rm.canonical_model) LIKE '%sora%')",
            anthropic: "LOWER(rm.canonical_model) LIKE '%claude%'",
            google: "(LOWER(rm.canonical_model) LIKE '%gemini%' OR LOWER(rm.canonical_model) LIKE '%veo%' OR LOWER(rm.canonical_model) LIKE '%banana%')",
            deepseek: "LOWER(rm.canonical_model) LIKE '%deepseek%'",
            xai: "LOWER(rm.canonical_model) LIKE '%grok%'",
            cn: "(LOWER(rm.canonical_model) LIKE '%glm%' OR LOWER(rm.canonical_model) LIKE '%kimi%' OR LOWER(rm.canonical_model) LIKE '%qwen%' OR LOWER(rm.canonical_model) LIKE '%hy4%' OR LOWER(rm.canonical_model) LIKE '%seed%')",
          }
          if (vendorMap[vendor]) sql += ` AND ${vendorMap[vendor]}`
        }
        if (Number.isFinite(minStability) && minStability > 0) {
          sql += " AND (rm.provider_kind = 'official' OR COALESCE(m.stability_score, 75) >= ?)"
          params.push(minStability)
        }
        if (q) {
          sql += ' AND (LOWER(rm.model_id) LIKE ? OR LOWER(rm.canonical_model) LIKE ? OR LOWER(rm.provider_name) LIKE ?)'
          const like = `%${q}%`
          params.push(like, like, like)
        }
        sql += ' ORDER BY COALESCE(rm.blended_cny_1m, rm.per_request_cny, 99999) ASC LIMIT 350'

        const models = db.prepare(sql).all(...params).map((r) => {
          const bill = formatHumanBill({
            inputCny1M: r.input_cny_1m,
            outputCny1M: r.output_cny_1m,
            perRequestCny: r.per_request_cny,
            category: r.category,
          })
          return {
            id: r.id,
            providerId: r.provider_id,
            providerName: r.provider_name,
            providerKind: r.provider_kind,
            providerStatus: r.provider_status || 'ok',
            providerStability: r.stability_score ?? (r.provider_kind === 'official' ? 98 : 75),
            providerStabilityTier: r.stability_tier || (r.provider_kind === 'official' ? 'stable' : 'caution'),
            uptime7d: r.uptime_7d ?? r.availability_7d,
            model: r.model_id,
            canonicalModel: r.canonical_model,
            modelFamily: r.model_family,
            category: r.category,
            inputCnyPer1M: r.input_cny_1m,
            outputCnyPer1M: r.output_cny_1m,
            blendedCnyPer1M: r.blended_cny_1m,
            perRequestCny: r.per_request_cny,
            unit: r.unit,
            humanBillShort: bill.short,
            humanBillDetail: bill.detail,
            contextWindow: r.context_window,
            paymentMethods: safeParseJson(r.payment_methods, []),
            homepage: r.homepage,
            note: r.note,
            observedAt: r.observed_at,
          }
        })
        return sendJson(res, 200, { count: models.length, models })
      }

      // 6b. REST API: GET /api/welfare (MIT open-source free-credit coding relays)
      if (method === 'GET' && pathname === '/api/welfare') {
        const sites = listWelfareSites(db)
        return sendJson(res, 200, { count: sites.length, sites })
      }

      // 7. REST API: GET /api/history (Real SQLite time-series for price curves & probe logs)
      if (method === 'GET' && pathname === '/api/history') {
        const entityType = reqUrl.searchParams.get('entity_type') || 'account_tier'
        const entityKey = reqUrl.searchParams.get('entity_key') || 'chatgpt-plus'
        const merchantId = reqUrl.searchParams.get('merchant_id') || ''

        if (merchantId) {
          const stats = getMerchant7dStats(db, merchantId)
          return sendJson(res, 200, { merchantId, ...stats })
        }
        const points = db
          .prepare(
            `SELECT price_cny, merchant_id, in_stock, recorded_at
             FROM price_history
             WHERE entity_type = ? AND entity_key = ?
             ORDER BY recorded_at ASC
             LIMIT 90`
          )
          .all(entityType, entityKey)
        return sendJson(res, 200, { entityType, entityKey, points })
      }

      // 8. REST API: Merchant Self-Service Submission Queue (POST & GET /api/submissions)
      if (method === 'GET' && pathname === '/api/submissions') {
        const items = listSubmissions(db, { includeContact: false })
        return sendJson(res, 200, { count: items.length, submissions: items })
      }

      if (method === 'POST' && pathname === '/api/submissions') {
        const body = await readJsonBody(req)
        const kind = body.kind === 'relay' || body.kind === 'cardshop' ? body.kind : ''
        const name = String(body.name || '').trim().slice(0, 60)
        const homepage = String(body.homepage || '').trim().slice(0, 200)
        const pricingEndpoint = String(body.pricingEndpoint || '').trim().slice(0, 240)
        const engineHint = String(body.engineHint || '').trim().slice(0, 40)
        const paymentMethods = String(body.paymentMethods || '').trim().slice(0, 80)
        const warrantyPolicy = String(body.warrantyPolicy || '').trim().slice(0, 160)
        const contact = String(body.contact || '').trim().slice(0, 100)
        const notes = String(body.notes || '').trim().slice(0, 300)

        if (!kind || name.length < 2 || !isValidHttpUrl(homepage)) {
          return sendJson(res, 400, {
            ok: false,
            error: '请填写完整的商家类型（中转站/号商）、商家名称与有效公网主页地址（https://...）。',
          })
        }
        if (pricingEndpoint && !isValidHttpUrl(pricingEndpoint)) {
          return sendJson(res, 400, { ok: false, error: '公开价目接口地址必须为有效公网 HTTP/HTTPS 链接。' })
        }

        const probeTarget = pricingEndpoint || homepage
        const probePreview = body.skipProbe ? { checked: false } : await probeSubmittedEndpoint(probeTarget, fetchImpl)
        const id = createSubmission(db, {
          kind,
          name,
          homepage,
          pricingEndpoint,
          engineHint,
          paymentMethods,
          warrantyPolicy,
          contact,
          notes,
          probePreview,
        })
        return sendJson(res, 201, {
          ok: true,
          id,
          status: 'pending',
          probePreview,
          message: '入驻申请已写入数据库待审核队列，审核通过后将纳入定时抓取与稳健度监测。',
        })
      }

      // 9. REST API: Admin review submission
      const reviewMatch = pathname.match(/^\/api\/admin\/submissions\/(\d+)\/review$/)
      if (method === 'POST' && reviewMatch) {
        if (adminToken) {
          const authHeader = String(req.headers['x-admin-token'] || req.headers.authorization || '').replace(/^Bearer\s+/i, '')
          if (authHeader !== adminToken) {
            return sendJson(res, 401, { ok: false, error: 'Unauthorized' })
          }
        }
        const body = await readJsonBody(req)
        const updated = reviewSubmission(db, Number(reviewMatch[1]), {
          status: body.status,
          reviewNote: body.reviewNote || '',
        })
        if (!updated) return sendJson(res, 404, { ok: false, error: 'Submission not found' })
        return sendJson(res, 200, { ok: true, id: Number(reviewMatch[1]), status: body.status })
      }

      // 10. REST API: Manual trigger sync (POST /api/sync)
      if (method === 'POST' && pathname === '/api/sync') {
        const overview = await triggerSync()
        return sendJson(res, 200, { ok: true, syncedAt: overview.lastSyncedAt, summary: overview.summary })
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'Not Found' }))
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }))
    }
  })

  return { server, triggerSync, startScheduler, stopScheduler }
}
