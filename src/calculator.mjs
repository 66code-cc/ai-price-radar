/**
 * Objective cost comparison calculator across 4 deployment paths:
 * 1) Official subscription (Pro / Max / Midjourney)
 * 2) Shared / card-shop subscription
 * 3) Official direct API (USD list price × FX)
 * 4) Aggregated API relay (66code live rates)
 *
 * Designed to be brutally honest: recommends Official Subscription whenever heavy flat-rate
 * usage genuinely beats pay-as-you-go API!
 */

export function calculateMonthlyComparison({
  inputTokensM = 5, // million input tokens per month
  outputTokensM = 1.5, // million output tokens per month
  images1k = 500, // 1K images per month
  modelTier = 'claude-sonnet', // 'claude-sonnet' | 'claude-opus' | 'gpt-flagship' | 'deepseek'
  usdToCny = 7.25,
}) {
  // Reference list prices (USD/1M for overseas official, CNY/1M for 66code verified 2026-12)
  const tierTable = {
    'claude-sonnet': {
      label: 'Claude Sonnet 旗舰编程线',
      officialSubCny: 145,
      officialSubNote: 'Claude Pro ($20/月，重度需升级 Max $100/月)',
      officialApiInCny: 3.0 * usdToCny,
      officialApiOutCny: 15.0 * usdToCny,
      relayInCny: 1.0,
      relayOutCny: 5.0,
      relayName: '66code claude-sonnet-5-5',
    },
    'claude-opus': {
      label: 'Claude Opus 顶配推理线',
      officialSubCny: 725,
      officialSubNote: 'Claude Max 5x ($100/月)',
      officialApiInCny: 15.0 * usdToCny,
      officialApiOutCny: 75.0 * usdToCny,
      relayInCny: 2.0,
      relayOutCny: 10.0,
      relayName: '66code claude-opus-5-5',
    },
    'gpt-flagship': {
      label: 'GPT 旗舰通用/代码线',
      officialSubCny: 145,
      officialSubNote: 'ChatGPT Plus ($20/月)',
      officialApiInCny: 2.5 * usdToCny,
      officialApiOutCny: 10.0 * usdToCny,
      relayInCny: 0.64,
      relayOutCny: 3.2,
      relayName: '66code gpt-6.2-astra',
    },
    deepseek: {
      label: 'DeepSeek 高性价比线',
      officialSubCny: 0,
      officialSubNote: '官方网页免费（API 按量计费）',
      officialApiInCny: 2.0,
      officialApiOutCny: 8.0,
      relayInCny: 0.16284,
      relayOutCny: 0.65136,
      relayName: '66code deepseek-v4.1-flash',
    },
  }

  const tier = tierTable[modelTier] || tierTable['claude-sonnet']

  // Image costs per month
  const officialImgCny = images1k * (0.04 * usdToCny) // ~$0.04/1K standard reference
  const relayLiteImgCny = images1k * 0.005 // 66code gpt-image-*-lite (1K) = ¥0.005
  const relayStdImgCny = images1k * 0.20 // 66code gpt-image-*-ent = ¥0.20 (nano-banana* = ¥0.10)

  const officialApiTextCny = inputTokensM * tier.officialApiInCny + outputTokensM * tier.officialApiOutCny
  const relayTextCny = inputTokensM * tier.relayInCny + outputTokensM * tier.relayOutCny

  // Subscription total (if heavy images > 200, add Midjourney Basic $10 ≈ ¥72.5 or image API)
  const subImageAddon = images1k > 0 ? Math.ceil(images1k / 200) * 72.5 : 0
  const officialSubTotal = tier.officialSubCny + subImageAddon

  const options = [
    {
      id: 'official-sub',
      name: '官方订阅套餐',
      monthlyCny: Math.round(officialSubTotal * 100) / 100,
      breakdown: `${tier.officialSubNote}${images1k > 0 ? ` + 生图约 ¥${subImageAddon.toFixed(0)}` : ''}`,
      pros: '官方原生保障、长上下文重度写代码无封号与缓存焦虑',
      cons: '需外币支付方式；多厂牌同时订阅叠加贵；不适合程序化批量生图',
    },
    {
      id: 'official-api',
      name: '官方直连 API（按量）',
      monthlyCny: Math.round((officialApiTextCny + officialImgCny) * 100) / 100,
      breakdown: `文本 ¥${officialApiTextCny.toFixed(2)} + 生图 ¥${officialImgCny.toFixed(2)}`,
      pros: '绝对原厂、原生 Prompt Caching 完整可用、企业合规清晰',
      cons: '美元原价汇率高、需海外信用卡并分别管理多家账单',
    },
    {
      id: 'relay-lite',
      name: '聚合中转 API（66code 实测价 + 5 厘轻享生图）',
      monthlyCny: Math.round((relayTextCny + relayLiteImgCny) * 100) / 100,
      breakdown: `文本 ¥${relayTextCny.toFixed(2)} (${tier.relayName}) + 1K 轻享生图 ¥${relayLiteImgCny.toFixed(2)}`,
      pros: '一个 Key 通多家、支持支付宝/USDT、批量 1K 轻享草图成本极低（¥5/1000 张）',
      cons: '仅限上游支持地区（不含中国大陆）；极重度连续写代码需关注缓存与渠道稳定性',
    },
    {
      id: 'relay-std',
      name: '聚合中转 API（66code 文本 + 企业档生图 ¥0.20/张）',
      monthlyCny: Math.round((relayTextCny + relayStdImgCny) * 100) / 100,
      breakdown: `文本 ¥${relayTextCny.toFixed(2)} + 企业档生图 ¥${relayStdImgCny.toFixed(2)}`,
      pros: '画质高于轻享档，支持高规格出图，仍保留统一 Key 与公开价目优势',
      cons: '仅限上游支持地区；单张企业档生图 ¥0.20（另有 nano-banana* ¥0.10/张）',
    },
  ].sort((a, b) => a.monthlyCny - b.monthlyCny)

  return {
    tierLabel: tier.label,
    inputs: { inputTokensM, outputTokensM, images1k, modelTier, usdToCny },
    recommendation: options[0],
    options,
  }
}
