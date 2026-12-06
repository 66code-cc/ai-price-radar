import { normalizeAccountOffer } from '../schema.mjs'

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const AI_RELEVANCE_RE =
  /chatgpt|openai|gpt|codex|claude|anthropic|gemini|google\s*(ai|one)|cursor|windsurf|copilot|trae|augment|kiro|antigravity|grok|supergrok|midjourney|suno|sora|runway|veo|kling|可灵|即梦|perplexity|poe|deepseek|api|中转|gmail|outlook|apple\s*id|苹果\s*id|谷歌账号|谷歌邮箱|google\s*voice|gv|接码|elevenlabs|notion\s*ai|gamma|lovart|v0|bolt|manus|minimax|krea|ideogram/i

const NON_AI_EXCLUDE_RE =
  /netflix|奈飞|disney|spotify|youtube|hbo|hulu|steam|nintendo|switch|psn|xbox|tiktok|抖音|小红书|微博|微信|qq号|telegram\s*会员|电报会员|飞机号|纸飞机|instagram|facebook|twitter\s*老号|推特\s*老号|蓝v|白号.*推特|节点|专线|固定\s*ip|住宅\s*ip|代理\s*ip|vpn|梯子|机场|shadowrocket|小火箭|clash|quanx|独享\s*ip|教程|指南|课程|电子书|合伙人|代理资格|工作计划|攻略合集|修改密码|基础知识/i

export function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function readPath(obj, dotPath) {
  if (!dotPath) return obj
  return String(dotPath)
    .split('.')
    .reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), obj)
}

function resolveUrl(href, baseUrl) {
  if (!href) return baseUrl || ''
  try {
    return new URL(href, baseUrl).toString()
  } catch {
    return href
  }
}

export function isAiRelevantListing(title, desc = '') {
  const combined = `${title} ${desc}`
  // Explicit exclude of VPN/proxy/streaming/social accounts even if description mentions "登ChatGPT不封号"
  if (NON_AI_EXCLUDE_RE.test(title)) return false
  return AI_RELEVANCE_RE.test(title) || (/codex|chatgpt|claude|gemini|cursor|grok|midjourney|suno/i.test(combined) && !NON_AI_EXCLUDE_RE.test(combined))
}

export function classifyOfferMeta(title, desc = '', priceCny = null) {
  const t = String(title || '')
  const all = `${t} ${desc}`

  // 1. Standardized product + category + vendor
  let product = t.slice(0, 34) || 'AI 商品'
  let category = 'other'
  let vendor = 'Other'

  if (/apple\s*id|苹果\s*id/i.test(t)) {
    product = '海外 Apple ID'
    category = 'aux'
    vendor = 'Apple'
  } else if (/gmail|icloud|outlook|hotmail|proton|谷歌邮箱|谷歌账号|邮箱号/i.test(t) && !/plus|pro|max|ultra|会员|订阅/i.test(t)) {
    product = /gmail|谷歌/i.test(t) ? 'Google / Gmail 账号' : '海外邮箱账号'
    category = 'aux'
    vendor = /gmail|谷歌/i.test(t) ? 'Google' : 'Email'
  } else if (/google\s*voice|\bgv\b/i.test(t)) {
    product = 'Google Voice 号码'
    category = 'aux'
    vendor = 'Google'
  } else if (/codex/i.test(t) && /接码|sms|验证/i.test(t)) {
    product = 'Codex 接码验证'
    category = 'codex'
    vendor = 'OpenAI'
  } else if (/codex/i.test(t) && /点数|credits|充值|额度/i.test(t)) {
    product = 'Codex 点数充值'
    category = 'codex'
    vendor = 'OpenAI'
  } else if (/claude/i.test(t)) {
    category = 'claude'
    vendor = 'Anthropic'
    if (/pro\s*[\/|&]\s*max/i.test(t)) product = 'Claude Pro'
    else if (/20x|ultra|200/i.test(t)) product = 'Claude Max 20x ($200)'
    else if (/max|5x|100/i.test(t)) product = 'Claude Max 5x ($100)'
    else if (/pro/i.test(t)) product = 'Claude Pro'
    else if (/api|key|中转|额度/i.test(t)) {
      product = 'Claude API 额度'
      category = 'relay'
    } else product = 'Claude 普通成品号'
  } else if (/gemini|google\s*(ai|one)/i.test(t)) {
    category = 'gemini'
    vendor = 'Google'
    if (/pro\s*[\/|&]\s*ultra/i.test(t)) product = 'Gemini Pro / Google One'
    else if (/ultra.*(20x|250|200)|25000\s*flow/i.test(all)) product = 'Gemini Ultra 20x ($250)'
    else if (/ultra.*(5x|100|99)|10,?000\s*flow/i.test(all)) product = 'Gemini Ultra 5x ($100)'
    else if (/ultra/i.test(t)) product = 'Gemini Ultra'
    else if (/pro|advanced|one|学生|认证/i.test(t)) product = 'Gemini Pro / Google One'
    else product = 'Gemini 账号'
  } else if (/cursor/i.test(t)) {
    category = 'cursor'
    vendor = 'Cursor'
    if (/ultra|200/i.test(t)) product = 'Cursor Ultra ($200)'
    else if (/pro\+|pro\s*plus|60|100/i.test(t)) product = 'Cursor Pro+'
    else if (/pro|会员|订阅|套餐/i.test(t)) product = 'Cursor Pro'
    else product = 'Cursor 普通成品号'
  } else if (/windsurf|copilot|trae|augment|kiro|antigravity/i.test(t)) {
    category = 'cursor'
    vendor = 'AI IDE'
    const m = t.match(/windsurf|copilot|trae|augment|kiro|antigravity/i)
    product = `${m ? m[0] : 'AI IDE'} 订阅`
  } else if (/grok|supergrok/i.test(t)) {
    category = 'grok'
    vendor = 'xAI'
    if (/heavy|ultra/i.test(t)) product = 'SuperGrok Heavy'
    else product = 'SuperGrok'
  } else if (/chatgpt|openai|gpt\b|plus\s*(会员|月卡|年卡|季卡)|pro\s*(5x|10x|20x|100|200)/i.test(t) || (/plus/i.test(t) && /gpt|openai|codex/i.test(desc))) {
    category = 'chatgpt'
    vendor = 'OpenAI'
    if (/pro.*(20x|200)|pro20x|pro\s*200/i.test(t)) product = 'ChatGPT Pro 20x ($200)'
    else if (/pro.*(5x|10x|100)|pro5x|pro\s*100/i.test(t)) product = 'ChatGPT Pro 5x ($100)'
    else if (/\bpro\b/i.test(t)) product = 'ChatGPT Pro'
    else if (/team|business|企业/i.test(t)) product = 'ChatGPT Team'
    else if (/\bgo\b/i.test(t)) product = 'ChatGPT Go'
    else if (/plus/i.test(t)) product = 'ChatGPT Plus'
    else if (/api|key|余额|刀/i.test(t)) {
      product = 'OpenAI API 成品/额度'
      category = 'relay'
    } else product = 'ChatGPT 普通成品号'
  } else if (/codex/i.test(t)) {
    product = 'Codex 订阅/服务'
    category = 'codex'
    vendor = 'OpenAI'
  } else if (/midjourney/i.test(t)) {
    product = 'Midjourney'
    category = 'creative'
    vendor = 'Midjourney'
  } else if (/suno/i.test(t)) {
    product = /premier/i.test(t) ? 'Suno Premier' : 'Suno Pro'
    category = 'creative'
    vendor = 'Suno'
  } else if (/sora|runway|veo|kling|可灵|即梦|elevenlabs|lovart|manus|perplexity|poe/i.test(t)) {
    const m = t.match(/sora|runway|veo|kling|可灵|即梦|elevenlabs|lovart|manus|perplexity|poe/i)
    product = `${m ? m[0] : 'AI 创作'} 会员`
    category = 'creative'
    vendor = 'Creative AI'
  } else if (/api|中转|token/i.test(t)) {
    product = 'API 额度 / Key'
    category = 'relay'
    vendor = 'API Relay'
  }

  // 2. Delivery form
  let form = '独享成品'
  if (/合租|拼车|共享|家庭组|车位|母号|拼单/i.test(all)) form = '合租拼车'
  else if (/接码|sms|短信验证/i.test(t)) form = '辅助接码'
  else if (/日抛|试用|体验|首登|1天|3天|7天|周卡|临时/i.test(t)) form = '日抛体验'
  else if (/cdk|激活码|卡密|兑换码|自助充值/i.test(t)) form = '卡密CDK'
  else if (/代充|直充|充值|代付|代开|代订阅|续费|升级/i.test(t)) form = '独享代充'
  else if (/成品|独享|白号|老号|普号|纯手工|账号/i.test(t)) form = '独享成品'
  else if (/api|中转|按量/i.test(t)) form = '按量 API'

  // 3. Billing cycle
  let billingCycle = '月付'
  if (/年卡|1年|一年|12个月|annual|yearly/i.test(t)) billingCycle = '年付'
  else if (/半年|6个月/i.test(t)) billingCycle = '半年付'
  else if (/季卡|3个月|三个月/i.test(t)) billingCycle = '季付'
  else if (/周卡|7天|一周/i.test(t)) billingCycle = '周付'
  else if (/1天|单日|日卡|一次|接码|普号|白号|老号|邮箱|apple\s*id|永久/i.test(t)) billingCycle = '一次性/按次'

  // 4. Region detection
  let region = ''
  if (/菲区|菲律宾/i.test(all)) region = '菲区'
  else if (/土区|土耳其/i.test(all)) region = '土区'
  else if (/印区|印度/i.test(all)) region = '印区'
  else if (/尼区|尼日利亚/i.test(all)) region = '尼区'
  else if (/美区|美国/i.test(all)) region = '美区'
  else if (/日区|日本/i.test(all)) region = '日区'
  else if (/港区|香港/i.test(all)) region = '港区'

  // 5. Risk assessment (transparent, conservative)
  let riskLevel = 'medium'
  const isPremiumPaidSub = /Plus|Pro|Max|Ultra|SuperGrok/i.test(product) && !/普通|白号/.test(product)
  if (form === '日抛体验') {
    riskLevel = 'high'
  } else if (isPremiumPaidSub && priceCny !== null && priceCny < 45 && form !== '合租拼车') {
    // Suspiciously cheap non-shared paid subscription -> high risk of ban/clawback
    riskLevel = 'high'
  } else if (form === '合租拼车') {
    riskLevel = 'medium'
  } else if ((form === '独享代充' || form === '卡密CDK') && /正规|官方|质保|苹果|ios|实卡|开票|售后/i.test(all)) {
    riskLevel = 'low'
  } else if (category === 'aux' || form === '辅助接码') {
    riskLevel = 'medium'
  }

  // 6. Warranty extraction
  let warranty = '以商品详情页为准'
  if (/包开票|可开票|增值税/.test(all) && /30天|质保|包退|售后/.test(all)) warranty = '标称质保 · 支持开票（以详情为准）'
  else if (/30天.*质保|质保.*30天|翻车包赔|掉单包补|全额退/i.test(all)) warranty = '商家标称 30 天质保（下单前核细则）'
  else if (/质保|包补|包退|售后/i.test(all)) warranty = '商家标称含售后（下单前核细则）'
  else if (/首登|不退|售后无/i.test(all)) warranty = '仅首登或无长期售后'

  return { product, category, vendor, form, billingCycle, region, riskLevel, warranty }
}

function parseStockInfo(stockRaw) {
  const txt = decodeHtml(stockRaw || '')
  if (!txt) return { inStock: true, stockCount: null, stockText: '有货' }
  if (/缺货|售罄|无货|已售空|outofstock|sold\s*out/i.test(txt)) {
    return { inStock: false, stockCount: 0, stockText: '缺货' }
  }
  const numMatch = txt.match(/(\d+)/)
  if (numMatch) {
    const n = Number(numMatch[1])
    return { inStock: n > 0, stockCount: n, stockText: n > 0 ? `库存 ${n}` : '缺货' }
  }
  if (/充足|现货|有货|instock/i.test(txt)) {
    return { inStock: true, stockCount: null, stockText: '现货充足' }
  }
  return { inStock: true, stockCount: null, stockText: txt.slice(0, 16) }
}

/**
 * Engine 1: Schema.org JSON-LD (`ItemList`, `Product`, `Service`, `@graph`, or top-level array)
 * Works on tiancexai.com, payforgpt.com, payforchat.com, upclaude.com, and any Schema.org shop.
 */
export function parseSchemaJsonLd(html, source, usdToCny = 7.25) {
  const scripts = [...String(html || '').matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  const rawItems = []

  const visit = (node) => {
    if (!node) return
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    if (typeof node !== 'object') return
    if (Array.isArray(node['@graph'])) visit(node['@graph'])
    if (Array.isArray(node.itemListElement)) {
      for (const el of node.itemListElement) {
        visit(el.item || el)
      }
    }
    if (node.hasOfferCatalog && Array.isArray(node.hasOfferCatalog.itemListElement)) {
      for (const el of node.hasOfferCatalog.itemListElement) {
        visit(el.item || el)
      }
    }
    const type = Array.isArray(node['@type']) ? node['@type'].join(',') : String(node['@type'] || '')
    if (/(Product|Service|Offer)/i.test(type) && node.name && node.offers) {
      rawItems.push(node)
    }
  }

  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim())
      visit(parsed)
    } catch {
      // ignore invalid JSON-LD block
    }
  }

  const seen = new Set()
  const out = []

  rawItems.forEach((item, idx) => {
    const title = decodeHtml(item.name)
    const desc = decodeHtml(item.description || '')
    const offerList = Array.isArray(item.offers) ? item.offers : [item.offers]
    for (const off of offerList) {
      if (!off || typeof off !== 'object') continue
      const rawPrice = Number(off.price ?? off.lowPrice)
      if (!Number.isFinite(rawPrice) || rawPrice <= 0) continue
      const currency = String(off.priceCurrency || 'CNY').toUpperCase()
      const priceCny = currency === 'USD' ? Math.round(rawPrice * usdToCny * 100) / 100 : rawPrice
      const url = resolveUrl(off.url || item.url || source.url, source.url)
      const dedupeKey = `${title}|${priceCny}|${url}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)

      if (source.aiOnly !== false && !isAiRelevantListing(title, desc)) continue

      const avail = String(off.availability || '')
      const inStock = !/OutOfStock|SoldOut|Discontinued/i.test(avail)
      const meta = classifyOfferMeta(title, desc, priceCny)

      out.push(
        normalizeAccountOffer({
          id: `${source.id}-ld-${idx}-${out.length}`,
          title,
          product: meta.product,
          category: meta.category,
          vendor: meta.vendor,
          sourceType: 'cardshop',
          sourceId: source.id,
          sourceName: source.name,
          engine: 'json-ld',
          form: meta.form,
          priceCny,
          originalPrice: currency === 'USD' ? `$${rawPrice}` : `¥${rawPrice}`,
          billingCycle: meta.billingCycle,
          inStock,
          stockCount: null,
          stockText: inStock ? '有货' : '缺货',
          warranty: meta.warranty,
          riskLevel: meta.riskLevel,
          payment: source.payment || '支付宝 / 微信',
          region: meta.region,
          url,
          notes: (desc || title).slice(0, 140),
          isLiveFetched: true,
        })
      )
    }
  })

  return out
}

/**
 * Engine 2: Dujiaoka Card-Body / Luna / Unicorn theme (e.g. tuzifaka.net)
 */
export function parseDujiaokaCardBodyHtml(html, source) {
  const parts = String(html || '').split('<div class="card-body">')
  const out = []
  const seen = new Set()

  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 1800)
    const linkMatch = chunk.match(/href="(https?:\/\/[^"]+\/buy\/\d+|\/buy\/\d+)"/i)
    const titleMatch = chunk.match(/<h[56][^>]*class="[^"]*card-title[^"]*"[^>]*>([\s\S]*?)<\/h[56]>/i)
    const priceMatch = chunk.match(/(?:¥|￥)\s*<\/small>\s*(\d+(?:\.\d{1,2})?)|(?:¥|￥)\s*(\d+(?:\.\d{1,2})?)/i)
    if (!linkMatch || !titleMatch || !priceMatch) continue

    const title = decodeHtml(titleMatch[1])
    const descMatch = chunk.match(/<p[^>]*class="[^"]*card-text[^"]*"[^>]*>([\s\S]*?)<\/p>/i)
    const desc = descMatch ? decodeHtml(descMatch[1]) : ''
    const priceCny = Number(priceMatch[1] || priceMatch[2])
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0) continue

    const url = resolveUrl(linkMatch[1], source.url)
    if (seen.has(url)) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title, desc)) continue

    const stockMatch = chunk.match(/库存[：:]\s*([^<\n]+)/i)
    const stock = parseStockInfo(stockMatch ? stockMatch[1] : '')
    const meta = classifyOfferMeta(title, desc, priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-cb-${i}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'dujiaoka-cardbody',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: (desc || title).slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 3: Dujiaoka Cartzilla / Bootstrap theme (e.g. sorryios.vip)
 */
export function parseDujiaokaCartzillaHtml(html, source) {
  const parts = String(html || '').split('<div class="product-card')
  const out = []
  const seen = new Set()

  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 2200)
    const linkMatch = chunk.match(/href="(https?:\/\/[^"]+\/buy\/\d+|\/buy\/\d+)"/i)
    const titleMatch =
      chunk.match(/id="two-line-clamp"[^>]*>([\s\S]*?)<\/span>/i) ||
      chunk.match(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>/i)
    const priceMatch = chunk.match(/(?:￥|¥)\s*(\d+(?:\.\d{1,2})?)/)
    if (!linkMatch || !titleMatch || !priceMatch) continue

    const url = resolveUrl(linkMatch[1], source.url)
    if (seen.has(url)) continue
    const title = decodeHtml(titleMatch[1])
    const priceCny = Number(priceMatch[1])
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title)) continue

    const stockMatch = chunk.match(/库存[：:]\s*([^<\n]+)/i)
    const stock = parseStockInfo(stockMatch ? stockMatch[1] : '')
    const meta = classifyOfferMeta(title, '', priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-cz-${i}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'dujiaoka-cartzilla',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: title.slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 4: Dujiaoka Hyper theme (e.g. chatgpt1yuan.com)
 */
export function parseDujiaokaHyperHtml(html, source) {
  const regex = /<a[^>]+href="(https?:\/\/[^"]+\/buy\/\d+|\/buy\/\d+)"[^>]*class="[^"]*home-card[^"]*"[^>]*>([\s\S]{0,1800}?)<\/a>/gi
  const out = []
  const seen = new Set()
  let m
  let idx = 0

  while ((m = regex.exec(String(html || ''))) !== null) {
    idx += 1
    const url = resolveUrl(m[1], source.url)
    if (seen.has(url)) continue
    const inner = m[2]
    const titleMatch = inner.match(/<p[^>]*class="[^"]*name[^"]*"[^>]*>([\s\S]*?)<\/p>/i)
    const priceMatch = inner.match(/(?:¥|￥)\s*<b>\s*(\d+(?:\.\d{1,2})?)\s*<\/b>|(?:¥|￥)\s*(\d+(?:\.\d{1,2})?)/i)
    if (!titleMatch || !priceMatch) continue

    const title = decodeHtml(titleMatch[1])
    const priceCny = Number(priceMatch[1] || priceMatch[2])
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title)) continue

    const stockMatch = inner.match(/库存[：:\s]*(\d+|充足|缺货|售罄)/i)
    const isSoldOut = /sold-out|缺货|售罄/i.test(inner)
    const stock = isSoldOut ? { inStock: false, stockCount: 0, stockText: '缺货' } : parseStockInfo(stockMatch ? stockMatch[1] : '')
    const meta = classifyOfferMeta(title, '', priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-hy-${idx}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'dujiaoka-hyper',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: title.slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 5: Z-Blog xc_card / uiui-card theme (e.g. aiacct.top)
 */
export function parseZblogXcCardHtml(html, source) {
  const parts = String(html || '').split('<li class="uiui-card"')
  const out = []
  const seen = new Set()

  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 2000)
    const linkMatch = chunk.match(/class="uiui-card__link"[^>]*href="([^"]+)"/i) || chunk.match(/href="([^"]+)"[^>]*class="uiui-card__link"/i)
    const titleMatch = chunk.match(/<h3[^>]*class="uiui-card__title"[^>]*>([\s\S]*?)<\/h3>/i)
    const priceMatch = chunk.match(/class="uiui-price"[^>]*>[\s\S]*?(\d+(?:\.\d{1,2})?)\s*<\/span>/i)
    if (!linkMatch || !titleMatch || !priceMatch) continue

    const title = decodeHtml(titleMatch[1])
    const descMatch = chunk.match(/<p[^>]*class="uiui-card__sub"[^>]*>([\s\S]*?)<\/p>/i)
    const desc = descMatch ? decodeHtml(descMatch[1]) : ''
    const priceCny = Number(priceMatch[1])
    const url = resolveUrl(linkMatch[1], source.url)
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0 || seen.has(url)) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title, desc)) continue

    const stockMatch = chunk.match(/class="uiui-stock[^"]*"[^>]*>([\s\S]*?)<\/span>/i)
    const stock = parseStockInfo(stockMatch ? stockMatch[1] : '有货')
    const meta = classifyOfferMeta(title, desc, priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-xc-${i}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'zblog-xccard',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: (desc || title).slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 6: Xiaoheiwan SSR product cards (e.g. upgrade.xiaoheiwan.com)
 */
export function parseXiaoheiwanHtml(html, source) {
  const regex = /href="(\/product\/[^"]+)"[^>]*aria-label="([^"]+)"/gi
  const out = []
  const seen = new Set()
  let m
  let idx = 0

  while ((m = regex.exec(String(html || ''))) !== null) {
    idx += 1
    const url = resolveUrl(m[1], source.url)
    if (seen.has(url)) continue
    const label = decodeHtml(m[2])
    const priceMatch = label.match(/(?:¥|￥)\s*(\d+(?:\.\d{1,2})?)/)
    if (!priceMatch) continue

    const priceCny = Number(priceMatch[1])
    const title = label
      .replace(/[，,]\s*(?:¥|￥)\s*\d+(?:\.\d{1,2})?.*$/, '')
      .trim()
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title)) continue
    const meta = classifyOfferMeta(title, label, priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-xhw-${idx}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'xiaoheiwan',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: true,
        stockCount: null,
        stockText: '有货',
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: title.slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 7: Next.js DGT Store SSR product grid (e.g. dgtsell.com/products)
 */
export function parseDgtSellHtml(html, source) {
  const regex = /<a[^>]+href="(\/products\/[^"]+)"[^>]*>([\s\S]{0,6500}?)<\/a>/gi
  const out = []
  const seen = new Set()
  let m
  let idx = 0

  while ((m = regex.exec(String(html || ''))) !== null) {
    idx += 1
    const url = resolveUrl(m[1], source.url)
    if (seen.has(url)) continue
    const inner = m[2]
    const h3Match = inner.match(/<h3[^>]*title="([^"]+)"[^>]*>/i) || inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)
    const priceMatch = inner.match(/price-text[^>]*>[\s\S]{0,160}?(?:¥|￥)<\/span><span[^>]*>(\d+(?:\.\d{1,2})?)<\/span>/i)
    if (!h3Match || !priceMatch) continue

    const title = decodeHtml(h3Match[1])
    const priceCny = Number(priceMatch[1])
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0) continue
    seen.add(url)

    if (source.aiOnly !== false && !isAiRelevantListing(title)) continue
    const meta = classifyOfferMeta(title, '', priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-dgt-${idx}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'next-dgtsell',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: !/缺货|售罄/.test(inner),
        stockCount: null,
        stockText: /缺货|售罄/.test(inner) ? '缺货' : '有货',
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: title.slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 8: Riseming SKU cards (e.g. riseming.me)
 */
export function parseRisemingHtml(html, source) {
  const regex = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]{0,2400}?class="sku-title"[\s\S]{0,1200}?)<\/a>/gi
  const out = []
  const seen = new Set()
  let m
  let idx = 0

  while ((m = regex.exec(String(html || ''))) !== null) {
    idx += 1
    const inner = m[2]
    const titleMatch = inner.match(/class="sku-title"[^>]*>([\s\S]*?)<\/div>/i)
    const priceMatch = inner.match(/class="num"[^>]*>(\d+(?:\.\d{1,2})?)<\/span>/i)
    if (!titleMatch || !priceMatch) continue

    const title = decodeHtml(titleMatch[1])
    const descMatch = inner.match(/class="sku-desc"[^>]*>([\s\S]*?)<\/div>/i)
    const desc = descMatch ? decodeHtml(descMatch[1]) : ''
    const tagMatch = inner.match(/class="sku-tag[^"]*"[^>]*>([\s\S]*?)<\/span>/i)
    const stock = parseStockInfo(tagMatch ? tagMatch[1] : '现货')
    const priceCny = Number(priceMatch[1])
    const url = resolveUrl(m[1], source.url)
    const dedupeKey = `${title}|${priceCny}`
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0 || seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    if (source.aiOnly !== false && !isAiRelevantListing(title, desc)) continue
    const meta = classifyOfferMeta(title, desc, priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-rm-${idx}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'riseming-sku',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: (desc || title).slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 9: Yaoyao h2-card theme (e.g. yaoyao.chat)
 */
export function parseYaoyaoHtml(html, source) {
  const parts = String(html || '').split('<div class="h2-card-tt">')
  const out = []
  const seen = new Set()

  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 1800)
    const brandMatch = chunk.match(/class="h2-card-br"[^>]*>([\s\S]*?)<\/div>/i)
    const linkTitleMatch = chunk.match(/<h3[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h3>/i)
    const priceMatch = chunk.match(/class="h2-pr-m"[^>]*>(?:¥|￥)?\s*(\d+(?:\.\d{1,2})?)<\/span>/i)
    if (!linkTitleMatch || !priceMatch) continue

    const brand = brandMatch ? decodeHtml(brandMatch[1]) : ''
    const subTitle = decodeHtml(linkTitleMatch[2])
    const title = brand && !subTitle.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${subTitle}` : subTitle
    const priceCny = Number(priceMatch[1])
    const url = resolveUrl(linkTitleMatch[1], source.url)
    const dedupeKey = `${title}|${priceCny}`
    if (!title || !Number.isFinite(priceCny) || priceCny <= 0 || seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    if (source.aiOnly !== false && !isAiRelevantListing(title)) continue

    const stockMatch = chunk.match(/库存\s*([^<]+)/i)
    const stock = parseStockInfo(stockMatch ? stockMatch[1] : '充足')
    const meta = classifyOfferMeta(title, chunk.slice(0, 800), priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-yy-${i}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'yaoyao-h2',
        form: meta.form,
        priceCny,
        originalPrice: `¥${priceCny}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url,
        notes: `${title}（自动发货卡密）`.slice(0, 140),
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 10: Regex-pattern SSR price extractor (e.g. getgpt.pro, aichongzhi.org, upgpts.com)
 */
export function parseRegexPricesHtml(html, source, usdToCny = 7.25) {
  const plain = decodeHtml(html)
  const out = []

  for (let i = 0; i < (source.patterns || []).length; i += 1) {
    const p = source.patterns[i]
    const re = new RegExp(p.regex, 'i')
    const m = plain.match(re)
    if (!m) continue
    const rawNum = Number(m[1])
    if (!Number.isFinite(rawNum) || rawNum <= 0) continue
    const priceCny = p.currency === 'USD' ? Math.round(rawNum * usdToCny * 100) / 100 : rawNum
    const meta = classifyOfferMeta(p.title, p.notes || '', priceCny)

    out.push(
      normalizeAccountOffer({
        id: `${source.id}-re-${i}`,
        title: p.title,
        product: p.product || meta.product,
        category: p.category || meta.category,
        vendor: p.vendor || meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'html-pattern',
        form: p.form || meta.form,
        priceCny,
        originalPrice: p.currency === 'USD' ? `$${rawNum}` : `¥${rawNum}`,
        billingCycle: p.billingCycle || meta.billingCycle,
        inStock: true,
        stockCount: null,
        stockText: '在售',
        warranty: p.warranty || meta.warranty,
        riskLevel: p.riskLevel || meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: p.region || meta.region,
        url: p.url || source.url,
        notes: p.notes || p.title,
        isLiveFetched: true,
      })
    )
  }

  return out
}

/**
 * Engine 11: Generic configurable public JSON feed
 */
export function parseCardShopJsonFeed(payload, source) {
  const map = source.fieldMap || {}
  const rows = readPath(payload, map.listPath) || (Array.isArray(payload) ? payload : [])
  if (!Array.isArray(rows)) return []

  return rows
    .map((row, idx) => {
      const title = String(readPath(row, map.title || 'name') || '').trim()
      const priceVal = Number(readPath(row, map.priceCny || 'price'))
      if (!title || !Number.isFinite(priceVal)) return null
      const stockVal = readPath(row, map.stock || 'stock')
      const buyUrl = resolveUrl(String(readPath(row, map.url || 'url') || source.url || ''), source.url)
      const meta = classifyOfferMeta(title, '', priceVal)
      const stock =
        stockVal !== undefined && stockVal !== null
          ? parseStockInfo(String(stockVal))
          : { inStock: true, stockCount: null, stockText: '有货' }

      return normalizeAccountOffer({
        id: `${source.id}-${idx}`,
        title,
        product: meta.product,
        category: meta.category,
        vendor: meta.vendor,
        sourceType: 'cardshop',
        sourceId: source.id,
        sourceName: source.name,
        engine: 'json-feed',
        form: meta.form,
        priceCny: priceVal,
        originalPrice: `¥${priceVal}${stockVal !== undefined ? ` (库存 ${stockVal})` : ''}`,
        billingCycle: meta.billingCycle,
        inStock: stock.inStock,
        stockCount: stock.stockCount,
        stockText: stock.stockText,
        warranty: meta.warranty,
        riskLevel: meta.riskLevel,
        payment: source.payment || '支付宝 / 微信',
        region: meta.region,
        url: buyUrl,
        notes: title,
        isLiveFetched: true,
      })
    })
    .filter(Boolean)
}

async function collectSingleCardShop(src, usdToCny, fetchImpl) {
  if (src.type === 'static-reference') {
    const normalized = (src.offers || []).map((o, idx) =>
      normalizeAccountOffer({
        ...o,
        id: o.id || `${src.id}-${idx}`,
        sourceId: src.id,
        engine: 'reference',
        isLiveFetched: false,
      })
    )
    return {
      offers: normalized,
      log: { sourceId: src.id, sourceName: src.name, engine: 'reference', status: 'reference', count: normalized.length, url: src.url || '' },
    }
  }

  const t0 = Date.now()
  try {
    const res = await fetchImpl(src.url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(15_000),
    })
    const latencyMs = Date.now() - t0
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`)
      err.httpStatus = res.status
      err.latencyMs = latencyMs
      throw err
    }

    if (src.type === 'json-feed') {
      const payload = await res.json()
      const parsed = parseCardShopJsonFeed(payload, src)
      return {
        source: src,
        offers: parsed,
        log: { sourceId: src.id, sourceName: src.name, engine: src.type, status: 'ok', httpStatus: res.status, latencyMs, count: parsed.length, url: src.url },
      }
    }

    const html = await res.text()
    // Respect anti-bot/CAPTCHA gates strictly — never bypass
    if (/captchaType\s*=\s*["']esa["']|cf-challenge|turnstile\/v0/i.test(html)) {
      return {
        source: src,
        offers: [],
        log: { sourceId: src.id, sourceName: src.name, engine: src.type, status: 'gated', httpStatus: res.status, latencyMs, count: 0, url: src.url, error: '站点开启验证墙，已合规跳过' },
      }
    }

    let parsed = []
    switch (src.type) {
      case 'json-ld':
        parsed = parseSchemaJsonLd(html, src, usdToCny)
        break
      case 'dujiaoka-cardbody':
        parsed = parseDujiaokaCardBodyHtml(html, src)
        break
      case 'dujiaoka-cartzilla':
        parsed = parseDujiaokaCartzillaHtml(html, src)
        break
      case 'dujiaoka-hyper':
        parsed = parseDujiaokaHyperHtml(html, src)
        break
      case 'zblog-xccard':
        parsed = parseZblogXcCardHtml(html, src)
        break
      case 'xiaoheiwan':
        parsed = parseXiaoheiwanHtml(html, src)
        break
      case 'next-dgtsell':
        parsed = parseDgtSellHtml(html, src)
        break
      case 'riseming-sku':
        parsed = parseRisemingHtml(html, src)
        break
      case 'yaoyao-h2':
        parsed = parseYaoyaoHtml(html, src)
        break
      case 'html-pattern':
        parsed = parseRegexPricesHtml(html, src, usdToCny)
        break
      default:
        throw new Error(`Unsupported cardShop engine: ${src.type}`)
    }

    return {
      source: src,
      offers: parsed,
      log: { sourceId: src.id, sourceName: src.name, engine: src.type, status: 'ok', httpStatus: res.status, latencyMs, count: parsed.length, url: src.url },
    }
  } catch (err) {
    return {
      source: src,
      offers: [],
      log: {
        sourceId: src.id,
        sourceName: src.name,
        engine: src.type,
        status: 'error',
        httpStatus: err?.httpStatus || null,
        latencyMs: err?.latencyMs || Date.now() - t0,
        count: 0,
        url: src.url || '',
        error: err instanceof Error ? err.message : String(err),
      },
    }
  }
}

export async function collectCardShops(config, fetchImpl = globalThis.fetch) {
  const usdToCny = Number(config.usdToCny) || 7.25
  const enabled = (config.cardShopSources || []).filter((s) => s.enabled)
  const settled = await Promise.all(enabled.map((src) => collectSingleCardShop(src, usdToCny, fetchImpl)))

  const offers = []
  const logs = []
  for (const item of settled) {
    offers.push(...item.offers)
    logs.push(item.log)
  }

  return { offers, logs, bySource: settled }
}
