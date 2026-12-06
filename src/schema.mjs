export const SOURCE_TYPES = {
  official: { label: '官网直购', color: '#10b981' },
  cardshop: { label: '实时卡网', color: '#f59e0b' },
  telegram: { label: 'Telegram 频道', color: '#38bdf8' },
  x: { label: 'X / 社区情报', color: '#a78bfa' },
  relay: { label: 'API 中转站', color: '#fb7185' },
}

export const RISK_LEVELS = {
  low: { label: '低风险', color: '#10b981' },
  medium: { label: '中风险', color: '#f59e0b' },
  high: { label: '高风险', color: '#ef4444' },
}

export const PRODUCT_CATEGORIES = {
  chatgpt: { label: 'ChatGPT', vendor: 'OpenAI' },
  claude: { label: 'Claude', vendor: 'Anthropic' },
  gemini: { label: 'Gemini', vendor: 'Google' },
  cursor: { label: 'Cursor / IDE', vendor: 'Cursor' },
  codex: { label: 'Codex / 接码', vendor: 'OpenAI' },
  grok: { label: 'Grok / X', vendor: 'xAI' },
  creative: { label: '生图 / 音视频', vendor: 'Creative AI' },
  relay: { label: 'API 额度 / 中转', vendor: 'API Relay' },
  aux: { label: '邮箱 / 辅助号', vendor: 'Aux' },
  other: { label: '其他 AI', vendor: 'Other' },
}

export function inferCategoryFromText(text = '') {
  const t = String(text)
  if (/codex|接码|sms\s*验证/i.test(t)) return 'codex'
  if (/claude|anthropic/i.test(t)) return 'claude'
  if (/gemini|google\s*(ai|one)|veo|flow\s*积分/i.test(t)) return 'gemini'
  if (/cursor|windsurf|copilot|trae|augment|kiro|jetbrains|antigravity/i.test(t)) return 'cursor'
  if (/grok|supergrok|x\s*订阅|x\s*premium/i.test(t)) return 'grok'
  if (/chatgpt|openai|gpt[-\s]*(plus|pro|go|team|5x|20x|4o|5|6)/i.test(t)) return 'chatgpt'
  if (/midjourney|suno|runway|sora|kling|可灵|即梦|生图|gpt-image|flux|nanobanana|banana/i.test(t)) return 'creative'
  if (/中转|api\s*key|api\s*额度|按量|token|openrouter|66code/i.test(t)) return 'relay'
  if (/gmail|outlook|hotmail|apple\s*id|苹果\s*id|谷歌邮箱|google\s*voice|gv号|proton|虚拟卡|wildcard|接码/i.test(t)) return 'aux'
  return 'other'
}

export function normalizeAccountOffer(raw) {
  const title = String(raw.title || raw.notes || raw.product || '未知商品').trim()
  const product = String(raw.product || '未知产品').trim()
  const category = PRODUCT_CATEGORIES[raw.category]
    ? raw.category
    : inferCategoryFromText(`${product} ${title} ${raw.vendor || ''}`)

  const stockCount =
    raw.stockCount !== undefined && raw.stockCount !== null && Number.isFinite(Number(raw.stockCount))
      ? Number(raw.stockCount)
      : null

  let inStock = raw.inStock !== undefined ? Boolean(raw.inStock) : true
  if (stockCount !== null && stockCount <= 0) inStock = false

  const stockText =
    String(raw.stockText || '').trim() ||
    (stockCount !== null ? (stockCount > 0 ? `库存 ${stockCount}` : '缺货') : inStock ? '有货' : '缺货')

  return {
    id: String(raw.id || `${raw.sourceType || 'src'}-${product}-${Math.random().toString(36).slice(2, 7)}`),
    title,
    product,
    category,
    vendor: String(raw.vendor || PRODUCT_CATEGORIES[category]?.vendor || 'Other').trim(),
    sourceType: SOURCE_TYPES[raw.sourceType] ? raw.sourceType : 'cardshop',
    sourceId: String(raw.sourceId || raw.sourceName || 'unknown').trim(),
    sourceName: String(raw.sourceName || '未知渠道').trim(),
    engine: String(raw.engine || raw.sourceType || 'manual').trim(),
    form: String(raw.form || '其他').trim(),
    priceCny: Number.isFinite(Number(raw.priceCny)) ? Math.round(Number(raw.priceCny) * 10000) / 10000 : null,
    originalPrice: String(raw.originalPrice || '').trim(),
    billingCycle: String(raw.billingCycle || '月付').trim(),
    inStock,
    stockCount,
    stockText,
    warranty: String(raw.warranty || '以渠道页面为准').trim(),
    riskLevel: RISK_LEVELS[raw.riskLevel] ? raw.riskLevel : 'medium',
    payment: String(raw.payment || '支付宝 / 微信').trim(),
    region: String(raw.region || '').trim(),
    url: String(raw.url || '').trim(),
    notes: String(raw.notes || '').trim(),
    observedAt: raw.observedAt || new Date().toISOString(),
    isLiveFetched: Boolean(raw.isLiveFetched),
  }
}

export function normalizeRelayModelPrice(raw) {
  return {
    providerId: String(raw.providerId || 'unknown'),
    providerName: String(raw.providerName || raw.providerId || 'Unknown'),
    model: String(raw.model || '').trim(),
    category: raw.category || 'token', // token | image | video
    inputCnyPer1M: raw.inputCnyPer1M !== null && raw.inputCnyPer1M !== undefined ? Number(raw.inputCnyPer1M) : null,
    outputCnyPer1M: raw.outputCnyPer1M !== null && raw.outputCnyPer1M !== undefined ? Number(raw.outputCnyPer1M) : null,
    perRequestCny: raw.perRequestCny !== null && raw.perRequestCny !== undefined ? Number(raw.perRequestCny) : null,
    unit: raw.unit || (raw.category === 'image' ? '张' : raw.category === 'video' ? '次' : '1M tokens'),
    availability7d: raw.availability7d ?? null,
    paymentMethods: raw.paymentMethods || [],
    homepage: raw.homepage || '',
    note: raw.note || '',
  }
}
