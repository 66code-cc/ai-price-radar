/**
 * Public MIT-licensed open data collectors:
 * 1. Artificial Analysis open leaderboard mirror (MIT: Maicarons/artificial-analysis-leaderboards)
 *    - 700+ LLM quality/long-context/omniscience/speed metrics + Text-to-Image & Text-to-Video Arena ELO.
 * 2. AI Coding Welfare open directory (MIT: panxunying/ai-coding-welfare)
 *    - Live-checked free-credit / signup-bonus coding relay stations (transparently labeled as welfare/trial tier).
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const AA_CDN_BASE = 'https://cdn.jsdelivr.net/gh/Maicarons/artificial-analysis-leaderboards@main/data'
const WELFARE_CDN_BASE = 'https://cdn.jsdelivr.net/gh/panxunying/ai-coding-welfare@main/data'

async function fetchJsonSafe(url, fetchImpl = globalThis.fetch, timeoutMs = 15_000) {
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.json()
}

export async function collectArtificialAnalysisMit(fetchImpl = globalThis.fetch) {
  try {
    const latest = await fetchJsonSafe(`${AA_CDN_BASE}/latest.json`, fetchImpl)
    const dateDir = latest?.date || '2026-12-05'
    const [llmsJson, t2iJson, t2vJson] = await Promise.all([
      fetchJsonSafe(`${AA_CDN_BASE}/${dateDir}/llms.json`, fetchImpl),
      fetchJsonSafe(`${AA_CDN_BASE}/${dateDir}/text-to-image.json`, fetchImpl).catch(() => null),
      fetchJsonSafe(`${AA_CDN_BASE}/${dateDir}/text-to-video.json`, fetchImpl).catch(() => null),
    ])

    const rawLlms = llmsJson?.models || llmsJson?.data || (Array.isArray(llmsJson) ? llmsJson : [])
    const llmMetrics = rawLlms
      .filter((m) => m && m.name && !m.deprecated && m.evaluations?.artificial_analysis_intelligence_index != null)
      .sort((a, b) => (b.evaluations.artificial_analysis_intelligence_index || 0) - (a.evaluations.artificial_analysis_intelligence_index || 0))
      .slice(0, 60)
      .map((m) => ({
        slug: String(m.slug || m.id || m.name),
        name: String(m.name),
        creator: String(m.creator?.name || ''),
        category: 'llm',
        intelligenceIndex: Math.round((m.evaluations.artificial_analysis_intelligence_index || 0) * 10) / 10,
        omniscience: m.evaluations.aa_omniscience != null ? Math.round(m.evaluations.aa_omniscience * 10) / 10 : null,
        longContextLcr: m.evaluations.aa_lcr != null ? Math.round(m.evaluations.aa_lcr * 1000) / 10 : null,
        gdpVal: m.evaluations.gdpval_aa_normalized != null ? Math.round(m.evaluations.gdpval_aa_normalized * 1000) / 10 : null,
        hle: m.evaluations.hle != null ? Math.round(m.evaluations.hle * 1000) / 10 : null,
        speedTps: m.speed?.output_tokens_per_second != null ? Math.round(m.speed.output_tokens_per_second) : null,
        blendedUsd1M: m.pricing?.price_1m_blended_3_to_1 ?? null,
        snapshotDate: dateDir,
      }))

    const rawT2i = t2iJson?.models || t2iJson?.data || (Array.isArray(t2iJson) ? t2iJson : [])
    const imageTop = rawT2i.slice(0, 12).map((m, i) => ({
      slug: `t2i-${m.slug || m.id || i}`,
      name: String(m.name || m.model || ''),
      creator: String(m.creator?.name || m.model_creator?.name || ''),
      category: 'image',
      elo: Math.round(Number(m.elo || m.score || 0)),
      snapshotDate: dateDir,
    }))

    const rawT2v = t2vJson?.models || t2vJson?.data || (Array.isArray(t2vJson) ? t2vJson : [])
    const videoTop = rawT2v.slice(0, 10).map((m, i) => ({
      slug: `t2v-${m.slug || m.id || i}`,
      name: String(m.name || m.model || ''),
      creator: String(m.creator?.name || m.model_creator?.name || ''),
      category: 'video',
      elo: Math.round(Number(m.elo || m.score || 0)),
      snapshotDate: dateDir,
    }))

    return {
      ok: true,
      snapshotDate: dateDir,
      llmMetrics,
      imageTop,
      videoTop,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      llmMetrics: [],
      imageTop: [],
      videoTop: [],
    }
  }
}

export async function collectWelfareMitDirectory(fetchImpl = globalThis.fetch) {
  try {
    const [sitesJson, liveJson] = await Promise.all([
      fetchJsonSafe(`${WELFARE_CDN_BASE}/sites.json`, fetchImpl),
      fetchJsonSafe(`${WELFARE_CDN_BASE}/live.json`, fetchImpl).catch(() => ({ sites: [] })),
    ])
    const sites = Array.isArray(sitesJson) ? sitesJson : sitesJson?.sites || []
    const liveList = Array.isArray(liveJson?.sites) ? liveJson.sites : []
    const liveById = new Map(liveList.map((s) => [s.id, s]))

    const items = sites
      .filter((s) => s && s.id && s.name && s.homeUrl && /^https?:\/\//i.test(s.homeUrl) && !/t\.me\//i.test(s.homeUrl))
      .map((s) => {
        const lv = liveById.get(s.id) || {}
        const signup = Number(s.credits?.signup || 0)
        const invite = Number(s.credits?.invite || 0)
        const dailyNote = String(s.credits?.dailyNote || s.credits?.dailyCheckin || '').trim()
        const creditSummary = [
          signup > 0 ? `注册送 ${signup} 站内额度` : '',
          invite > 0 ? `邀请另送 ${invite}` : '',
          dailyNote ? dailyNote : '',
        ]
          .filter(Boolean)
          .join(' · ')

        return {
          id: `welfare-${s.id}`,
          name: String(s.name),
          homeUrl: String(s.homeUrl),
          subtitle: String(s.subtitle || '').slice(0, 140),
          creditSummary: creditSummary || '注册/签到体验额度（以站点实时公告为准）',
          tags: Array.isArray(s.tags) ? s.tags.slice(0, 4) : [],
          apiOnline: lv.apiOk === true,
          latencyMs: Number.isFinite(Number(lv.latencyMs)) ? Number(lv.latencyMs) : null,
          checkedAt: lv.checkedAt || liveJson?.generatedAt || new Date().toISOString(),
        }
      })
      .sort((a, b) => Number(b.apiOnline) - Number(a.apiOnline) || (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999))

    return { ok: true, items, generatedAt: liveJson?.generatedAt || new Date().toISOString() }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), items: [] }
  }
}
