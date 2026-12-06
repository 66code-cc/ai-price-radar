import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTelegramPublicHtml } from '../src/collectors/telegramCollector.mjs'
import {
  parseCardShopJsonFeed,
  parseSchemaJsonLd,
  parseDujiaokaCardBodyHtml,
  parseDujiaokaCartzillaHtml,
  parseDujiaokaHyperHtml,
  parseZblogXcCardHtml,
  parseXiaoheiwanHtml,
  parseDgtSellHtml,
  parseRisemingHtml,
  parseYaoyaoHtml,
  parseRegexPricesHtml,
  isAiRelevantListing,
} from '../src/collectors/cardShopCollector.mjs'
import { parseXApiTweets } from '../src/collectors/xFeedCollector.mjs'
import { collect66codeRelay, parseNewApiPricingPayload } from '../src/collectors/relayApiCollector.mjs'
import { calculateMonthlyComparison } from '../src/calculator.mjs'
import { renderNavigationAppHtml, renderPriceRadarHtml } from '../src/htmlTemplate.mjs'
import { cleanAndClassifyOffer, canonicalizeModelMeta, computeMerchantStability, computeOfferRisk } from '../src/cleanerAndRisk.mjs'
import { openRadarDb, recordProbeLog, getMerchant7dStats, createSubmission, listSubmissions, reviewSubmission } from '../src/db.mjs'
import { buildConsumerSotaBundle, formatHumanBill } from '../src/sotaAggregator.mjs'
import { createRadarServer } from '../src/server.mjs'

test('telegramCollector extracts CNY, USD, and li prices from public t.me/s HTML', () => {
  const sampleHtml = `
    <div class="tgme_widget_message_wrap">
      <div class="tgme_widget_message_text">ChatGPT Plus 独享代充 ¥155/月，30天质保，支持支付宝</div>
      <a href="https://t.me/demo/101"><time datetime="2026-12-04T01:00:00+00:00"></time></a>
    </div>
    <div class="tgme_widget_message_wrap">
      <div class="tgme_widget_message_text">gpt-image 轻享生图 5厘一张，USDT 充值可用</div>
      <a href="https://t.me/demo/102"><time datetime="2026-12-04T02:00:00+00:00"></time></a>
    </div>
  `
  const offers = parseTelegramPublicHtml(sampleHtml, { username: 'demo', label: 'TG Demo' }, 7.25)
  assert.equal(offers.length, 2)
  assert.equal(offers[0].priceCny, 0.005)
  assert.equal(offers[1].product, 'ChatGPT Plus')
  assert.equal(offers[1].priceCny, 155)
  assert.equal(offers[1].form, '独享代充')
})

test('cardShopCollector filters non-AI noise and tutorials cleanly', () => {
  assert.equal(isAiRelevantListing('ChatGPT Plus 菲区正规代充'), true)
  assert.equal(isAiRelevantListing('Netflix 4K 独享月卡'), false)
  assert.equal(isAiRelevantListing('Claude Code 进阶教程·CLAUDE.md'), false)
  assert.equal(isAiRelevantListing('科研专线独享 · 美国固定IP'), false)
})

test('cardShopCollector JSON-LD engine parses ItemList & Service arrays', () => {
  const html = `
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"ItemList","itemListElement":[
        {"@type":"ListItem","position":1,"item":{"@type":"Product","name":"ChatGPT Plus 官方代充","url":"https://shop.test/p/1","description":"30天质保正规苹果代充","offers":{"@type":"Offer","price":"148","priceCurrency":"CNY","availability":"https://schema.org/InStock"}}},
        {"@type":"ListItem","position":2,"item":{"@type":"Service","name":"Claude Pro 成品号月卡","url":"https://shop.test/p/2","offers":{"@type":"Offer","price":"20","priceCurrency":"USD","availability":"https://schema.org/OutOfStock"}}}
      ]}
    </script>
  `
  const offers = parseSchemaJsonLd(html, { id: 'ld', name: 'LDShop', url: 'https://shop.test/' }, 7.25)
  assert.equal(offers.length, 2)
  assert.equal(offers[0].product, 'ChatGPT Plus')
  assert.equal(offers[0].priceCny, 148)
  assert.equal(offers[0].inStock, true)
  assert.equal(offers[0].riskLevel, 'low')
  assert.equal(offers[1].product, 'Claude Pro')
  assert.equal(offers[1].priceCny, 145)
  assert.equal(offers[1].inStock, false)
})

test('cardShopCollector Dujiaoka engines (cardbody / cartzilla / hyper) extract price, stock & buy links', () => {
  const cbHtml = `
    <div class="card-body">
      <h6 class="card-title">Codex接码一次（美国实体卡）</h6>
      <p class="card-text">仅支持兑换一次</p>
      <div><small>¥</small>59</div>
      <h6><small>库存：现货充足</small></h6>
      <a href="https://tuzi.test/buy/320">下单</a>
    </div>
  `
  const cb = parseDujiaokaCardBodyHtml(cbHtml, { id: 'cb', name: 'CBShop', url: 'https://tuzi.test/' })
  assert.equal(cb.length, 1)
  assert.equal(cb[0].category, 'codex')
  assert.equal(cb[0].priceCny, 59)
  assert.equal(cb[0].inStock, true)

  const czHtml = `
    <div class="product-card">
      <a href="https://s.test/buy/32"><span id="two-line-clamp">【租用】ChatGPT Plus 8人共享30天</span></a>
      <div class="h6 mb-1">￥24.90</div>
      <div>库存：136</div>
    </div>
  `
  const cz = parseDujiaokaCartzillaHtml(czHtml, { id: 'cz', name: 'CZShop', url: 'https://s.test/' })
  assert.equal(cz.length, 1)
  assert.equal(cz[0].form, '合租拼车')
  assert.equal(cz[0].stockCount, 136)
  assert.equal(cz[0].priceCny, 24.9)

  const hyHtml = `
    <a href="https://h.test/buy/8" class="home-card">
      <p class="name">ChatGPT Plus 合租月卡</p>
      <div class="price">¥<b>65.00</b></div>
    </a>
  `
  const hy = parseDujiaokaHyperHtml(hyHtml, { id: 'hy', name: 'HYShop', url: 'https://h.test/' })
  assert.equal(hy.length, 1)
  assert.equal(hy[0].priceCny, 65)
})

test('cardShopCollector specialized SSR engines (zblog-xccard / xiaoheiwan / dgtsell / riseming / yaoyao / html-pattern)', () => {
  const xc = parseZblogXcCardHtml(
    `<li class="uiui-card"><a class="uiui-card__link" href="https://a.test/48.html"><h3 class="uiui-card__title">质保30天 个人GPT Plus正规代充</h3><p class="uiui-card__sub">正规苹果订阅</p><span class="uiui-price"><small>¥</small>169.00</span><span class="uiui-stock">有货</span></a></li>`,
    { id: 'xc', name: 'XCShop', url: 'https://a.test/' }
  )
  assert.equal(xc.length, 1)
  assert.equal(xc[0].priceCny, 169)

  const xhw = parseXiaoheiwanHtml(
    `<a href="/product/gpt-plus" aria-label="【菲区】ChatGPT Plus 一个月会员自助充值激活码，¥158，查看详情"></a>`,
    { id: 'xhw', name: 'XHW', url: 'https://xhw.test/' }
  )
  assert.equal(xhw.length, 1)
  assert.equal(xhw[0].region, '菲区')
  assert.equal(xhw[0].form, '卡密CDK')
  assert.equal(xhw[0].priceCny, 158)

  const dgt = parseDgtSellHtml(
    `<a href="/products/gpt-pro5x"><h3 title="GPT PRO5X｜ChatGPT Pro 100（5倍额度）"><span>GPT PRO5X</span></h3><span class="price-text text-neutral-950"><span>¥</span><span>889</span></span></a>`,
    { id: 'dgt', name: 'DGT', url: 'https://dgt.test/products' }
  )
  assert.equal(dgt.length, 1)
  assert.equal(dgt[0].product, 'ChatGPT Pro 5x ($100)')
  assert.equal(dgt[0].priceCny, 889)

  const rm = parseRisemingHtml(
    `<a href="https://rm.test/1"><span class="sku-tag">库存100+</span><div class="sku-title">ChatGPT Plus 菲区官方直充</div><div class="sku-desc">质保30天</div><div class="sku-price"><span class="yen">¥</span><span class="num">127.32</span></div></a>`,
    { id: 'rm', name: 'RM', url: 'https://rm.test/' }
  )
  assert.equal(rm.length, 1)
  assert.equal(rm[0].priceCny, 127.32)

  const yy = parseYaoyaoHtml(
    `<div class="h2-card-tt"><div class="h2-card-br">Claude</div><h3><a href="https://kw.yy.test/item/1">Claude Pro / Max · 1 个月</a></h3><span class="h2-pr-m">¥159</span>库存 充足</div>`,
    { id: 'yy', name: 'YY', url: 'https://yy.test/' }
  )
  assert.equal(yy.length, 1)
  assert.equal(yy[0].product, 'Claude Pro')
  assert.equal(yy[0].priceCny, 159)

  const re = parseRegexPricesHtml(
    `<p>ChatGPT Plus 官方代充仅需 ¥179/月，ChatGPT Pro 200 仅需 ¥1569/月</p>`,
    {
      id: 're',
      name: 'REShop',
      url: 'https://re.test/',
      patterns: [{ title: 'ChatGPT Plus 代充', regex: 'ChatGPT\\s*Plus[^¥]{0,30}¥(\\d+)' }],
    }
  )
  assert.equal(re.length, 1)
  assert.equal(re[0].priceCny, 179)
})

test('cardShopCollector parses configurable public JSON product feeds', () => {
  const payload = {
    data: [
      { name: 'ChatGPT Plus 合租拼车 30天质保', price: 42, stock: 18, buy_url: 'https://shop.test/1' },
      { name: 'Cursor Pro 日抛试用号', price: 22, stock: 0, buy_url: 'https://shop.test/2' },
    ],
  }
  const offers = parseCardShopJsonFeed(payload, {
    id: 'shop-a',
    name: 'TestCardShop',
    fieldMap: { listPath: 'data', title: 'name', priceCny: 'price', stock: 'stock', url: 'buy_url' },
  })
  assert.equal(offers.length, 2)
  assert.equal(offers[0].form, '合租拼车')
  assert.equal(offers[0].inStock, true)
  assert.equal(offers[1].form, '日抛体验')
  assert.equal(offers[1].inStock, false)
  assert.equal(offers[1].riskLevel, 'high')
})

test('xFeedCollector parses tweet deals into CNY offers', () => {
  const tweets = [
    { id: '12345', text: 'Claude Pro annual deal $18 via partner code', created_at: '2026-12-04T00:00:00Z' },
  ]
  const offers = parseXApiTweets(tweets, { name: 'X Radar' }, 7.25)
  assert.equal(offers.length, 1)
  assert.equal(offers[0].priceCny, 130.5)
  assert.equal(offers[0].sourceType, 'x')
})

test('relayApiCollector parses both 66code and standard New-API relays accurately', async () => {
  const mockFetch = async (url) => {
    if (url.includes('pricing')) {
      return new Response(
        JSON.stringify({
          data: {
            models: [
              { model: 'claude-sonnet-5-5', billing_mode: 'token', input_price: 1.0, output_price: 5.0, official_currency: 'USD' },
              { model: 'gpt-image-2.6-flare-ent', billing_mode: 'image', per_request_price: 0.2 },
              { model: 'gpt-image-2.6-lite', billing_mode: 'image', per_request_price: 0.005 },
            ],
          },
        }),
        { status: 200 }
      )
    }
    return new Response(
      JSON.stringify({
        data: {
          items: [
            { primary_model: 'claude-sonnet-5-5', covered_models: ['claude-sonnet-5-5'], availability_7d: 100 },
            {
              primary_model: 'gpt-image-2.6-lite',
              covered_models: 'gpt-image-2-lite gpt-image-2.5-lite,gpt-image-2.6-lite gpt-image-2.6-flare-ent',
              availability_7d: 99.4,
            },
          ],
        },
      }),
      { status: 200 }
    )
  }

  const out = await collect66codeRelay(
    {
      id: '66code',
      name: '66code',
      pricingUrl: 'https://api.66code.cc/api/v1/pricing/models',
      healthUrl: 'https://api.66code.cc/api/v1/model-plaza/channel-status',
      paymentMethods: ['支付宝', 'USDT'],
      extraFixedOffers: [],
    },
    mockFetch
  )
  assert.equal(out.models.length, 3)
  assert.equal(out.models[0].availability7d, 100)
  assert.equal(out.models[1].availability7d, 99.4)
  assert.equal(out.models[2].availability7d, 99.4)

  const newApiOut = parseNewApiPricingPayload(
    {
      group_ratio: { default: 1 },
      data: [
        { model_name: 'claude-opus-4-6', quota_type: 0, model_ratio: 2.5, completion_ratio: 5, enable_groups: ['default'] },
        { model_name: 'gpt-image-2', quota_type: 1, model_price: 0.05, enable_groups: ['default'] },
      ],
    },
    { data: { price: 0.8 } },
    { id: 'xty', name: 'XTY', homepage: 'https://xty.test', paymentMethods: ['支付宝'] },
    7.25
  )
  assert.equal(newApiOut.models.length, 2)
  assert.equal(newApiOut.models[0].inputCnyPer1M, 4) // 2.5 * 2 * 0.8 = 4
  assert.equal(newApiOut.models[0].outputCnyPer1M, 20)
  assert.equal(newApiOut.models[1].category, 'image')
  assert.equal(newApiOut.models[1].perRequestCny, 0.04) // 0.05 * 0.8 = 0.04
})

test('objective calculator and HTML renderer work end-to-end', () => {
  const heavyCoding = calculateMonthlyComparison({
    inputTokensM: 120,
    outputTokensM: 30,
    images1k: 0,
    modelTier: 'claude-sonnet',
  })
  assert.equal(heavyCoding.recommendation.id, 'official-sub')

  const batchImages = calculateMonthlyComparison({
    inputTokensM: 2,
    outputTokensM: 0.5,
    images1k: 2000,
    modelTier: 'deepseek',
  })
  assert.equal(batchImages.recommendation.id, 'relay-lite')
  assert.ok(batchImages.recommendation.monthlyCny < 12)

  const html = renderPriceRadarHtml({
    lastSyncedAt: '2026-12-06T07:00:00Z',
    usdToCny: 7.25,
    summary: { liveCardShopCount: 14, totalCardShopCount: 14, cleanOffersCount: 78, filteredNoiseCount: 145, liveRelayCount: 8, totalRelayCount: 8, relayModelsCount: 363 },
    sotaMatrix: [],
    scenarioGuides: [],
    officialQuickLinks: [],
    spotlights: [],
    officialRegionComparison: [],
    changelog: [],
    welfareSites: [],
  })
  assert.ok(html.includes('选对最好用的 AI，挑到最稳最省的渠道'))
  assert.ok(html.includes('id="hero-canvas"'))
  assert.ok(html.includes('official-strip'))
  assert.ok(html.includes('vendor-tabs'))
  assert.ok(html.includes('risk-filter'))
  assert.ok(html.includes('budget-filter'))
  assert.ok(html.includes('bill-mode-switch'))
  assert.ok(!html.includes('v3 · SQLite'), 'Consumer hero must not display backend SQLite jargon')
})

test('consumer SOTA bundle includes Claude Fable 5.2 & Gemini 4 and translates token prices into plain-Chinese bills', () => {
  const db = openRadarDb(':memory:')
  const bundle = buildConsumerSotaBundle(db, '')
  const names = bundle.sotaMatrix.map((x) => x.modelName).join(' | ')
  assert.ok(names.includes('Claude Fable 5.2'), 'SOTA board must include Claude Fable 5.2')
  assert.ok(names.includes('Gemini 4'), 'SOTA board must include Gemini 4')
  assert.equal(bundle.scenarioGuides.length, 6)
  assert.equal(bundle.officialQuickLinks.length, 6)

  const chatBill = formatHumanBill({ inputCny1M: 1, outputCny1M: 5, category: 'token' })
  assert.ok(chatBill.short.includes('聊 100 轮'))
  const imgBill = formatHumanBill({ perRequestCny: 0.005, category: 'image' })
  assert.equal(imgBill.img100Cny, 0.5)
  db.close()
})

test('dirty-data SKU cleaner isolates SMS codes, impossible low prices & separates dedicated vs shared tiers', () => {
  const smsNoise = cleanAndClassifyOffer({ title: 'Codex 辅助接码一次（实体卡）', priceCny: 2.28, category: 'codex' })
  assert.equal(smsNoise.deliveryTier, 'aux_tool')
  assert.equal(smsNoise.isCleanComparable, false)

  const fakeUltra = cleanAndClassifyOffer({ title: 'Gemini Ultra 激活卡密 CDK', priceCny: 14, category: 'gemini' })
  assert.equal(fakeUltra.tierKey, 'gemini-ultra')
  assert.equal(fakeUltra.isCleanComparable, false)
  assert.ok(fakeUltra.anomalyNote.includes('显著低于'))

  const sharedPlus = cleanAndClassifyOffer({ title: 'ChatGPT Plus 8人合租拼车 30天', priceCny: 32, category: 'chatgpt' })
  assert.equal(sharedPlus.tierKey, 'chatgpt-plus')
  assert.equal(sharedPlus.deliveryTier, 'shared_pool')
  assert.equal(sharedPlus.isCleanComparable, true)

  const dedPlus = cleanAndClassifyOffer({ title: 'ChatGPT Plus 菲区官方独享代充', priceCny: 148, category: 'chatgpt' })
  assert.equal(dedPlus.tierKey, 'chatgpt-plus')
  assert.equal(dedPlus.deliveryTier, 'dedicated_topup')
  assert.equal(dedPlus.isCleanComparable, true)

  const max5 = cleanAndClassifyOffer({ title: 'Claude Max 5x ($100) 独享代充', priceCny: 720, category: 'claude' })
  const max20 = cleanAndClassifyOffer({ title: 'Claude Max 20x ($200) 独享代充', priceCny: 1420, category: 'claude' })
  assert.equal(max5.tierKey, 'claude-max-5x')
  assert.equal(max20.tierKey, 'claude-max-20x')

  assert.equal(canonicalizeModelMeta('anthropic/claude-sonnet-5-5-ent').modelFamily, 'coding_agent')
  assert.equal(canonicalizeModelMeta('gpt-image-2.6-lite').modelFamily, 'image_gen')
})

test('objective stability & risk scoring differentiates healthy transparent merchants from offline/risky ones', () => {
  const healthy = computeMerchantStability({
    kind: 'relay',
    uptime7d: 99.5,
    avgLatencyMs: 620,
    lastStatus: 'ok',
    pricingTransparent: true,
    activeItemCount: 38,
    paymentMethods: ['支付宝', '微信'],
    warrantyPolicy: '公开状态页按量计费',
  })
  const offline = computeMerchantStability({
    kind: 'cardshop',
    uptime7d: 40,
    lastStatus: 'error',
    pricingTransparent: false,
    activeItemCount: 2,
    paymentMethods: [],
    warrantyPolicy: '仅首登无售后',
    anomalyRatio: 0.5,
  })
  assert.ok(healthy.score >= 85 && healthy.tier === 'stable')
  assert.ok(offline.score < 55 && offline.tier === 'elevated')

  const riskDed = computeOfferRisk(
    cleanAndClassifyOffer({ title: 'ChatGPT Plus 官方代充', priceCny: 145, warranty: '30天质保可开票', sourceType: 'cardshop' }),
    healthy.score
  )
  const riskTrial = computeOfferRisk(
    cleanAndClassifyOffer({ title: 'ChatGPT Plus 日抛1天体验号', priceCny: 5, warranty: '仅首登不退', sourceType: 'cardshop' }),
    offline.score
  )
  assert.ok(riskDed.score > riskTrial.score + 25)
})

test('SQLite DB & full REST backend persist probe logs, merchant submissions & admin review', async () => {
  const db = openRadarDb(':memory:')
  recordProbeLog(db, { merchantId: 'apiyi', status: 'ok', httpStatus: 200, latencyMs: 500, itemCount: 40 })
  recordProbeLog(db, { merchantId: 'apiyi', status: 'ok', httpStatus: 200, latencyMs: 700, itemCount: 40 })
  recordProbeLog(db, { merchantId: 'apiyi', status: 'error', httpStatus: 503, latencyMs: 5000, itemCount: 0 })
  const st = getMerchant7dStats(db, 'apiyi')
  assert.equal(st.totalProbes, 3)
  assert.equal(st.okProbes, 2)
  assert.equal(st.avgLatencyMs, 600)

  const { server, stopScheduler } = createRadarServer({
    db,
    config: { usdToCny: 7.25, relayApis: [], cardShopSources: [], officialSubscriptions: [] },
    benchWebDir: '.',
    benchJsonPath: '',
    syncIntervalMinutes: 0,
    adminToken: 'secret-test-token',
    fetchImpl: async () => new Response('{"data":[]}', { status: 200, headers: { 'content-type': 'application/json' } }),
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const base = `http://127.0.0.1:${port}`

  try {
    const homeRes = await fetch(`${base}/`)
    assert.equal(homeRes.status, 200)
    const homeHtml = await homeRes.text()
    assert.ok(homeHtml.includes('选对最好用的 AI，挑到最稳最省的渠道'))

    const wRes = await fetch(`${base}/api/welfare`)
    assert.equal(wRes.status, 200)

    for (const v of ['openai', 'anthropic', 'google', 'deepseek', 'xai', 'cn']) {
      const vr = await fetch(`${base}/api/relays/models?vendor=${v}`)
      assert.equal(vr.status, 200, `vendor=${v} failed with HTTP ${vr.status}`)
    }

    const badSub = await fetch(`${base}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'relay', name: 'Bad', homepage: 'http://127.0.0.1:8080' }),
    })
    assert.equal(badSub.status, 400)

    const okSub = await fetch(`${base}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'relay',
        name: 'Demo Relay',
        homepage: 'https://relay.example.com',
        pricingEndpoint: 'https://relay.example.com/api/pricing',
        paymentMethods: '支付宝 / USDT',
      }),
    })
    assert.equal(okSub.status, 201)
    const created = await okSub.json()
    assert.equal(created.ok, true)
    assert.equal(created.probePreview.ok, true)

    const listRes = await fetch(`${base}/api/submissions`).then((r) => r.json())
    assert.equal(listRes.count, 1)
    assert.equal(listRes.submissions[0].name, 'Demo Relay')

    const unauthRev = await fetch(`${base}/api/admin/submissions/${created.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' }),
    })
    assert.equal(unauthRev.status, 401)

    const authRev = await fetch(`${base}/api/admin/submissions/${created.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': 'secret-test-token' },
      body: JSON.stringify({ status: 'approved', reviewNote: '验证通过' }),
    })
    assert.equal(authRev.status, 200)
    assert.equal(listSubmissions(db)[0].status, 'approved')
  } finally {
    stopScheduler()
    server.close()
    db.close()
  }
})
