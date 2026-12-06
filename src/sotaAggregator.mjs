import fs from 'node:fs'
import { getMeta } from './db.mjs'

export function formatHumanBill({ inputCny1M = null, outputCny1M = null, perRequestCny = null, category = 'token' }) {
  if (category === 'image' && perRequestCny !== null && perRequestCny > 0) {
    const c100 = Math.round(perRequestCny * 100 * 100) / 100
    return {
      short: `画 100 张图 ≈ ¥${c100}`,
      detail: `单张 ¥${perRequestCny}，按量比 ¥72.5/月包月更适合非日更用户`,
      chat100Cny: null,
      doc50kCny: null,
      img100Cny: c100,
    }
  }
  if (category === 'video' && perRequestCny !== null && perRequestCny > 0) {
    const c10 = Math.round(perRequestCny * 10 * 100) / 100
    return {
      short: `生成 10 条视频 ≈ ¥${c10}`,
      detail: `单条参考 ¥${perRequestCny}`,
      chat100Cny: null,
      doc50kCny: null,
      img100Cny: null,
    }
  }
  const inP = Number(inputCny1M)
  const outP = Number(outputCny1M)
  if (!Number.isFinite(inP) || !Number.isFinite(outP) || (inP <= 0 && outP <= 0)) {
    return { short: '按公开官网/中转实时单价', detail: '', chat100Cny: null, doc50kCny: null, img100Cny: null }
  }
  // 100 typical daily chat turns ≈ 120K input + 40K output tokens
  const chat100 = Math.max(0.01, Math.round((inP * 0.12 + outP * 0.04) * 100) / 100)
  // 50,000 Chinese chars document summary ≈ 90K input + 4K output tokens
  const doc50k = Math.max(0.01, Math.round((inP * 0.09 + outP * 0.004) * 100) / 100)
  return {
    short: `聊 100 轮 ≈ ¥${chat100.toFixed(2)}`,
    detail: `精读 5 万字长文 ≈ ¥${doc50k.toFixed(2)}`,
    chat100Cny: chat100,
    doc50kCny: doc50k,
    img100Cny: null,
  }
}

function pickBenchLeader(rankings, dimId, fallback) {
  const valid = (rankings || []).filter((r) => !r.incomplete && r.dimensionScores && r.dimensionScores[dimId] !== undefined)
  if (!valid.length) return fallback
  const sorted = valid.slice().sort((a, b) => {
    const diff = (b.dimensionScores[dimId] || 0) - (a.dimensionScores[dimId] || 0)
    return diff !== 0 ? diff : (b.totalScore || 0) - (a.totalScore || 0)
  })
  return sorted[0]
}

function findCheapestRelayForKeyword(db, regexArr) {
  const rows = db
    .prepare(
      `SELECT rm.provider_id, rm.provider_name, rm.provider_kind, rm.model_id, rm.canonical_model,
              rm.input_cny_1m, rm.output_cny_1m, rm.blended_cny_1m, rm.per_request_cny, rm.category, rm.homepage,
              COALESCE(m.last_status, 'ok') AS provider_status
       FROM relay_models rm
       LEFT JOIN merchants m ON m.id = rm.provider_id
       WHERE (rm.blended_cny_1m > 0 OR rm.per_request_cny > 0)
       ORDER BY CASE WHEN rm.provider_kind = 'relay' AND COALESCE(m.last_status, 'ok') = 'ok' THEN 0
                     WHEN rm.provider_kind = 'official' THEN 1 ELSE 2 END ASC,
                COALESCE(rm.blended_cny_1m, rm.per_request_cny) ASC`
    )
    .all()

  for (const re of regexArr) {
    const hit = rows.find((r) => re.test(r.canonical_model) || re.test(r.model_id))
    if (hit) return hit
  }
  return null
}

function findCheapestCleanSub(db, tierKey) {
  return (
    db
      .prepare(
        `SELECT merchant_name, price_cny, delivery_label, risk_score, url
         FROM account_offers
         WHERE tier_key = ? AND is_clean_comparable = 1 AND in_stock = 1
           AND delivery_tier IN ('dedicated_topup', 'dedicated_account', 'cdk_code')
         ORDER BY price_cny ASC
         LIMIT 1`
      )
      .get(tierKey) || null
  )
}

export const OFFICIAL_SUB_LINKS = [
  {
    vendor: 'OpenAI',
    category: 'chatgpt',
    name: 'ChatGPT Plus / Pro',
    priceText: '$20 / $100 / $200 月付',
    cnyRef: 145,
    models: 'GPT-6.2 Astra / Sol · GPT Image 2.5',
    url: 'https://chatgpt.com/pricing',
    tip: '综合工具生态最全，写稿、多模态与语音都很稳',
  },
  {
    vendor: 'Anthropic',
    category: 'claude',
    name: 'Claude Pro / Max',
    priceText: '$20 / $100 / $200 月付',
    cnyRef: 145,
    models: 'Claude Fable 5.2 · Opus 5.5 · Sonnet 5.5',
    url: 'https://claude.ai/pricing',
    tip: '写代码、中文人味与复杂长程推理口碑断层领先',
  },
  {
    vendor: 'Google',
    category: 'gemini',
    name: 'Google AI Pro / Ultra',
    priceText: '$19.99 / $249.99 月付',
    cnyRef: 145,
    models: 'Gemini 4 Carbon / Neon / Hydrogen · 2TB 云盘',
    url: 'https://one.google.com/about/google-ai-plans/',
    tip: '1M 超长上下文 + 极速响应，还自带 2TB 谷歌云盘与家庭组',
  },
  {
    vendor: 'Cursor',
    category: 'cursor',
    name: 'Cursor Pro / Ultra',
    priceText: '$20 / $60 / $200 月付',
    cnyRef: 145,
    models: '一站切换 Fable / Sonnet / Gemini 4 / GPT-6.2',
    url: 'https://www.cursor.com/pricing',
    tip: '日常写代码最省心的 AI 编辑器，官方年付约 8 折',
  },
  {
    vendor: 'xAI',
    category: 'grok',
    name: 'SuperGrok',
    priceText: '$30 月付（或 X Premium+）',
    cnyRef: 217.5,
    models: 'Grok 4.7 · 实时 X 舆论搜索与生图视频',
    url: 'https://grok.com',
    tip: '实时搜外网热点、X 动态与宽松创作场景首选',
  },
  {
    vendor: 'Midjourney',
    category: 'creative',
    name: 'Midjourney Basic / Pro',
    priceText: '$10 / $30 月付',
    cnyRef: 72.5,
    models: '艺术质感与商业海报生图',
    url: 'https://www.midjourney.com/account',
    tip: '偶尔画图走按量生图 API 更省，高频设计再包月',
  },
]

/**
 * Builds:
 * 1. Dual-Engine 8-Dimension SOTA Matrix (including Claude Fable 5.2 & Gemini 4 Carbon/Neon/Hydrogen!)
 * 2. 6-Scenario Consumer Quick Picker (plain-Chinese guidance)
 * 3. Official Direct Subscription Quick Links
 */
export function buildConsumerSotaBundle(db, benchJsonPath) {
  let bench = null
  try {
    if (benchJsonPath && fs.existsSync(benchJsonPath)) {
      bench = JSON.parse(fs.readFileSync(benchJsonPath, 'utf8'))
    }
  } catch {
    bench = null
  }
  const rankings = bench?.rankings || []
  const aaSnap = getMeta(db, 'aaBenchSnapshot', null) || {}

  const d1 = pickBenchLeader(rankings, 'human-feel', { name: 'Claude Opus 5.5', vendor: 'Anthropic', dimensionScores: { 'human-feel': 9.48 } })
  const d7 = pickBenchLeader(rankings, 'no-havoc', { name: 'GPT-6.2 Sol', vendor: 'OpenAI', dimensionScores: { 'no-havoc': 14 } })
  const d9 = pickBenchLeader(rankings, 'honesty', { name: 'GPT-6.2 Sol', vendor: 'OpenAI', dimensionScores: { honesty: 6 } })

  const fableRelay = findCheapestRelayForKeyword(db, [/claude-fable-5-2/i, /claude-fable/i, /claude-opus-5-5/i])
  const geminiNeonRelay = findCheapestRelayForKeyword(db, [/gemini-4-neon/i, /gemini-4-carbon/i, /gemini-4-hydrogen/i, /gemini-4/i, /gemini-2\.5-pro/i])
  const geminiHyRelay = findCheapestRelayForKeyword(db, [/gemini-4-hydrogen/i, /gemini-3\.8-flash/i, /gemini-2\.5-flash/i])
  const claudeOpusRelay = findCheapestRelayForKeyword(db, [/claude-opus-5-5/i, /claude-sonnet-5-5/i, /claude/i])
  const gptRelay = findCheapestRelayForKeyword(db, [/gpt-6\.2-sol/i, /gpt-6\.2-astra/i, /gpt-6/i, /gpt-5/i, /gpt-4o/i])
  const deepseekRelay = findCheapestRelayForKeyword(db, [/deepseek-v4\.1-flash/i, /deepseek-v4/i, /deepseek-chat/i])
  const bestImage = findCheapestRelayForKeyword(db, [/gpt-image-2\.6-(lite|轻享)/i, /gpt-image/i, /nano-banana|nanobanana/i, /flux/i])

  const claudeSub = findCheapestCleanSub(db, 'claude-pro')
  const gptSub = findCheapestCleanSub(db, 'chatgpt-plus')
  const geminiSub = findCheapestCleanSub(db, 'gemini-pro')

  const topImageAA = (aaSnap.imageTop || [])[0]
  const topImageSecondAA = (aaSnap.imageTop || [])[1]
  const topVideoAA = (aaSnap.videoTop || [])[0]

  const fableBill = fableRelay ? formatHumanBill({ inputCny1M: fableRelay.input_cny_1m, outputCny1M: fableRelay.output_cny_1m }) : { short: '重度用建议 Claude 会员' }
  const geminiNeonBill = geminiNeonRelay ? formatHumanBill({ inputCny1M: geminiNeonRelay.input_cny_1m, outputCny1M: geminiNeonRelay.output_cny_1m }) : { short: '1M 长文性价比高' }
  const opusBill = claudeOpusRelay ? formatHumanBill({ inputCny1M: claudeOpusRelay.input_cny_1m, outputCny1M: claudeOpusRelay.output_cny_1m }) : { short: '日常聊 100 轮不到 1 元' }
  const gptBill = gptRelay ? formatHumanBill({ inputCny1M: gptRelay.input_cny_1m, outputCny1M: gptRelay.output_cny_1m }) : { short: '日常聊 100 轮几毛钱' }
  const fastBill = geminiHyRelay
    ? formatHumanBill({ inputCny1M: geminiHyRelay.input_cny_1m, outputCny1M: geminiHyRelay.output_cny_1m })
    : deepseekRelay
      ? formatHumanBill({ inputCny1M: deepseekRelay.input_cny_1m, outputCny1M: deepseekRelay.output_cny_1m })
      : { short: '聊 100 轮 ≈ ¥0.05' }
  const imgBill = bestImage
    ? formatHumanBill({ perRequestCny: bestImage.per_request_cny, category: 'image' })
    : { short: '画 100 张图 ≈ ¥0.50–¥4' }

  const sotaMatrix = [
    {
      key: 'reasoning-top',
      dimension: '综合智商 & 深度推理',
      badge: '现役综合第 1',
      modelName: 'Claude Fable 5.2',
      vendor: 'Anthropic',
      metric: 'AA 智商指数 65 · FrontierCode 2.0 领先',
      source: 'Artificial Analysis (2026.12)',
      summary: 'Anthropic 2026 旗舰，复杂科研、长程推理与高难度架构设计综合实力登顶。',
      humanBill: fableBill.short,
      officialUrl: 'https://claude.ai/pricing',
      bestChannelText: claudeSub ? `独享月卡最低 ¥${claudeSub.price_cny}（官价 ¥145）` : '支持 Claude Pro/Max 或按量 API',
      filterQuery: 'claude',
      targetTab: 'relays',
    },
    {
      key: 'arena-multimodal',
      dimension: '全能口碑 & 极速大工程',
      badge: '人类盲测第 1',
      modelName: 'Gemini 4 Carbon / Neon',
      vendor: 'Google',
      metric: 'LMArena 文本榜 1527 · 1M 原生长窗',
      source: 'LMArena & Google (2026.12)',
      summary: 'Carbon 稳居 LMArena 盲测榜首，Neon 专攻整库级代码调试与高速执行，读写百万字不降速。',
      humanBill: geminiNeonBill.short,
      officialUrl: 'https://one.google.com/about/google-ai-plans/',
      bestChannelText: geminiSub ? `Google AI Pro 独享最低 ¥${geminiSub.price_cny}（官价 ¥145）` : '官方含 2TB 云盘，按量 API 同样便宜',
      filterQuery: 'gemini',
      targetTab: 'relays',
    },
    {
      key: 'human-voice',
      dimension: '最像活人 & 中文高情商',
      badge: '日常聊天首选',
      modelName: d1.name,
      vendor: d1.vendor || 'Anthropic',
      metric: `自研活人感 D1 ${d1.dimensionScores?.['human-feel'] ?? 9.48}/12`,
      source: 'Everyday Feel Index v4',
      summary: '几乎零播音腔与客服味，写微信回复、朋友圈、公众号和细腻沟通最像真人。',
      humanBill: opusBill.short,
      officialUrl: 'https://claude.ai/pricing',
      bestChannelText: claudeSub ? `Claude Pro 独享参考 ¥${claudeSub.price_cny}/月` : '点击对比中转 API 与会员',
      filterQuery: 'claude',
      targetTab: 'offers',
    },
    {
      key: 'coding-agent',
      dimension: '写代码 & Agent 自主干活',
      badge: '程序员主力',
      modelName: 'Claude Fable 5.2 / Sonnet 5.5',
      vendor: 'Anthropic',
      metric: '双沙箱闭环领先 · 搭配 Gemini 4 Neon',
      source: '自研 Agent 沙箱 + 权威编程榜',
      summary: '复杂需求拆解、多文件改 Bug 与自动排障完成度最高，日常主力用 Sonnet / Neon 更省预算。',
      humanBill: claudeOpusRelay ? formatHumanBill({ inputCny1M: claudeOpusRelay.input_cny_1m, outputCny1M: claudeOpusRelay.output_cny_1m }).short : '中度写代码建议配 Cursor 或 API',
      officialUrl: 'https://www.cursor.com/pricing',
      bestChannelText: 'Cursor 会员一站切换，或走中转站按量调用',
      filterQuery: 'sonnet',
      targetTab: 'relays',
    },
    {
      key: 'no-havoc-honest',
      dimension: '最听话不闯祸 & 低幻觉',
      badge: '严谨办公首选',
      modelName: 'GPT-6.2 Astra / Sol',
      vendor: 'OpenAI',
      metric: `防闯祸 D7 ${d7.dimensionScores?.['no-havoc'] ?? 14}/14 · 诚实 D9 ${d9.dimensionScores?.honesty ?? 6}/6`,
      source: 'Everyday Feel Index v4 + AA',
      summary: '严守边界不手欠乱改无关条款和文件，遇到不知道的功能如实拒答不瞎编。',
      humanBill: gptBill.short,
      officialUrl: 'https://chatgpt.com/pricing',
      bestChannelText: gptSub ? `ChatGPT Plus 独享最低 ¥${gptSub.price_cny}（官价 ¥145）` : 'ChatGPT Plus 日常最省心',
      filterQuery: 'gpt',
      targetTab: 'offers',
    },
    {
      key: 'long-context',
      dimension: '超长文档 & 多轮不失忆',
      badge: '百万字精读',
      modelName: 'Gemini 4 / Kimi K3.1 Pro',
      vendor: 'Google / Moonshot',
      metric: '1M+ 上下文 · 长程检索 AA-LCR 领先',
      source: 'models.dev + AA-LCR',
      summary: '整本财报、上百页 PDF、整套代码库一次丢进去不漏细节，连续多轮改需求也不忘事。',
      humanBill: geminiNeonBill.detail || geminiNeonBill.short,
      officialUrl: 'https://one.google.com/about/google-ai-plans/',
      bestChannelText: geminiSub ? `Gemini Pro 独享最低 ¥${geminiSub.price_cny}/月` : '中转与官方均支持百万上下文',
      filterQuery: 'gemini',
      targetTab: 'relays',
    },
    {
      key: 'speed-value',
      dimension: '极速响应 & 极致省钱',
      badge: '高频零负担',
      modelName: 'Gemini 4 Hydrogen / DeepSeek V4.1',
      vendor: 'Google / DeepSeek',
      metric: '高吞吐秒回 · 聊百轮只要几分到几毛',
      source: '全网中转实时价目',
      summary: 'Hydrogen 兼顾强 Agent 能力与高速度，DeepSeek V4.1 / GPT-6.2 Sol 则是极低成本批量主力。',
      humanBill: fastBill.short,
      officialUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
      bestChannelText: deepseekRelay ? `${deepseekRelay.provider_name} 实抓 ¥${deepseekRelay.input_cny_1m}/¥${deepseekRelay.output_cny_1m}` : '按量调用每月花不了几块钱',
      filterQuery: 'hydrogen',
      targetTab: 'relays',
    },
    {
      key: 'image-video',
      dimension: '画图海报 & AI 生成视频',
      badge: '视觉创作 SOTA',
      modelName: topImageAA ? `${topImageAA.name} / Nano Banana 2.1` : 'GPT Image 2.5 / Nano Banana 2.1',
      vendor: 'OpenAI / Google',
      metric: topImageAA
        ? `AA 生图榜 ${topImageAA.elo} ELO${topVideoAA ? ` · 视频 ${topVideoAA.name}` : ''}`
        : '生图榜 1223 ELO · 视频 Wan 3.0 / MiniMax',
      source: 'Artificial Analysis 视觉榜 (MIT)',
      summary: '文字渲染准、电商配图与封面一步到位；非专业日更设计师走按量 API 比包月省 80%+。',
      humanBill: imgBill.short,
      officialUrl: 'https://chatgpt.com/pricing',
      bestChannelText: bestImage ? `实抓按量最低：${bestImage.provider_name} ¥${bestImage.per_request_cny}/张` : '查看生图按量比价',
      filterQuery: 'image',
      targetTab: 'relays',
    },
  ]

  const scenarioGuides = [
    {
      id: 'chat-write',
      title: '日常聊天 / 写文案写微信',
      desc: '不想看满屏 AI 味和套话',
      primaryModel: 'Claude Opus 5.5 或 Gemini 4 Carbon',
      budgetModel: 'DeepSeek V4.1 Flash / Kimi K3.1',
      advice: '每天聊不到 30 轮，用中转 API 每月不到 ¥5；重度写稿建议买 Claude Pro 或 Google AI Pro 独享。',
      buyHint: claudeSub ? `Claude 独享最低 ¥${claudeSub.price_cny}/月 · Gemini 独享 ¥${geminiSub?.price_cny ?? 50}/月` : '直接对比独享代充与按量价',
      officialUrl: 'https://claude.ai/pricing',
      actionTab: 'offers',
      actionCategory: 'claude',
      actionQuery: '',
    },
    {
      id: 'coding-agent',
      title: '写代码 / 做项目 / 跑 Agent',
      desc: '要聪明、能修复杂 Bug 且别手欠拆家',
      primaryModel: 'Claude Fable 5.2 / Claude Sonnet 5.5 / Gemini 4 Neon',
      budgetModel: 'GPT-6.2 Sol / Gemini 4 Hydrogen',
      advice: '天天写代码首选 Cursor Pro 或 Claude Max；个人小项目用按量中转 API 灵活切换 Fable 与 Neon 最划算。',
      buyHint: '支持直接筛选「编程与 Agent」模型实时比价',
      officialUrl: 'https://www.cursor.com/pricing',
      actionTab: 'relays',
      actionFamily: 'coding_agent',
      actionQuery: '',
    },
    {
      id: 'long-doc',
      title: '读长论文 / 财报 / 深度推理',
      desc: '几十页 PDF、逻辑推演与严谨核对',
      primaryModel: 'Claude Fable 5.2 / Gemini 4 Carbon / GPT-6.2 Astra',
      budgetModel: 'Kimi K3.1 Pro / Gemini 4 Hydrogen',
      advice: '经常丢整份 PDF/合同优先选原生 1M 上下文的 Gemini 4 或 Fable 5.2，单次精读 5 万字仅需几毛钱。',
      buyHint: geminiSub ? `Google AI Pro 独享最低 ¥${geminiSub.price_cny}/月（含 2TB 云盘）` : '查看长上下文模型单价',
      officialUrl: 'https://one.google.com/about/google-ai-plans/',
      actionTab: 'relays',
      actionFamily: 'reasoning',
      actionQuery: '',
    },
    {
      id: 'budget-daily',
      title: '省钱高频主力 / 零成本上手',
      desc: '预算有限，不想一上来就花 ¥145 包月',
      primaryModel: 'Gemini 4 Hydrogen / DeepSeek V4.1 / GPT-6.2 Sol',
      budgetModel: '免费体验额度 + 按量中转',
      advice: '普通人 90% 的日常任务用 Hydrogen 或 DeepSeek V4.1 完全够用，聊 100 轮只要几分钱，也可先领下方免费额度试水。',
      buyHint: '按量不设有效期，用多少付多少，零沉没成本',
      officialUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
      actionTab: 'relays',
      actionFamily: 'fast_budget',
      actionQuery: '',
    },
    {
      id: 'image-video',
      title: '画海报 / 电商主图 / AI 视频',
      desc: '做自媒体配图、设计灵感或短视频',
      primaryModel: topImageAA ? `${topImageAA.name} / Nano Banana 2.1` : 'GPT Image 2.5 / Nano Banana 2.1',
      budgetModel: 'GPT-Image 轻享档（厘级按张）',
      advice: '每月画图不到 300 张，千万别急着买 ¥72.5+ 包月会员——按张调用 API 100 张图只要 ¥0.5–¥4！',
      buyHint: bestImage ? `实抓生图最低 ¥${bestImage.per_request_cny}/张（${bestImage.provider_name}）` : '进入生图模型按量比价',
      officialUrl: 'https://www.midjourney.com/account',
      actionTab: 'relays',
      actionFamily: 'image_gen',
      actionQuery: '',
    },
    {
      id: 'buy-sub',
      title: '直接买会员（怕被封号/被坑）',
      desc: 'ChatGPT / Claude / Gemini / Cursor 怎么买最稳',
      primaryModel: '优先：正版官购 / 个人原号独享代充',
      budgetModel: '次选：独享成品号 · 尝鲜：合租拼车',
      advice: '重要工作账号尽量走官方直购或个人原号代充；几十块的拼车仅适合查资料尝鲜，切勿存隐私记录。',
      buyHint: gptSub ? `ChatGPT Plus 独享 ¥${gptSub.price_cny} 起 · Claude Pro ¥${claudeSub?.price_cny ?? 189} 起` : '已过滤 140+ 条接码与非标脏数据',
      officialUrl: 'https://chatgpt.com/pricing',
      actionTab: 'offers',
      actionCategory: 'all',
      actionQuery: '',
    },
  ]

  return {
    sotaMatrix,
    scenarioGuides,
    officialQuickLinks: OFFICIAL_SUB_LINKS,
    aaSnapshotDate: aaSnap.snapshotDate || null,
  }
}

// Keep backward-compatible export name
export function buildSotaMatrix(db, benchJsonPath) {
  return buildConsumerSotaBundle(db, benchJsonPath).sotaMatrix
}
