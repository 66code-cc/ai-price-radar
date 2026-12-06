/**
 * Strict SKU Normalization, Dirty-Data Isolation & Objective Stability/Risk Engine
 *
 * Key guarantees:
 * 1. NEVER mix SMS verification codes (¥2.28), blank accounts, 1-day trials, or shared carpools
 *    into dedicated monthly subscription lowest-price spotlights.
 * 2. NEVER mix tiers (e.g. Claude Max 5x vs 20x, Gemini Pro vs Ultra, ChatGPT Plus vs Pro 5x/20x).
 * 3. Objective, verifiable 0-100 stability scoring (no defamatory subjective labels).
 */

export const DELIVERY_TIERS = {
  official_direct: { label: '官方直购', short: '官购', baseScore: 25 },
  dedicated_topup: { label: '独享代充', short: '代充', baseScore: 22 },
  dedicated_account: { label: '独享成品', short: '成品', baseScore: 16 },
  cdk_code: { label: '卡密 CDK', short: 'CDK', baseScore: 15 },
  shared_pool: { label: '合租拼车', short: '拼车', baseScore: 10 },
  trial_short: { label: '短期体验', short: '体验', baseScore: 4 },
  aux_tool: { label: '辅助 / 接码', short: '辅助', baseScore: 12 },
}

export const OFFICIAL_TIER_REFS_CNY = {
  'chatgpt-plus': { label: 'ChatGPT Plus', refCny: 145, minSaneDedicated: 65, minSaneShared: 15, category: 'chatgpt', vendor: 'OpenAI' },
  'chatgpt-pro-5x': { label: 'ChatGPT Pro 5x ($100)', refCny: 725, minSaneDedicated: 280, minSaneShared: 80, category: 'chatgpt', vendor: 'OpenAI' },
  'chatgpt-pro-20x': { label: 'ChatGPT Pro 20x ($200)', refCny: 1450, minSaneDedicated: 550, minSaneShared: 150, category: 'chatgpt', vendor: 'OpenAI' },
  'chatgpt-team': { label: 'ChatGPT Team / Business', refCny: 180, minSaneDedicated: 35, minSaneShared: 15, category: 'chatgpt', vendor: 'OpenAI' },
  'claude-pro': { label: 'Claude Pro', refCny: 145, minSaneDedicated: 70, minSaneShared: 25, category: 'claude', vendor: 'Anthropic' },
  'claude-max-5x': { label: 'Claude Max 5x ($100)', refCny: 725, minSaneDedicated: 320, minSaneShared: 90, category: 'claude', vendor: 'Anthropic' },
  'claude-max-20x': { label: 'Claude Max 20x ($200)', refCny: 1450, minSaneDedicated: 650, minSaneShared: 180, category: 'claude', vendor: 'Anthropic' },
  'gemini-pro': { label: 'Gemini Pro / Google One', refCny: 145, minSaneDedicated: 28, minSaneShared: 10, category: 'gemini', vendor: 'Google' },
  'gemini-ultra': { label: 'Gemini Ultra ($100–$250)', refCny: 1812, minSaneDedicated: 180, minSaneShared: 45, category: 'gemini', vendor: 'Google' },
  'cursor-pro': { label: 'Cursor Pro', refCny: 145, minSaneDedicated: 65, minSaneShared: 25, category: 'cursor', vendor: 'Cursor' },
  'supergrok': { label: 'SuperGrok', refCny: 217.5, minSaneDedicated: 70, minSaneShared: 25, category: 'grok', vendor: 'xAI' },
  'midjourney': { label: 'Midjourney', refCny: 72.5, minSaneDedicated: 45, minSaneShared: 12, category: 'creative', vendor: 'Midjourney' },
}

const NOISE_AUX_RE =
  /接码|短信验证|sms|验证码|空白号|白号|普号|普通号|普通成品|纯手工注册|谷歌邮箱|gmail|outlook|hotmail|proton|apple\s*id|苹果\s*id|google\s*voice|\bgv号\b|保号|解封|教程|代注册|学生认证工具|代过认证/i

const TRIAL_SHORT_RE = /日抛|单日|1天|一天|3天|三天|7天|七天|周卡|试用|体验|首登|临时|次卡|体验卡/i

const SHARED_RE = /合租|拼车|共享|家庭组|车位|母号|拼单|多人|镜像/i

const DEDICATED_TOPUP_RE = /代充|直充|原号|续费|升级|代付|代开|代订阅|官充/i

const CDK_RE = /\bcdk\b|激活码|卡密|兑换码|自助充值|礼品卡/i

/**
 * Cleans and classifies a raw card-shop or official offer into strict tier_key + delivery_tier
 * and determines whether it belongs in the primary comparable price pool.
 */
export function cleanAndClassifyOffer(raw) {
  const title = String(raw.title || raw.product || '').trim()
  const desc = String(raw.notes || '').trim()
  const combined = `${title} ${desc}`
  const priceCny = Number.isFinite(Number(raw.priceCny)) ? Math.round(Number(raw.priceCny) * 100) / 100 : null

  // 1. Determine delivery tier strictly
  let deliveryTier = 'dedicated_account'
  if (raw.sourceType === 'official') {
    deliveryTier = 'official_direct'
  } else if (NOISE_AUX_RE.test(title) && !/(plus|pro|max|ultra|supergrok|team)\s*(会员|订阅|代充|独享|月卡|年卡)/i.test(title)) {
    deliveryTier = 'aux_tool'
  } else if (TRIAL_SHORT_RE.test(title)) {
    deliveryTier = 'trial_short'
  } else if (SHARED_RE.test(combined)) {
    deliveryTier = 'shared_pool'
  } else if (DEDICATED_TOPUP_RE.test(title)) {
    deliveryTier = 'dedicated_topup'
  } else if (CDK_RE.test(title)) {
    deliveryTier = 'cdk_code'
  } else if (raw.form === '合租拼车') {
    deliveryTier = 'shared_pool'
  } else if (raw.form === '独享代充') {
    deliveryTier = 'dedicated_topup'
  } else if (raw.form === '卡密CDK') {
    deliveryTier = 'cdk_code'
  } else if (raw.form === '辅助接码' || raw.category === 'aux') {
    deliveryTier = 'aux_tool'
  } else if (raw.form === '日抛体验') {
    deliveryTier = 'trial_short'
  }

  // 2. Determine strict comparable tierKey
  let tierKey = 'other'
  let category = raw.category || 'other'
  let product = raw.product || title.slice(0, 34)
  let vendor = raw.vendor || 'Other'

  if (deliveryTier === 'aux_tool') {
    tierKey = 'aux-tool'
    category = /codex/i.test(title) ? 'aux' : category === 'other' ? 'aux' : category
  } else if (/claude/i.test(title)) {
    category = 'claude'
    vendor = 'Anthropic'
    if (/20x|ultra|\b200\b/i.test(title)) {
      tierKey = 'claude-max-20x'
      product = 'Claude Max 20x ($200)'
    } else if (/max|5x|\b100\b/i.test(title)) {
      tierKey = 'claude-max-5x'
      product = 'Claude Max 5x ($100)'
    } else if (/pro/i.test(title)) {
      tierKey = 'claude-pro'
      product = 'Claude Pro'
    } else {
      tierKey = 'claude-other'
    }
  } else if (/gemini|google\s*(ai|one)/i.test(title)) {
    category = 'gemini'
    vendor = 'Google'
    if (/ultra|25000\s*flow|10,?000\s*flow|250/i.test(combined) && !/pro\s*[\/|&]\s*ultra/i.test(title)) {
      tierKey = 'gemini-ultra'
      product = 'Gemini Ultra'
    } else if (/pro|advanced|one|2tb|学生/i.test(title)) {
      tierKey = 'gemini-pro'
      product = 'Gemini Pro / Google One'
    } else {
      tierKey = 'gemini-other'
    }
  } else if (/cursor/i.test(title)) {
    category = 'cursor'
    vendor = 'Cursor'
    if (/pro|会员|订阅|套餐|ultra/i.test(title)) {
      tierKey = 'cursor-pro'
      product = /ultra|200/i.test(title) ? 'Cursor Ultra ($200)' : /pro\+/i.test(title) ? 'Cursor Pro+' : 'Cursor Pro'
    } else {
      tierKey = 'cursor-other'
    }
  } else if (/grok|supergrok/i.test(title)) {
    category = 'grok'
    vendor = 'xAI'
    tierKey = 'supergrok'
    product = /heavy|ultra/i.test(title) ? 'SuperGrok Heavy' : 'SuperGrok'
  } else if (/chatgpt|openai|\bgpt\b/i.test(title) || (category === 'chatgpt' && /plus|pro|team/i.test(title))) {
    category = 'chatgpt'
    vendor = 'OpenAI'
    if (/pro.*(20x|200)|pro20x|pro\s*200/i.test(title)) {
      tierKey = 'chatgpt-pro-20x'
      product = 'ChatGPT Pro 20x ($200)'
    } else if (/pro.*(5x|10x|100)|pro5x|pro\s*100/i.test(title)) {
      tierKey = 'chatgpt-pro-5x'
      product = 'ChatGPT Pro 5x ($100)'
    } else if (/team|business|企业/i.test(title)) {
      tierKey = 'chatgpt-team'
      product = 'ChatGPT Team'
    } else if (/plus/i.test(title)) {
      tierKey = 'chatgpt-plus'
      product = 'ChatGPT Plus'
    } else if (/go\b/i.test(title)) {
      tierKey = 'chatgpt-go'
      product = 'ChatGPT Go'
    } else {
      tierKey = 'chatgpt-other'
    }
  } else if (/midjourney/i.test(title)) {
    category = 'creative'
    vendor = 'Midjourney'
    tierKey = 'midjourney'
    product = 'Midjourney'
  }

  // 3. Sanity-check price against official reference to isolate dirty / misclassified listings!
  const ref = OFFICIAL_TIER_REFS_CNY[tierKey] || null
  let isCleanComparable =
    deliveryTier !== 'aux_tool' &&
    deliveryTier !== 'trial_short' &&
    priceCny !== null &&
    priceCny > 0 &&
    Boolean(ref)

  // Reject impossible prices from main comparison pool (e.g. ¥14 claiming to be Gemini Ultra, or ¥5 claiming to be Plus)
  let anomalyNote = ''
  if (isCleanComparable && ref) {
    const minSane = deliveryTier === 'shared_pool' ? ref.minSaneShared : ref.minSaneDedicated
    const maxSane = deliveryTier === 'shared_pool' ? ref.refCny * 0.95 : ref.refCny * 2.2
    if (priceCny < minSane) {
      isCleanComparable = false
      anomalyNote = `价格 ¥${priceCny} 显著低于同类合理区间（≥¥${minSane}），疑似非完整月卡/单次项，已移出主比价池`
    } else if (priceCny > maxSane) {
      isCleanComparable = false
      anomalyNote = `价格 ¥${priceCny} 高于单月单席位常规上限，疑似多年包或整车多席位套餐，已单独隔离`
    } else if (raw.billingCycle === '年付' || raw.billingCycle === '半年付' || raw.billingCycle === '季付') {
      isCleanComparable = false
      anomalyNote = `非月付周期（${raw.billingCycle}），单独展示不与月付混比`
    }
  }

  // Reject vague combo listings like "Pro / Max 代充" where the headline price is only the cheaper SKU
  if (/pro\s*[\/|&]\s*(max|ultra)/i.test(title) && (tierKey.includes('max') || tierKey.includes('ultra'))) {
    isCleanComparable = false
  }

  const officialRefCny = ref ? ref.refCny : null
  const priceDeviationPct =
    officialRefCny && priceCny !== null && officialRefCny > 0
      ? Math.round(((priceCny - officialRefCny) / officialRefCny) * 1000) / 10
      : null

  return {
    ...raw,
    title,
    product,
    tierKey,
    category,
    vendor,
    deliveryTier,
    deliveryLabel: DELIVERY_TIERS[deliveryTier]?.label || '其他',
    isCleanComparable,
    priceCny,
    officialRefCny,
    priceDeviationPct,
    anomalyNote,
  }
}

/**
 * Canonicalizes relay model names across providers (OpenRouter, New-API, Shengsuanyun, 66code, models.dev)
 * so the same model can be compared side-by-side cleanly.
 */
export function canonicalizeModelMeta(rawModelId, categoryHint = 'token') {
  const raw = String(rawModelId || '').trim()
  const lower = raw.toLowerCase()
  const stripped = lower
    .replace(/^(openai|anthropic|google|deepseek|x-ai|xai|zhipuai|zai-org|z-ai|moonshotai|alibaba|qwen|tencent|meta-llama|mistralai|bytedance|volcengine|minimax|stepfun-ai)\//i, '')
    .replace(/-ent$|-vip$|-highspeed$|:free$|:nitro$/i, '')

  let category = categoryHint
  if (/image|flux|dall-e|midjourney|mj|ideogram|seedream|imagen|banana|wanx|recraft|gpt-image/i.test(stripped)) {
    category = 'image'
  } else if (/sora|veo|kling|runway|luma|seedance|vidu|video|wan2/i.test(stripped)) {
    category = 'video'
  }

  let modelFamily = 'other'
  if (category === 'image') {
    modelFamily = 'image_gen'
  } else if (category === 'video') {
    modelFamily = 'video_gen'
  } else if (/opus|sonnet|codex|coder|devstral|swe/i.test(stripped)) {
    modelFamily = 'coding_agent'
  } else if (/reasoner|\br1\b|^o[134]\b|thinking|pro-preview|deep-think/i.test(stripped)) {
    modelFamily = 'reasoning'
  } else if (/flash|mini|nano|haiku|lite|air|turbo|sol\b|hydrogen/i.test(stripped)) {
    modelFamily = 'fast_budget'
  } else if (/gpt-[456]|gemini-[234]|claude|deepseek-v|grok-[34]|glm-[45]|kimi-k|qwen[34]|hy4/i.test(stripped)) {
    modelFamily = 'chat_flagship'
  }

  return {
    canonicalModel: stripped,
    category,
    modelFamily,
  }
}

export const MODEL_FAMILIES = {
  chat_flagship: '对话旗舰',
  coding_agent: '编程与 Agent',
  reasoning: '深度推理',
  fast_budget: '极速高性价比',
  image_gen: '生图模型',
  video_gen: '视频生成',
  other: '其他模型',
}

/**
 * Transparent, objective 0-100 stability score for a merchant (relay or cardshop).
 * Strictly derived from verifiable technical & policy signals.
 */
export function computeMerchantStability({
  kind,
  uptime7d = null,
  avgLatencyMs = null,
  lastStatus = 'ok',
  pricingTransparent = false,
  activeItemCount = 0,
  paymentMethods = [],
  warrantyPolicy = '',
  anomalyRatio = 0,
}) {
  const reasons = []
  let score = 0

  // 1. Live Probe Health & 7d Uptime (35 pts)
  if (lastStatus !== 'ok') {
    score += 10
    reasons.push('最近一次定时探活超时或报错（+10/35）')
  } else if (uptime7d !== null) {
    const upPts = Math.round((Math.max(0, Math.min(100, uptime7d)) / 100) * 30)
    const latPts = avgLatencyMs !== null && avgLatencyMs <= 2500 ? 5 : avgLatencyMs !== null && avgLatencyMs <= 6000 ? 3 : 1
    score += upPts + latPts
    reasons.push(`近 7 日探活在线率 ${uptime7d}%${avgLatencyMs ? `，均值 ${avgLatencyMs}ms` : ''}（+${upPts + latPts}/35）`)
  } else {
    score += 28
    reasons.push('当前探活在线，持续累积 7 日稳定性记录（+28/35）')
  }

  // 2. Pricing & Information Transparency (25 pts)
  if (kind === 'official') {
    score += 25
    reasons.push('官方源头直连/公开标价（+25/25）')
  } else if (pricingTransparent) {
    score += 23
    reasons.push('公开免登录价目接口或结构化商品页，计费透明（+23/25）')
  } else {
    score += 14
    reasons.push('半公开价目页，建议下单前二次核对实际汇率/倍率（+14/25）')
  }

  // 3. Delivery & Warranty Clarity + Anomaly Penalty (25 pts)
  let policyPts = kind === 'official' ? 25 : kind === 'relay' ? 21 : 16
  if (/官方|开票|30天|质保|按量|公开状态/i.test(warrantyPolicy)) {
    policyPts = Math.min(25, policyPts + 3)
  } else if (/首登|不退|无售后/i.test(warrantyPolicy)) {
    policyPts = Math.max(6, policyPts - 6)
    reasons.push('售后口径偏窄（仅首登或无长期质保）')
  }
  if (anomalyRatio > 0.35) {
    policyPts = Math.max(5, policyPts - 8)
    reasons.push(`存在较多异常低价或非标 SKU（占比 ${Math.round(anomalyRatio * 100)}%），已自动过滤主榜`)
  }
  score += policyPts

  // 4. Coverage & Traceable Payment (15 pts)
  const payStr = Array.isArray(paymentMethods) ? paymentMethods.join(' ') : String(paymentMethods || '')
  let covPts = 0
  if (/支付宝|微信|对公|信用卡|Apple|Google|Stripe/i.test(payStr)) covPts += 8
  else if (payStr) covPts += 5
  if (activeItemCount >= 15) covPts += 7
  else if (activeItemCount >= 5) covPts += 5
  else if (activeItemCount >= 1) covPts += 3
  score += covPts

  score = Math.max(0, Math.min(100, Math.round(score)))
  const tier = score >= 80 ? 'stable' : score >= 58 ? 'caution' : 'elevated'
  return { score, tier, reasons }
}

/**
 * Per-offer risk & transparency score (0-100) combining delivery form, price deviation, warranty & merchant health.
 */
export function computeOfferRisk(offer, merchantStabilityScore = 75) {
  const reasons = []
  const deliveryBase = DELIVERY_TIERS[offer.deliveryTier]?.baseScore ?? 12
  let score = Math.round(merchantStabilityScore * 0.45) + deliveryBase + 25

  if (offer.deliveryTier === 'official_direct') {
    reasons.push('官方直购渠道，风控与账单保障最完整')
  } else if (offer.deliveryTier === 'dedicated_topup') {
    reasons.push('个人原号独享代充，隐私隔离优于成品号与拼车')
  } else if (offer.deliveryTier === 'shared_pool') {
    score -= 10
    reasons.push('多人合租拼车：存在会话隐私隔离与限流排队风险')
  } else if (offer.deliveryTier === 'trial_short') {
    score -= 22
    reasons.push('短期体验/日抛形态：不适合长期沉淀对话与工作流')
  } else if (offer.deliveryTier === 'aux_tool') {
    reasons.push('辅助工具/接码类商品，不参与正式月付订阅比价')
  }

  if (offer.priceDeviationPct !== null && offer.deliveryTier !== 'shared_pool') {
    if (offer.priceDeviationPct <= -55) {
      score -= 18
      reasons.push(`低于美区官价 ${Math.abs(offer.priceDeviationPct)}%，请核实低价区/活动号来源与掉单条款`)
    } else if (offer.priceDeviationPct <= -35) {
      score -= 7
      reasons.push(`低于美区官价 ${Math.abs(offer.priceDeviationPct)}%，建议确认支付区与售后质保`)
    }
  }

  if (/首登|不退/.test(offer.warranty || '')) {
    score -= 14
    reasons.push('仅保首登或无持续售后，不建议存放重要资料')
  } else if (/开票|30天|官方账单/.test(offer.warranty || '')) {
    score += 5
    reasons.push('标明较明确售后或开票口径')
  }

  if (offer.anomalyNote) {
    score -= 12
    reasons.push(offer.anomalyNote)
  }

  score = Math.max(10, Math.min(100, Math.round(score)))
  const tier = score >= 78 ? 'stable' : score >= 55 ? 'caution' : 'elevated'
  return { score, tier, reasons }
}
