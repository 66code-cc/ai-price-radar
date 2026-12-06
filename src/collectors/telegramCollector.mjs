import { normalizeAccountOffer } from '../schema.mjs'

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'

const PRODUCT_RULES = [
  { re: /chatgpt\s*pro/i, product: 'ChatGPT Pro', vendor: 'OpenAI' },
  { re: /chatgpt\s*plus|gpt\s*plus/i, product: 'ChatGPT Plus', vendor: 'OpenAI' },
  { re: /chatgpt\s*team|gpt\s*team/i, product: 'ChatGPT Team', vendor: 'OpenAI' },
  { re: /claude\s*max/i, product: 'Claude Max', vendor: 'Anthropic' },
  { re: /claude\s*pro/i, product: 'Claude Pro', vendor: 'Anthropic' },
  { re: /cursor\s*pro|cursor\s*账号/i, product: 'Cursor Pro', vendor: 'Cursor' },
  { re: /gemini\s*(pro|ultra|advanced|one)/i, product: 'Google AI Pro', vendor: 'Google' },
  { re: /supergrok|grok\s*heavy/i, product: 'SuperGrok', vendor: 'xAI' },
  { re: /midjourney/i, product: 'Midjourney', vendor: 'Midjourney' },
  { re: /gpt-image|生图|5\s*厘|0\.005/i, product: 'AI 生图 API', vendor: 'API Relay' },
  { re: /中转|api\s*key|按量|倍率/i, product: '聚合 API 中转', vendor: 'API Relay' },
]

function stripHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function detectFormAndRisk(text) {
  if (/合租|拼车|共享车位/.test(text)) return { form: '合租拼车', riskLevel: 'medium' }
  if (/日抛|试用号|临时号/.test(text)) return { form: '日抛体验', riskLevel: 'high' }
  if (/代充|帮充|续费/.test(text)) return { form: '独享代充', riskLevel: 'low' }
  if (/独享|成品号/.test(text)) return { form: '独享成品', riskLevel: 'medium' }
  if (/api|中转|按量|生图|token/i.test(text)) return { form: '按量 API', riskLevel: 'low' }
  return { form: '频道报价', riskLevel: 'medium' }
}

function extractPriceCny(text, usdToCny = 7.25) {
  // Prefer explicit CNY markers
  const cnyMatch =
    text.match(/(?:¥|￥|RMB|CNY)\s*(\d+(?:\.\d{1,4})?)/i) ||
    text.match(/(\d+(?:\.\d{1,4})?)\s*(?:元|块|人民币)/)
  if (cnyMatch) {
    return { priceCny: Number(cnyMatch[1]), raw: cnyMatch[0] }
  }
  const liMatch = text.match(/(\d+)\s*厘/)
  if (liMatch) {
    return { priceCny: Number(liMatch[1]) * 0.001, raw: liMatch[0] }
  }
  const usdMatch = text.match(/(?:\$|USD)\s*(\d+(?:\.\d{1,3})?)/i) || text.match(/(\d+(?:\.\d{1,2})?)\s*(?:刀|U\b|USDT)/i)
  if (usdMatch) {
    const usd = Number(usdMatch[1])
    return { priceCny: Math.round(usd * usdToCny * 100) / 100, raw: usdMatch[0] }
  }
  return null
}

/**
 * Parses Telegram public web preview HTML (https://t.me/s/<username>) — 100% public, no login.
 */
export function parseTelegramPublicHtml(html, channelConfig, usdToCny = 7.25) {
  const blocks = String(html || '').split('tgme_widget_message_wrap')
  const offers = []

  for (let i = 1; i < blocks.length; i += 1) {
    const block = blocks[i]
    const textMatch = block.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)
    if (!textMatch) continue
    const plain = stripHtml(textMatch[1])
    if (plain.length < 8) continue

    const price = extractPriceCny(plain, usdToCny)
    const matchedProduct = PRODUCT_RULES.find((r) => r.re.test(plain))
    if (!price || !matchedProduct) continue

    const postLinkMatch = block.match(/href="(https:\/\/t\.me\/[^"]+)"/)
    const timeMatch = block.match(/datetime="([^"]+)"/)
    const { form, riskLevel } = detectFormAndRisk(plain)

    offers.push(
      normalizeAccountOffer({
        id: `tg-${channelConfig.username}-${i}`,
        product: matchedProduct.product,
        vendor: matchedProduct.vendor,
        sourceType: 'telegram',
        sourceName: channelConfig.label || `TG @${channelConfig.username}`,
        form,
        priceCny: price.priceCny,
        originalPrice: price.raw,
        billingCycle: form === '按量 API' ? '按量' : '以频道帖为准',
        warranty: /质保|包退|售后/.test(plain) ? '频道文案提及售后（请核实细则）' : '以频道原帖为准',
        riskLevel,
        payment: /USDT/i.test(plain) ? 'USDT / 支付宝' : '以频道帖为准',
        url: postLinkMatch ? postLinkMatch[1] : `https://t.me/s/${channelConfig.username}`,
        notes: plain.slice(0, 140),
        observedAt: timeMatch ? timeMatch[1] : new Date().toISOString(),
        isLiveFetched: true,
      })
    )
  }

  return offers.slice(-8).reverse()
}

export async function collectTelegramChannels(config, fetchImpl = globalThis.fetch) {
  const usdToCny = Number(config.usdToCny) || 7.25
  const offers = []
  const logs = []

  for (const ch of config.telegramChannels || []) {
    if (!ch.enabled || !ch.username) continue
    const url = `https://t.me/s/${encodeURIComponent(ch.username)}`
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      const parsed = parseTelegramPublicHtml(html, ch, usdToCny)
      offers.push(...parsed)
      logs.push({ sourceId: ch.id, sourceName: ch.label || `@${ch.username}`, status: 'ok', count: parsed.length })
    } catch (err) {
      logs.push({
        sourceId: ch.id,
        sourceName: ch.label || `@${ch.username}`,
        status: 'offline',
        count: 0,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return { offers, logs }
}
