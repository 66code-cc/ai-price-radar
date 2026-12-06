import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function openRadarDb(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  }
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS merchants (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      homepage TEXT DEFAULT '',
      engine TEXT DEFAULT '',
      endpoint_url TEXT DEFAULT '',
      status_url TEXT DEFAULT '',
      payment_methods TEXT DEFAULT '[]',
      warranty_policy TEXT DEFAULT '',
      region_note TEXT DEFAULT '',
      pricing_transparent INTEGER DEFAULT 0,
      status TEXT DEFAULT 'approved',
      stability_score INTEGER DEFAULT 70,
      stability_tier TEXT DEFAULT 'caution',
      stability_reasons TEXT DEFAULT '[]',
      uptime_7d REAL DEFAULT NULL,
      avg_latency_ms INTEGER DEFAULT NULL,
      active_item_count INTEGER DEFAULT 0,
      last_status TEXT DEFAULT 'pending',
      last_error TEXT DEFAULT '',
      last_probed_at TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_offers (
      id TEXT PRIMARY KEY,
      merchant_id TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      title TEXT NOT NULL,
      product TEXT NOT NULL,
      tier_key TEXT NOT NULL,
      category TEXT NOT NULL,
      vendor TEXT NOT NULL,
      delivery_tier TEXT NOT NULL,
      delivery_label TEXT NOT NULL,
      is_clean_comparable INTEGER DEFAULT 1,
      price_cny REAL,
      original_price TEXT DEFAULT '',
      official_ref_cny REAL DEFAULT NULL,
      price_deviation_pct REAL DEFAULT NULL,
      billing_cycle TEXT DEFAULT '月付',
      in_stock INTEGER DEFAULT 1,
      stock_count INTEGER DEFAULT NULL,
      stock_text TEXT DEFAULT '',
      warranty TEXT DEFAULT '',
      risk_score INTEGER DEFAULT 70,
      risk_tier TEXT DEFAULT 'caution',
      risk_reasons TEXT DEFAULT '[]',
      payment TEXT DEFAULT '',
      region TEXT DEFAULT '',
      url TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_live_fetched INTEGER DEFAULT 0,
      observed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_offers_cat ON account_offers(category, is_clean_comparable, in_stock);
    CREATE INDEX IF NOT EXISTS idx_offers_tier ON account_offers(tier_key, delivery_tier, price_cny);
    CREATE INDEX IF NOT EXISTS idx_offers_merchant ON account_offers(merchant_id);

    CREATE TABLE IF NOT EXISTS relay_models (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      provider_kind TEXT NOT NULL,
      model_id TEXT NOT NULL,
      canonical_model TEXT NOT NULL,
      model_family TEXT NOT NULL,
      category TEXT NOT NULL,
      input_cny_1m REAL,
      output_cny_1m REAL,
      blended_cny_1m REAL,
      per_request_cny REAL,
      unit TEXT DEFAULT '1M tokens',
      context_window INTEGER DEFAULT NULL,
      availability_7d REAL DEFAULT NULL,
      payment_methods TEXT DEFAULT '[]',
      homepage TEXT DEFAULT '',
      note TEXT DEFAULT '',
      observed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_relay_provider ON relay_models(provider_id);
    CREATE INDEX IF NOT EXISTS idx_relay_family ON relay_models(model_family, category, blended_cny_1m);
    CREATE INDEX IF NOT EXISTS idx_relay_canonical ON relay_models(canonical_model);

    CREATE TABLE IF NOT EXISTS probe_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id TEXT NOT NULL,
      status TEXT NOT NULL,
      http_status INTEGER DEFAULT NULL,
      latency_ms INTEGER DEFAULT NULL,
      item_count INTEGER DEFAULT 0,
      error_msg TEXT DEFAULT '',
      probed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_probe_merchant_time ON probe_logs(merchant_id, probed_at DESC);

    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      price_cny REAL NOT NULL,
      in_stock INTEGER DEFAULT 1,
      recorded_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_history_lookup ON price_history(entity_type, entity_key, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS merchant_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      homepage TEXT NOT NULL,
      pricing_endpoint TEXT DEFAULT '',
      engine_hint TEXT DEFAULT '',
      payment_methods TEXT DEFAULT '',
      warranty_policy TEXT DEFAULT '',
      contact TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      probe_preview_json TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending',
      review_note TEXT DEFAULT '',
      submitted_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS model_changelog (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      vendor TEXT NOT NULL,
      model_name TEXT NOT NULL,
      summary TEXT NOT NULL,
      source_url TEXT DEFAULT '',
      published_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_changelog_date ON model_changelog(published_at DESC);

    CREATE TABLE IF NOT EXISTS welfare_sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      home_url TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      credit_summary TEXT DEFAULT '',
      tags TEXT DEFAULT '[]',
      api_online INTEGER DEFAULT 0,
      latency_ms INTEGER DEFAULT NULL,
      checked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_kv (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)

  return db
}

export function setMeta(db, key, value) {
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO meta_kv(key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, typeof value === 'string' ? value : JSON.stringify(value), now)
}

export function getMeta(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM meta_kv WHERE key = ?').get(key)
  if (!row) return fallback
  try {
    return JSON.parse(row.value)
  } catch {
    return row.value
  }
}

export function recordProbeLog(db, { merchantId, status, httpStatus = null, latencyMs = null, itemCount = 0, errorMsg = '', probedAt }) {
  db.prepare(
    `INSERT INTO probe_logs(merchant_id, status, http_status, latency_ms, item_count, error_msg, probed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(merchantId, status, httpStatus, latencyMs, itemCount, String(errorMsg || '').slice(0, 260), probedAt || new Date().toISOString())
}

export function getMerchant7dStats(db, merchantId) {
  const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
  const rows = db
    .prepare(
      `SELECT status, latency_ms, item_count, probed_at
       FROM probe_logs
       WHERE merchant_id = ? AND probed_at >= ?
       ORDER BY probed_at ASC`
    )
    .all(merchantId, cutoff)

  if (!rows.length) {
    return { totalProbes: 0, okProbes: 0, uptime7d: null, avgLatencyMs: null, recentPoints: [] }
  }
  const okRows = rows.filter((r) => r.status === 'ok')
  const latencies = okRows.map((r) => Number(r.latency_ms)).filter((n) => Number.isFinite(n) && n > 0)
  const avgLatencyMs = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null
  const uptime7d = Math.round((okRows.length / rows.length) * 1000) / 10
  return {
    totalProbes: rows.length,
    okProbes: okRows.length,
    uptime7d,
    avgLatencyMs,
    recentPoints: rows.slice(-24).map((r) => ({
      ok: r.status === 'ok',
      latencyMs: r.latency_ms,
      at: r.probed_at,
    })),
  }
}

export function upsertMerchant(db, m) {
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO merchants (
      id, kind, name, homepage, engine, endpoint_url, status_url, payment_methods,
      warranty_policy, region_note, pricing_transparent, status,
      stability_score, stability_tier, stability_reasons, uptime_7d, avg_latency_ms,
      active_item_count, last_status, last_error, last_probed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      kind = excluded.kind,
      name = excluded.name,
      homepage = excluded.homepage,
      engine = excluded.engine,
      endpoint_url = excluded.endpoint_url,
      status_url = excluded.status_url,
      payment_methods = excluded.payment_methods,
      warranty_policy = excluded.warranty_policy,
      region_note = excluded.region_note,
      pricing_transparent = excluded.pricing_transparent,
      status = excluded.status,
      stability_score = excluded.stability_score,
      stability_tier = excluded.stability_tier,
      stability_reasons = excluded.stability_reasons,
      uptime_7d = excluded.uptime_7d,
      avg_latency_ms = excluded.avg_latency_ms,
      active_item_count = excluded.active_item_count,
      last_status = excluded.last_status,
      last_error = excluded.last_error,
      last_probed_at = excluded.last_probed_at,
      updated_at = excluded.updated_at`
  ).run(
    m.id,
    m.kind,
    m.name,
    m.homepage || '',
    m.engine || '',
    m.endpointUrl || '',
    m.statusUrl || '',
    JSON.stringify(m.paymentMethods || []),
    m.warrantyPolicy || '',
    m.regionNote || '',
    m.pricingTransparent ? 1 : 0,
    m.status || 'approved',
    m.stabilityScore ?? 70,
    m.stabilityTier || 'caution',
    JSON.stringify(m.stabilityReasons || []),
    m.uptime7d ?? null,
    m.avgLatencyMs ?? null,
    m.activeItemCount ?? 0,
    m.lastStatus || 'ok',
    String(m.lastError || '').slice(0, 260),
    m.lastProbedAt || now,
    now,
    now
  )
}

export function replaceOffersForMerchant(db, merchantId, offers) {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM account_offers WHERE merchant_id = ?').run(merchantId)
    const stmt = db.prepare(
      `INSERT INTO account_offers (
        id, merchant_id, merchant_name, source_type, title, product, tier_key,
        category, vendor, delivery_tier, delivery_label, is_clean_comparable,
        price_cny, original_price, official_ref_cny, price_deviation_pct,
        billing_cycle, in_stock, stock_count, stock_text, warranty,
        risk_score, risk_tier, risk_reasons, payment, region, url, notes,
        is_live_fetched, observed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const o of offers) {
      stmt.run(
        o.id,
        o.merchantId,
        o.merchantName,
        o.sourceType,
        o.title,
        o.product,
        o.tierKey,
        o.category,
        o.vendor,
        o.deliveryTier,
        o.deliveryLabel,
        o.isCleanComparable ? 1 : 0,
        o.priceCny,
        o.originalPrice || '',
        o.officialRefCny ?? null,
        o.priceDeviationPct ?? null,
        o.billingCycle || '月付',
        o.inStock ? 1 : 0,
        o.stockCount ?? null,
        o.stockText || '',
        o.warranty || '',
        o.riskScore ?? 70,
        o.riskTier || 'caution',
        JSON.stringify(o.riskReasons || []),
        o.payment || '',
        o.region || '',
        o.url || '',
        o.notes || '',
        o.isLiveFetched ? 1 : 0,
        o.observedAt || new Date().toISOString()
      )
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function replaceRelayModelsForProvider(db, providerId, models) {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM relay_models WHERE provider_id = ?').run(providerId)
    const stmt = db.prepare(
      `INSERT INTO relay_models (
        id, provider_id, provider_name, provider_kind, model_id, canonical_model,
        model_family, category, input_cny_1m, output_cny_1m, blended_cny_1m,
        per_request_cny, unit, context_window, availability_7d, payment_methods,
        homepage, note, observed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const m of models) {
      stmt.run(
        m.id,
        m.providerId,
        m.providerName,
        m.providerKind || 'relay',
        m.model,
        m.canonicalModel,
        m.modelFamily,
        m.category,
        m.inputCnyPer1M ?? null,
        m.outputCnyPer1M ?? null,
        m.blendedCnyPer1M ?? null,
        m.perRequestCny ?? null,
        m.unit || '1M tokens',
        m.contextWindow ?? null,
        m.availability7d ?? null,
        JSON.stringify(m.paymentMethods || []),
        m.homepage || '',
        m.note || '',
        m.observedAt || new Date().toISOString()
      )
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function appendPriceHistoryPoints(db, points) {
  if (!points.length) return
  const stmt = db.prepare(
    `INSERT INTO price_history(entity_type, entity_key, merchant_id, price_cny, in_stock, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
  db.exec('BEGIN')
  try {
    for (const p of points) {
      if (!Number.isFinite(Number(p.priceCny)) || Number(p.priceCny) <= 0) continue
      stmt.run(
        p.entityType,
        p.entityKey,
        p.merchantId,
        Math.round(Number(p.priceCny) * 10000) / 10000,
        p.inStock === false ? 0 : 1,
        p.recordedAt || new Date().toISOString()
      )
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function upsertChangelogEvents(db, events) {
  if (!events.length) return
  const stmt = db.prepare(
    `INSERT INTO model_changelog(id, event_type, vendor, model_name, summary, source_url, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       summary = excluded.summary,
       source_url = excluded.source_url,
       published_at = excluded.published_at`
  )
  db.exec('BEGIN')
  try {
    for (const ev of events) {
      stmt.run(ev.id, ev.eventType, ev.vendor, ev.modelName, ev.summary, ev.sourceUrl || '', ev.publishedAt)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function createSubmission(db, sub) {
  const now = new Date().toISOString()
  const res = db
    .prepare(
      `INSERT INTO merchant_submissions(
        kind, name, homepage, pricing_endpoint, engine_hint, payment_methods,
        warranty_policy, contact, notes, probe_preview_json, status, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .run(
      sub.kind,
      sub.name,
      sub.homepage,
      sub.pricingEndpoint || '',
      sub.engineHint || '',
      sub.paymentMethods || '',
      sub.warrantyPolicy || '',
      sub.contact || '',
      sub.notes || '',
      JSON.stringify(sub.probePreview || {}),
      now
    )
  return Number(res.lastInsertRowid)
}

export function listSubmissions(db, { includeContact = false } = {}) {
  const rows = db
    .prepare('SELECT * FROM merchant_submissions ORDER BY id DESC LIMIT 50')
    .all()
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    homepage: r.homepage,
    pricingEndpoint: r.pricing_endpoint,
    engineHint: r.engine_hint,
    paymentMethods: r.payment_methods,
    warrantyPolicy: r.warranty_policy,
    contact: includeContact ? r.contact : '',
    notes: r.notes,
    probePreview: safeParseJson(r.probe_preview_json, {}),
    status: r.status,
    reviewNote: r.review_note,
    submittedAt: r.submitted_at,
    reviewedAt: r.reviewed_at,
  }))
}

export function reviewSubmission(db, id, { status, reviewNote = '' }) {
  const now = new Date().toISOString()
  const allowed = status === 'approved' || status === 'rejected' ? status : 'pending'
  const info = db
    .prepare('UPDATE merchant_submissions SET status = ?, review_note = ?, reviewed_at = ? WHERE id = ?')
    .run(allowed, String(reviewNote || '').slice(0, 240), now, Number(id))
  return info.changes > 0
}

export function replaceWelfareSites(db, sites) {
  if (!Array.isArray(sites)) return
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM welfare_sites').run()
    const stmt = db.prepare(
      `INSERT INTO welfare_sites(id, name, home_url, subtitle, credit_summary, tags, api_online, latency_ms, checked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const s of sites) {
      stmt.run(
        s.id,
        s.name,
        s.homeUrl,
        s.subtitle || '',
        s.creditSummary || '',
        JSON.stringify(s.tags || []),
        s.apiOnline ? 1 : 0,
        s.latencyMs ?? null,
        s.checkedAt || new Date().toISOString()
      )
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function listWelfareSites(db) {
  return db
    .prepare('SELECT * FROM welfare_sites ORDER BY api_online DESC, COALESCE(latency_ms, 99999) ASC LIMIT 24')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      homeUrl: r.home_url,
      subtitle: r.subtitle,
      creditSummary: r.credit_summary,
      tags: safeParseJson(r.tags, []),
      apiOnline: Boolean(r.api_online),
      latencyMs: r.latency_ms,
      checkedAt: r.checked_at,
    }))
}

export function safeParseJson(str, fallback) {
  try {
    return JSON.parse(str)
  } catch {
    return fallback
  }
}
