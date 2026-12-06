function safeJsonEmbed(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}

export function renderNavigationAppHtml({ overview, scheduler = {} }) {
  const initialState = safeJsonEmbed({ overview, scheduler })

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AI 选型与比价导航 · 2026 SOTA 模型 / 正版订阅 / 靠谱卡网与中转站</title>
<meta name="description" content="面向普通 AI 用户的模型选型与全网比价导航：2026 最新 SOTA 榜（Claude Fable 5.2 / Gemini 4 / GPT-6.2）、正版官方订阅直达、清洗后卡网避坑比价、AI 中转站导航与人话账单换算。" />
<style>
  :root {
    --ink: #0B1220;
    --ink-soft: #334155;
    --muted: #64748B;
    --muted-light: #94A3B8;
    --bg: #F8F9FB;
    --surface: #FFFFFF;
    --surface-subtle: #F1F5F9;
    --line: rgba(15, 23, 42, 0.08);
    --line-strong: rgba(15, 23, 42, 0.14);
    --accent: #1D4ED8;
    --accent-soft: rgba(29, 78, 216, 0.08);
    --teal: #0F766E;
    --teal-soft: rgba(15, 118, 110, 0.09);
    --amber: #B45309;
    --amber-soft: rgba(180, 83, 9, 0.10);
    --rose: #BE123C;
    --rose-soft: rgba(190, 18, 60, 0.09);
    --radius-lg: 20px;
    --radius-md: 14px;
    --radius-sm: 10px;
    --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.03);
    --shadow-md: 0 10px 28px rgba(15, 23, 42, 0.07);
    --font-sans: "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif;
    --font-mono: "JetBrains Mono", "SFMono-Regular", Consolas, monospace;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }

  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    line-height: 1.62;
    -webkit-font-smoothing: antialiased;
  }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }

  /* Sticky Clean Topbar */
  .site-nav {
    position: fixed;
    top: 0; left: 0; right: 0;
    z-index: 60;
    height: 64px;
    display: flex;
    align-items: center;
    background: rgba(7, 11, 20, 0.92);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    transition: background 0.3s var(--ease), border-color 0.3s var(--ease), box-shadow 0.3s var(--ease);
  }
  .site-nav.scrolled {
    background: rgba(255, 255, 255, 0.96);
    border-bottom-color: var(--line);
    box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
  }
  .nav-inner {
    width: 100%;
    max-width: 1180px;
    margin: 0 auto;
    padding: 0 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }
  .brand-mark {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: #FFFFFF;
    font-weight: 650;
    font-size: 15px;
    letter-spacing: -0.015em;
    white-space: nowrap;
  }
  .brand-mark:hover { text-decoration: none; }
  .site-nav.scrolled .brand-mark { color: var(--ink); }
  .brand-dot {
    width: 8px; height: 8px; border-radius: 50%;
    background: #38BDF8;
    box-shadow: 0 0 10px rgba(56, 189, 248, 0.85);
  }
  .nav-links {
    display: flex;
    align-items: center;
    gap: 24px;
    flex-wrap: wrap;
  }
  .nav-links a {
    font-size: 13.5px;
    font-weight: 500;
    color: rgba(241, 245, 249, 0.9);
    transition: color 0.2s;
  }
  .nav-links a:hover { color: #FFFFFF; text-decoration: none; }
  .site-nav.scrolled .nav-links a { color: var(--ink-soft); }
  .site-nav.scrolled .nav-links a:hover { color: var(--ink); }
  .nav-pill-cta {
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(59, 130, 246, 0.2);
    border: 1px solid rgba(147, 197, 253, 0.34);
    color: #EFF6FF !important;
    font-size: 12.5px !important;
    font-weight: 600 !important;
  }
  .site-nav.scrolled .nav-pill-cta {
    background: var(--accent-soft);
    border-color: rgba(29, 78, 216, 0.2);
    color: var(--accent) !important;
  }

  /* Hero: Interactive Consumer Scenario Selector */
  .hero-banner {
    position: relative;
    min-height: 540px;
    display: flex;
    align-items: center;
    overflow: hidden;
    background: radial-gradient(1200px 600px at 80% 10%, #15284A 0%, #0A1120 55%, #060911 100%);
    color: #F8FAFC;
    padding: 108px 0 72px;
  }
  #hero-canvas {
    position: absolute;
    inset: 0;
    width: 100%; height: 100%;
    pointer-events: none;
  }
  .hero-content {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 1180px;
    margin: 0 auto;
    padding: 0 28px;
  }
  .hero-kicker {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 500;
    color: #BAE6FD;
    padding: 5px 13px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(125, 211, 252, 0.24);
    margin-bottom: 18px;
  }
  .hero-title {
    margin: 0 0 14px;
    font-size: clamp(30px, 4.4vw, 48px);
    font-weight: 700;
    line-height: 1.16;
    letter-spacing: -0.03em;
    max-width: 820px;
    background: linear-gradient(180deg, #FFFFFF 35%, #CBD5E1 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .hero-sub {
    margin: 0 0 28px;
    max-width: 660px;
    font-size: 15.5px;
    line-height: 1.72;
    color: #94A3B8;
  }

  /* Interactive 6-Scenario Picker in Hero */
  .scenario-prompt {
    font-size: 13px;
    font-weight: 600;
    color: #CBD5E1;
    margin-bottom: 12px;
  }
  .scenario-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 20px;
  }
  .sc-pill {
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.06);
    color: #E2E8F0;
    font-family: var(--font-sans);
    font-size: 13.5px;
    font-weight: 500;
    padding: 10px 16px;
    border-radius: 999px;
    cursor: pointer;
    transition: all 0.22s var(--ease);
  }
  .sc-pill:hover {
    background: rgba(255, 255, 255, 0.13);
    border-color: rgba(255, 255, 255, 0.3);
    transform: translateY(-1px);
  }
  .sc-pill.active {
    background: #FFFFFF;
    color: #0B1220;
    border-color: #FFFFFF;
    font-weight: 650;
    box-shadow: 0 8px 24px rgba(255, 255, 255, 0.16);
  }

  .scenario-card {
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: var(--radius-lg);
    padding: 22px 26px;
    display: grid;
    grid-template-columns: 1.3fr 1fr auto;
    gap: 24px;
    align-items: center;
    backdrop-filter: blur(10px);
  }
  .sc-kicker {
    font-size: 11.5px;
    color: #93C5FD;
    font-weight: 600;
    margin-bottom: 4px;
  }
  .sc-models {
    font-size: 18px;
    font-weight: 700;
    color: #FFFFFF;
    margin-bottom: 4px;
  }
  .sc-alt {
    font-size: 13px;
    color: #94A3B8;
  }
  .sc-advice {
    font-size: 13.5px;
    color: #E2E8F0;
    line-height: 1.6;
  }
  .sc-buyhint {
    font-size: 12px;
    color: #6EE7B7;
    margin-top: 6px;
  }
  .sc-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 148px;
  }
  .btn-white-sm {
    display: inline-flex; justify-content: center; align-items: center;
    padding: 9px 16px; border-radius: 10px;
    background: #FFFFFF; color: #0B1220;
    font-size: 13px; font-weight: 650; border: 0; cursor: pointer;
    font-family: var(--font-sans);
    transition: transform 0.2s;
  }
  .btn-white-sm:hover { transform: translateY(-1px); text-decoration: none; }
  .btn-outline-sm {
    display: inline-flex; justify-content: center; align-items: center;
    padding: 8px 16px; border-radius: 10px;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.18);
    color: #E2E8F0;
    font-size: 12.5px; font-weight: 500;
  }
  .btn-outline-sm:hover { background: rgba(255,255,255,0.12); text-decoration: none; }

  /* Layout Containers */
  .container {
    width: 100%;
    max-width: 1180px;
    margin: 0 auto;
    padding: 0 28px;
  }
  .section {
    padding: clamp(56px, 7vw, 84px) 0;
    scroll-margin-top: 72px;
  }
  .section + .section {
    border-top: 1px solid var(--line);
  }
  .sec-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 30px;
  }
  .sec-eyebrow {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 8px;
  }
  .sec-title {
    margin: 0 0 8px;
    font-size: clamp(22px, 2.8vw, 30px);
    font-weight: 700;
    letter-spacing: -0.025em;
    color: var(--ink);
  }
  .sec-desc {
    margin: 0;
    max-width: 680px;
    font-size: 14.5px;
    color: var(--muted);
  }

  /* Section 1: 8-Dimension SOTA Grid */
  .sota-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
  }
  .sota-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 20px;
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    transition: transform 0.25s var(--ease), box-shadow 0.25s var(--ease), border-color 0.25s;
  }
  .sota-card:hover {
    transform: translateY(-3px);
    box-shadow: var(--shadow-md);
    border-color: var(--line-strong);
  }
  .sota-top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }
  .sota-dim {
    font-size: 12px;
    font-weight: 650;
    color: var(--accent);
  }
  .sota-badge {
    font-size: 10.5px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--surface-subtle);
    color: var(--ink-soft);
    white-space: nowrap;
  }
  .sota-model {
    font-size: 16.5px;
    font-weight: 700;
    color: var(--ink);
    letter-spacing: -0.015em;
    margin-bottom: 4px;
  }
  .sota-metric {
    font-size: 12px;
    font-weight: 600;
    color: var(--teal);
    margin-bottom: 8px;
  }
  .sota-desc {
    margin: 0;
    font-size: 12.5px;
    color: var(--muted);
    line-height: 1.58;
  }
  .sota-bill-box {
    background: #F8FAFC;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 9px 11px;
    font-size: 12px;
  }
  .sota-bill-main {
    font-weight: 650;
    color: var(--ink);
  }
  .sota-bill-sub {
    font-size: 11.5px;
    color: var(--muted);
    margin-top: 2px;
  }
  .sota-links {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
    font-size: 12px;
  }
  .sota-jump {
    border: 0; background: transparent; padding: 0;
    font-family: var(--font-sans); font-size: 12px; font-weight: 650;
    color: var(--accent); cursor: pointer;
  }
  .sota-jump:hover { text-decoration: underline; }
  .sota-off-link {
    color: var(--muted);
    font-size: 11.5px;
  }
  .sota-off-link:hover { color: var(--ink); }

  /* Official Quick Bar */
  .official-strip {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 28px;
  }
  .off-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 14px 15px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    transition: border-color 0.2s, transform 0.2s var(--ease);
  }
  .off-card:hover { border-color: var(--accent); transform: translateY(-2px); text-decoration: none; }
  .off-vendor { font-size: 11px; font-weight: 600; color: var(--accent); }
  .off-name { font-size: 13.5px; font-weight: 700; color: var(--ink); }
  .off-price { font-family: var(--font-mono); font-size: 12px; font-weight: 600; color: var(--ink-soft); }
  .off-tip { font-size: 11.5px; color: var(--muted); line-height: 1.45; }
  .off-cta { font-size: 11.5px; font-weight: 650; color: var(--accent); }

  /* Clean 3-Tier Spotlights */
  .spotlight-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 24px;
  }
  .spot-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 15px 16px;
    cursor: pointer;
    transition: border-color 0.2s, transform 0.2s var(--ease);
  }
  .spot-card:hover { transform: translateY(-2px); border-color: var(--line-strong); }
  .spot-card.selected { border-color: var(--accent); background: #F5F8FF; }
  .spot-title { font-size: 13px; font-weight: 650; color: var(--ink); margin-bottom: 8px; }
  .spot-price-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
  .spot-price { font-family: var(--font-mono); font-size: 20px; font-weight: 700; color: var(--ink); }
  .spot-ref { font-size: 11px; color: var(--muted-light); }
  .spot-sub { font-size: 11.5px; color: var(--muted); margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .spot-shared { font-size: 11px; color: var(--amber); padding-top: 6px; border-top: 1px dashed var(--line); }

  /* Filter Bars & Controls */
  .filter-bar {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 14px 16px;
    margin-bottom: 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .pill-group {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px;
    border-radius: 999px;
    background: var(--surface-subtle);
    border: 1px solid var(--line);
  }
  .pill-btn {
    border: 0; background: transparent;
    color: var(--muted); font-family: var(--font-sans);
    font-size: 12.5px; font-weight: 500;
    padding: 6px 12px; border-radius: 999px;
    cursor: pointer; transition: all 0.2s;
  }
  .pill-btn:hover { color: var(--ink); }
  .pill-btn.active {
    background: var(--surface); color: var(--ink);
    font-weight: 650; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
  }
  .filter-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .input-box, .select-box {
    height: 36px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--line-strong);
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    font-size: 13px;
    outline: none;
  }
  .input-box { min-width: 210px; }
  .input-box:focus, .select-box:focus { border-color: var(--accent); background: var(--surface); }
  .check-label {
    display: inline-flex; align-items: center; gap: 6px;
    font-size: 12.5px; color: var(--muted); cursor: pointer;
  }

  /* Tables */
  .table-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    overflow-x: auto;
  }
  table.data-table {
    width: 100%;
    border-collapse: collapse;
    min-width: 860px;
    font-size: 13px;
  }
  .data-table th {
    text-align: left;
    padding: 13px 16px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--muted);
    background: #FAFBFC;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  .data-table td {
    padding: 14px 16px;
    border-bottom: 1px solid var(--line);
    vertical-align: middle;
  }
  .data-table tbody tr:hover { background: #F8FAFC; }
  .data-table tbody tr:last-child td { border-bottom: 0; }
  .mono { font-family: var(--font-mono); }

  .score-badge {
    display: inline-flex; align-items: center; gap: 5px;
    font-size: 11.5px; font-weight: 650;
    padding: 3px 9px; border-radius: 999px; white-space: nowrap;
  }
  .tier-stable { background: var(--teal-soft); color: var(--teal); }
  .tier-caution { background: var(--amber-soft); color: var(--amber); }
  .tier-elevated { background: var(--rose-soft); color: var(--rose); }

  .tag-pill {
    display: inline-block;
    font-size: 11px; font-weight: 600;
    padding: 3px 8px; border-radius: 6px;
    background: var(--surface-subtle); color: var(--ink-soft);
    white-space: nowrap;
  }
  .tag-official { background: var(--accent-soft); color: var(--accent); }
  .tag-topup { background: var(--teal-soft); color: var(--teal); }
  .tag-shared { background: var(--amber-soft); color: var(--amber); }
  .tag-noise { background: var(--rose-soft); color: var(--rose); }
  .price-strong { font-family: var(--font-mono); font-size: 15px; font-weight: 700; color: var(--ink); }
  .dev-note { font-size: 11.5px; color: var(--muted); }
  .dev-warn { color: var(--rose); font-weight: 600; }

  /* Relay Merchant Cards */
  .merchant-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 22px;
  }
  .merchant-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 15px 16px;
    box-shadow: var(--shadow-sm);
    cursor: pointer;
    transition: border-color 0.2s, transform 0.2s var(--ease);
  }
  .merchant-card:hover { transform: translateY(-2px); border-color: var(--line-strong); }
  .merchant-card.selected { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.14); }
  .mc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 8px; }
  .mc-name { font-size: 14px; font-weight: 650; color: var(--ink); }
  .mc-meta { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
  .mc-bottom { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 8px; font-size: 11.5px; color: var(--muted); }
  .probe-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }
  .probe-bar { width: 4px; border-radius: 2px; background: #10B981; }
  .probe-bar.err { background: #E11D48; }

  /* Bill Mode Toggle */
  .mode-switch {
    display: inline-flex;
    padding: 4px;
    border-radius: 999px;
    background: var(--surface);
    border: 1px solid var(--line-strong);
  }
  .mode-btn {
    border: 0; background: transparent;
    padding: 6px 14px; border-radius: 999px;
    font-family: var(--font-sans); font-size: 12.5px; font-weight: 600;
    color: var(--muted); cursor: pointer;
  }
  .mode-btn.active { background: var(--ink); color: #FFFFFF; }

  /* Drawers (Region / Cardshops / Welfare) */
  details.clean-drawer {
    margin-top: 18px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 15px 20px;
  }
  details.clean-drawer summary {
    cursor: pointer;
    font-size: 13.5px;
    font-weight: 650;
    color: var(--ink);
  }
  .welfare-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-top: 14px;
  }
  .welfare-card {
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 14px;
    background: var(--bg);
  }

  /* Changelog & Submission */
  .changelog-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .cl-item {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 15px 18px;
  }
  .cl-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px; }
  .cl-badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); }
  .cl-badge.drop { background: var(--teal-soft); color: var(--teal); }
  .cl-date { font-family: var(--font-mono); font-size: 11.5px; color: var(--muted-light); }
  .cl-model { font-size: 14px; font-weight: 650; color: var(--ink); margin-bottom: 4px; }
  .cl-sum { margin: 0; font-size: 12.5px; color: var(--muted); }

  .submit-layout { display: grid; grid-template-columns: 1fr 1.25fr; gap: 24px; align-items: start; }
  .submit-guide, .submit-form-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: 24px 26px;
    box-shadow: var(--shadow-sm);
  }
  .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .field { display: flex; flex-direction: column; gap: 5px; }
  .field.full { grid-column: 1 / -1; }
  .field label { font-size: 12px; font-weight: 600; color: var(--ink-soft); }
  .field input, .field select {
    padding: 9px 12px; border-radius: 10px;
    border: 1px solid var(--line-strong); background: var(--bg);
    font-family: var(--font-sans); font-size: 13px; color: var(--ink); outline: none;
  }
  .field input:focus, .field select:focus { border-color: var(--accent); background: var(--surface); }
  .btn-submit {
    margin-top: 14px; padding: 10px 20px; border-radius: 10px; border: 0;
    background: var(--accent); color: #FFFFFF; font-family: var(--font-sans);
    font-size: 13.5px; font-weight: 600; cursor: pointer;
  }
  .form-feedback { margin-top: 10px; font-size: 12.5px; padding: 9px 12px; border-radius: 10px; display: none; }
  .form-feedback.ok { display: block; background: var(--teal-soft); color: var(--teal); }
  .form-feedback.err { display: block; background: var(--rose-soft); color: var(--rose); }

  /* Footer */
  .site-footer {
    border-top: 1px solid var(--line);
    background: var(--surface);
    padding: 30px 0 38px;
  }
  .footer-inner {
    display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px;
    font-size: 12.5px; color: var(--muted);
  }

  @media (max-width: 1080px) {
    .sota-grid, .merchant-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .official-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .spotlight-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .scenario-card { grid-template-columns: 1fr; }
    .submit-layout, .changelog-list, .welfare-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 640px) {
    .sota-grid, .merchant-grid, .official-strip, .spotlight-grid, .form-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>

<header class="site-nav" id="site-nav">
  <div class="nav-inner">
    <a class="brand-mark" href="#top">
      <span class="brand-dot" aria-hidden="true"></span>
      <span>AI 选型与比价导航</span>
    </a>
    <nav class="nav-links" aria-label="主导航">
      <a href="#sota">2026 SOTA 榜</a>
      <a href="#subscriptions">买会员比价</a>
      <a href="#relays">中转站导航</a>
      <a href="#updates">模型动态</a>
      <a href="#submit">商家收录</a>
      <a class="nav-pill-cta" href="/bench/">活人感实测榜 →</a>
    </nav>
  </div>
</header>

<section class="hero-banner" id="top">
  <canvas id="hero-canvas" aria-hidden="true"></canvas>
  <div class="hero-content">
    <div class="hero-kicker">面向普通 AI 用户 · 先选对模型，再找最稳最省的渠道</div>
    <h1 class="hero-title">选对最好用的 AI，挑到最稳最省的渠道</h1>
    <p class="hero-sub">
      不用懂参数和 Token 黑话。一屏看懂 2026 最新最强模型（含 Claude Fable 5.2、Gemini 4、GPT-6.2），直接对比正版官方订阅、靠谱卡网与按量中转站，并换算成你每天真实要花多少钱。
    </p>

    <div class="scenario-prompt">先选一下：你今天最想用 AI 干什么？</div>
    <div class="scenario-pills" id="scenario-pills"></div>
    <div class="scenario-card" id="scenario-card"></div>
  </div>
</section>

<main>
  <!-- SECTION 1: 2026 8-Dimension SOTA Board -->
  <section class="section" id="sota">
    <div class="container">
      <div class="sec-head">
        <div>
          <div class="sec-eyebrow">01 / 2026 SOTA Models</div>
          <h2 class="sec-title">当前各领域最好用的 SOTA 模型</h2>
          <p class="sec-desc">综合国际权威榜单（Artificial Analysis、LMArena）与自研中文日常体感/防闯祸实测，每个领域直接给出日常真实花费参考。</p>
        </div>
        <a href="/bench/" style="font-size:13.5px;font-weight:650">查看中文活人感与防闯祸实测原答卷 →</a>
      </div>
      <div class="sota-grid" id="sota-grid"></div>
    </div>
  </section>

  <!-- SECTION 2: Official Subscriptions + Cleaned Card-Shop Comparison -->
  <section class="section" id="subscriptions">
    <div class="container">
      <div class="sec-head">
        <div>
          <div class="sec-eyebrow">02 / Subscriptions & Accounts</div>
          <h2 class="sec-title">正版官方订阅 & 靠谱卡网比价</h2>
          <p class="sec-desc">先给各家正版官网直达入口，再列出全网实抓并严格清洗后的卡网报价。自动过滤接码、日抛体验卡与异常低价，按厂牌、买法、预算和稳健度一键筛选。</p>
        </div>
      </div>

      <div style="font-size:13px;font-weight:650;color:var(--ink-soft);margin-bottom:10px">正版官方订阅直达（最稳基线）</div>
      <div class="official-strip" id="official-strip"></div>

      <div style="font-size:13px;font-weight:650;color:var(--ink-soft);margin-bottom:10px">全网热门会员底价速览（独享与拼车严格分开，点击卡片快速筛选）</div>
      <div class="spotlight-grid" id="spotlight-grid"></div>

      <div class="filter-bar">
        <div class="filter-row">
          <div class="pill-group" id="vendor-tabs">
            <button class="pill-btn active" data-vendor="all" type="button">全部厂牌</button>
            <button class="pill-btn" data-vendor="OpenAI" type="button">OpenAI</button>
            <button class="pill-btn" data-vendor="Anthropic" type="button">Anthropic</button>
            <button class="pill-btn" data-vendor="Google" type="button">Google</button>
            <button class="pill-btn" data-vendor="Cursor" type="button">Cursor</button>
            <button class="pill-btn" data-vendor="xAI" type="button">xAI</button>
            <button class="pill-btn" data-vendor="Midjourney" type="button">Midjourney</button>
          </div>
          <input class="input-box" id="offer-search" type="search" placeholder="搜索会员档位、地区或卡网名称" />
        </div>
        <div class="filter-row">
          <div class="filter-controls">
            <select class="select-box" id="delivery-filter" aria-label="按买法筛选">
              <option value="all">全部买法（正版/独享/拼车）</option>
              <option value="official_direct">正版官方直购</option>
              <option value="dedicated_topup">个人原号独享代充（最稳）</option>
              <option value="dedicated_account">独享成品号</option>
              <option value="cdk_code">自助激活卡密 CDK</option>
              <option value="shared_pool">多人合租拼车（尝鲜低价）</option>
            </select>
            <select class="select-box" id="risk-filter" aria-label="按稳定性筛选">
              <option value="">全部稳定性</option>
              <option value="stable">仅看稳健渠道（≥78分）</option>
              <option value="safe_or_caution">过滤高波动风险项</option>
            </select>
            <select class="select-box" id="budget-filter" aria-label="按价格预算筛选">
              <option value="">不限价格</option>
              <option value="100">¥100 以内</option>
              <option value="200">¥200 以内</option>
              <option value="800">¥800 以内</option>
            </select>
            <select class="select-box" id="offer-sort" aria-label="排序方式">
              <option value="price">价格从低到高</option>
              <option value="risk">稳健分从高到低</option>
              <option value="price_desc">价格从高到低</option>
            </select>
          </div>
          <label class="check-label">
            <input type="checkbox" id="show-noise" />
            <span>包含辅助接码与非月付包</span>
          </label>
        </div>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>会员档位与商品说明</th>
              <th>买法与周期</th>
              <th>实时价格（对比官价）</th>
              <th>稳健度与避坑提醒</th>
              <th>渠道与支付方式</th>
              <th>库存与直达</th>
            </tr>
          </thead>
          <tbody id="offers-tbody"></tbody>
        </table>
      </div>

      <details class="clean-drawer">
        <summary>查看官方订阅跨区低价参考（菲区 / 土区 / 尼区 / 印区）与 14 家号商稳健度名录</summary>
        <div id="region-table-wrap" style="margin-top:14px"></div>
        <div class="merchant-grid" id="cardshop-merchant-grid" style="margin-top:16px;margin-bottom:0"></div>
      </details>
    </div>
  </section>

  <!-- SECTION 3: AI Relay Directory + Plain-Chinese Bill Comparison -->
  <section class="section" id="relays">
    <div class="container">
      <div class="sec-head">
        <div>
          <div class="sec-eyebrow">03 / AI API Relay Directory</div>
          <h2 class="sec-title">AI 中转站导航与按量省钱比价</h2>
          <p class="sec-desc">轻度使用没必要每月花 ¥145 买会员。选一家稳健的聚合中转站按量付费，用多少扣多少、同时切换 Claude / Gemini / GPT / DeepSeek。</p>
        </div>
        <div class="mode-switch" id="bill-mode-switch" role="group" aria-label="价格显示模式">
          <button class="mode-btn active" data-mode="human" type="button">普通人账单视图</button>
          <button class="mode-btn" data-mode="dev" type="button">开发者 Token 单价</button>
        </div>
      </div>

      <div class="merchant-grid" id="relay-merchant-grid"></div>

      <div class="filter-bar">
        <div class="filter-row">
          <div class="pill-group" id="relay-vendor-tabs">
            <button class="pill-btn active" data-rv="all" type="button">全部厂牌</button>
            <button class="pill-btn" data-rv="anthropic" type="button">Claude</button>
            <button class="pill-btn" data-rv="google" type="button">Gemini</button>
            <button class="pill-btn" data-rv="openai" type="button">GPT / OpenAI</button>
            <button class="pill-btn" data-rv="deepseek" type="button">DeepSeek</button>
            <button class="pill-btn" data-rv="xai" type="button">Grok</button>
            <button class="pill-btn" data-rv="cn" type="button">国产旗舰</button>
          </div>
          <input class="input-box" id="relay-search" type="search" placeholder="搜索模型（如 fable / neon / hydrogen / image）" />
        </div>
        <div class="filter-row">
          <div class="pill-group" id="family-tabs">
            <button class="pill-btn active" data-family="all" type="button">全部用途</button>
            <button class="pill-btn" data-family="chat_flagship" type="button">综合对话</button>
            <button class="pill-btn" data-family="coding_agent" type="button">写代码与 Agent</button>
            <button class="pill-btn" data-family="reasoning" type="button">深度推理</button>
            <button class="pill-btn" data-family="fast_budget" type="button">极速省钱</button>
            <button class="pill-btn" data-family="image_gen" type="button">AI 画图</button>
            <button class="pill-btn" data-family="video_gen" type="button">AI 视频</button>
          </div>
          <div class="filter-controls">
            <select class="select-box" id="relay-stab-filter" aria-label="中转站稳定性筛选">
              <option value="">全部稳定性</option>
              <option value="80">仅看稳健渠道（≥80分）</option>
            </select>
            <select class="select-box" id="relay-kind-filter" aria-label="渠道来源筛选">
              <option value="">中转站 + 官方直连</option>
              <option value="relay">仅看聚合中转站</option>
              <option value="official">仅看官方直连价</option>
            </select>
            <button class="pill-btn" id="relay-reset-btn" type="button" style="border:1px solid var(--line-strong);background:var(--bg)">重置筛选</button>
          </div>
        </div>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>模型与用途</th>
              <th>提供渠道与稳健度</th>
              <th id="th-bill-main">普通人日常花费参考</th>
              <th id="th-bill-sub">精读长文 / 单价备注</th>
              <th>支持文本长度</th>
              <th>直达官网</th>
            </tr>
          </thead>
          <tbody id="relay-tbody"></tbody>
        </table>
      </div>

      <details class="clean-drawer">
        <summary>零成本先体验：查看社区开源「注册送免费额度」体验站（MIT 开源同步 · 仅建议尝鲜）</summary>
        <p style="margin:10px 0 0;font-size:12.5px;color:var(--muted)">
          数据同步自 MIT 开源项目 <code>ai-coding-welfare</code>，适合刚入门的新手零成本试手；免费/公益站点稳定性远不如正规付费渠道，请勿用于重要工作或存放隐私内容。
        </p>
        <div class="welfare-grid" id="welfare-grid"></div>
      </details>
    </div>
  </section>

  <!-- SECTION 4: Model Updates & Merchant Submission -->
  <section class="section" id="updates">
    <div class="container">
      <div class="sec-head">
        <div>
          <div class="sec-eyebrow">04 / Latest Releases & Price Alerts</div>
          <h2 class="sec-title">近期模型上新与降价动态</h2>
          <p class="sec-desc">只留真正影响你选型和钱包的模型发布与价格变动，不搬运标题党水文。</p>
        </div>
        <button class="pill-btn" id="btn-sync-now" type="button" style="border:1px solid var(--line-strong);background:var(--surface);padding:8px 14px">刷新全网最新报价</button>
      </div>
      <div class="changelog-list" id="changelog-list"></div>
    </div>
  </section>

  <section class="section" id="submit">
    <div class="container">
      <div class="sec-head">
        <div>
          <div class="sec-eyebrow">05 / Merchant Directory Submission</div>
          <h2 class="sec-title">号商与中转站免费申请收录</h2>
          <p class="sec-desc">透明公开、接受定时在线监测的 AI 中转站与订阅号商可免费提交收录，审核通过后与全网渠道同口径公开展示。</p>
        </div>
      </div>
      <div class="submit-layout">
        <div class="submit-guide">
          <h3 style="margin:0 0 8px;font-size:16px">公平中立的收录与评分原则</h3>
          <ul style="margin:10px 0 0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.78">
            <li><strong>不卖排名</strong>：全部按真实在线率、价目透明度、交付售后清晰度客观算分。</li>
            <li><strong>中转站</strong>：支持填写公开 <code>/api/pricing</code> 地址，系统定时换算真实人民币花费。</li>
            <li><strong>号商发卡</strong>：须明示独享/拼车形态与售后口径，无强制验证墙即可定时抓取。</li>
          </ul>
          <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line)">
            <div style="font-size:13px;font-weight:650;margin-bottom:8px">近期入驻申请进度</div>
            <div id="submissions-queue"></div>
          </div>
        </div>
        <form class="submit-form-card" id="submission-form">
          <h3 style="margin:0 0 16px;font-size:16px">填写渠道入驻信息</h3>
          <div class="form-grid">
            <div class="field">
              <label for="sub-kind">渠道类型 *</label>
              <select id="sub-kind" required>
                <option value="relay">AI API 中转站</option>
                <option value="cardshop">AI 订阅号商 / 发卡站</option>
              </select>
            </div>
            <div class="field">
              <label for="sub-name">商家 / 站点名称 *</label>
              <input id="sub-name" type="text" required placeholder="如：XX API 聚合站" />
            </div>
            <div class="field full">
              <label for="sub-homepage">官网主页地址 *</label>
              <input id="sub-homepage" type="url" required placeholder="https://example.com" />
            </div>
            <div class="field full">
              <label for="sub-endpoint">公开价目接口（中转站建议填写 /api/pricing）</label>
              <input id="sub-endpoint" type="url" placeholder="https://api.example.com/api/pricing" />
            </div>
            <div class="field">
              <label for="sub-payment">支持支付方式</label>
              <input id="sub-payment" type="text" placeholder="支付宝 / 微信 / 对公" />
            </div>
            <div class="field">
              <label for="sub-warranty">售后与质保说明</label>
              <input id="sub-warranty" type="text" placeholder="如：独享代充 30 天掉单包补" />
            </div>
            <div class="field">
              <label for="sub-contact">联系邮箱 / Telegram（仅审核用）</label>
              <input id="sub-contact" type="text" placeholder="ops@example.com" />
            </div>
            <div class="field">
              <label for="sub-notes">特色补充</label>
              <input id="sub-notes" type="text" placeholder="主打模型或地区说明" />
            </div>
          </div>
          <button class="btn-submit" id="btn-submit-form" type="submit">提交申请并自动核验网址连通性</button>
          <div class="form-feedback" id="form-feedback"></div>
        </form>
      </div>
    </div>
  </section>
</main>

<footer class="site-footer">
  <div class="container footer-inner">
    <div>AI 选型与比价导航 · 仅聚合公开可核验的模型数据、官网地址与第三方报价，不经手任何资金、不替商家背书担保，请下单前自行核实原站条款。</div>
    <div><a href="/bench/">Everyday Feel Index v4 中文日常体感实测榜</a></div>
  </div>
</footer>

<script>
const INITIAL = ${initialState};

const FAMILY_LABELS = {
  chat_flagship: '综合对话',
  coding_agent: '写代码与 Agent',
  reasoning: '深度推理',
  fast_budget: '极速省钱',
  image_gen: 'AI 画图',
  video_gen: 'AI 视频',
  other: '通用',
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tierBadgeClass(tier) {
  if (tier === 'stable') return 'tier-stable';
  if (tier === 'elevated') return 'tier-elevated';
  return 'tier-caution';
}

function tierBadgeText(tier) {
  if (tier === 'stable') return '较稳健';
  if (tier === 'elevated') return '注意风控';
  return '需核验';
}

/* 1. Animated Hero Canvas */
(function initCanvas() {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const nodes = Array.from({ length: 24 }, (_, i) => ({
    x: (i * 0.173 + 0.08) % 1,
    y: (i * 0.271 + 0.12) % 1,
    vx: (i % 2 === 0 ? 1 : -1) * (0.00014 + (i % 4) * 0.00003),
    vy: (i % 3 === 0 ? 1 : -1) * (0.00011 + (i % 3) * 0.00003),
    r: 1.2 + (i % 3) * 0.5,
  }));
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    w = r.width; h = r.height;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);
  function draw(now) {
    const t = now * 0.0005;
    ctx.clearRect(0, 0, w, h);
    for (let l = 0; l < 3; l++) {
      ctx.beginPath();
      const base = h * (0.38 + l * 0.18);
      for (let x = 0; x <= w; x += 18) {
        const y = base + Math.sin(x * (0.0026 + l * 0.0006) + t + l * 1.4) * (16 + l * 7);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = l === 0 ? 'rgba(56, 189, 248, 0.2)' : 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = l === 0 ? 1.3 : 1;
      ctx.stroke();
    }
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!reduced) { n.x = (n.x + n.vx + 1) % 1; n.y = (n.y + n.vy + 1) % 1; }
      const px = n.x * w, py = n.y * h;
      for (let j = i + 1; j < nodes.length; j++) {
        const m = nodes[j];
        const d = Math.hypot(px - m.x * w, py - m.y * h);
        if (d < 130) {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(m.x * w, m.y * h);
          ctx.strokeStyle = 'rgba(147,197,253,' + ((1 - d / 130) * 0.12).toFixed(3) + ')';
          ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
      ctx.beginPath(); ctx.arc(px, py, n.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(191, 219, 254, 0.42)'; ctx.fill();
    }
    if (!reduced) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();

/* Sticky Nav Transition */
const navEl = document.getElementById('site-nav');
function syncNav() {
  if (window.scrollY > 420) navEl.classList.add('scrolled');
  else navEl.classList.remove('scrolled');
}
window.addEventListener('scroll', syncNav, { passive: true });
syncNav();

/* Global App State */
const state = {
  overview: INITIAL.overview || {},
  activeScenarioId: (INITIAL.overview?.scenarioGuides || [])[0]?.id || 'chat-write',
  // Offers filters
  offerVendor: 'all',
  selectedTierKey: 'all',
  offerDelivery: 'all',
  offerRiskTier: '',
  offerMaxPrice: '',
  offerSort: 'price',
  offerQuery: '',
  includeNoise: false,
  // Relay filters
  billMode: 'human', // 'human' | 'dev'
  selectedRelayProvider: 'all',
  relayVendor: 'all',
  relayFamily: 'all',
  relayMinStab: '',
  relayKind: '',
  relayQuery: '',
};

/* Render Interactive Hero Scenario Picker */
function renderScenarios() {
  const guides = state.overview.scenarioGuides || [];
  if (!guides.length) return;
  const active = guides.find((g) => g.id === state.activeScenarioId) || guides[0];

  document.getElementById('scenario-pills').innerHTML = guides.map((g) => \`
    <button class="sc-pill \${g.id === active.id ? 'active' : ''}" type="button" data-sc="\${esc(g.id)}">\${esc(g.title)}</button>
  \`).join('');

  document.querySelectorAll('.sc-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeScenarioId = btn.getAttribute('data-sc');
      renderScenarios();
    });
  });

  document.getElementById('scenario-card').innerHTML = \`
    <div>
      <div class="sc-kicker">推荐主力模型</div>
      <div class="sc-models">\${esc(active.primaryModel)}</div>
      <div class="sc-alt">省钱平替：\${esc(active.budgetModel)}</div>
    </div>
    <div>
      <div class="sc-advice">\${esc(active.advice)}</div>
      <div class="sc-buyhint">\${esc(active.buyHint)}</div>
    </div>
    <div class="sc-actions">
      <button class="btn-white-sm" id="sc-go-compare" type="button">直接去比全网低价 →</button>
      <a class="btn-outline-sm" href="\${esc(active.officialUrl)}" target="_blank" rel="noopener noreferrer">前往正版官网</a>
    </div>
  \`;

  document.getElementById('sc-go-compare').addEventListener('click', () => {
    if (active.actionTab === 'offers') {
      state.selectedTierKey = 'all';
      state.offerVendor = active.actionCategory === 'claude' ? 'Anthropic' : 'all';
      document.querySelectorAll('#vendor-tabs .pill-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-vendor') === state.offerVendor));
      loadOffers();
      document.getElementById('subscriptions').scrollIntoView({ behavior: 'smooth' });
    } else {
      state.relayFamily = active.actionFamily || 'all';
      document.querySelectorAll('#family-tabs .pill-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-family') === state.relayFamily));
      loadRelayModels();
      document.getElementById('relays').scrollIntoView({ behavior: 'smooth' });
    }
  });
}

/* Render Static-Hydrated Overview Sections */
function renderOverview(ov) {
  state.overview = ov;
  renderScenarios();

  // 1. 8-Dim SOTA Board (includes Claude Fable 5.2 & Gemini 4 Carbon / Neon / Hydrogen)
  document.getElementById('sota-grid').innerHTML = (ov.sotaMatrix || []).map((c) => \`
    <article class="sota-card">
      <div>
        <div class="sota-top-row">
          <span class="sota-dim">\${esc(c.dimension)}</span>
          <span class="sota-badge">\${esc(c.badge || c.vendor)}</span>
        </div>
        <div class="sota-model">\${esc(c.modelName)}</div>
        <div class="sota-metric">\${esc(c.metric)}</div>
        <p class="sota-desc">\${esc(c.summary)}</p>
      </div>
      <div>
        <div class="sota-bill-box">
          <div class="sota-bill-main">花费体感：\${esc(c.humanBill)}</div>
          <div class="sota-bill-sub">\${esc(c.bestChannelText)}</div>
        </div>
        <div class="sota-links" style="margin-top:10px">
          <button class="sota-jump" type="button" data-tab="\${esc(c.targetTab)}" data-q="\${esc(c.filterQuery)}">对比全网渠道 →</button>
          <a class="sota-off-link" href="\${esc(c.officialUrl)}" target="_blank" rel="noopener noreferrer">正版官网</a>
        </div>
      </div>
    </article>
  \`).join('');

  document.querySelectorAll('.sota-jump').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      const q = btn.getAttribute('data-q') || '';
      if (tab === 'offers') {
        document.getElementById('offer-search').value = q;
        state.offerQuery = q;
        loadOffers();
        document.getElementById('subscriptions').scrollIntoView({ behavior: 'smooth' });
      } else {
        document.getElementById('relay-search').value = q;
        state.relayQuery = q;
        loadRelayModels();
        document.getElementById('relays').scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // 2. Official Subscriptions Quick Bar
  document.getElementById('official-strip').innerHTML = (ov.officialQuickLinks || []).map((o) => \`
    <a class="off-card" href="\${esc(o.url)}" target="_blank" rel="noopener noreferrer">
      <div>
        <div class="off-vendor">\${esc(o.vendor)} 官方正版</div>
        <div class="off-name">\${esc(o.name)}</div>
        <div class="off-price">\${esc(o.priceText)}</div>
      </div>
      <div class="off-tip">\${esc(o.tip)}</div>
      <div class="off-cta">直达官网订阅 →</div>
    </a>
  \`).join('');

  // 3. Clean 3-Tier Spotlights
  document.getElementById('spotlight-grid').innerHTML = (ov.spotlights || []).map((sp) => {
    const sel = state.selectedTierKey === sp.tierKey ? 'selected' : '';
    const dedPrice = sp.dedicatedLowestCny !== null ? \`¥\${sp.dedicatedLowestCny}\` : '暂无现货';
    const dedMeta = sp.dedicatedMerchant ? \`\${sp.dedicatedForm} · \${sp.dedicatedMerchant}\` : '暂无独享现货';
    const sharedLine = sp.sharedLowestCny !== null ? \`合租拼车参考：¥\${sp.sharedLowestCny} 起\` : '仅独享档位，无拼车混排';
    return \`
      <article class="spot-card \${sel}" data-tier="\${esc(sp.tierKey)}">
        <div class="spot-title">\${esc(sp.label)}</div>
        <div class="spot-price-row">
          <span class="spot-price">\${dedPrice}</span>
          <span class="spot-ref">官价约 ¥\${sp.officialRefCny}</span>
        </div>
        <div class="spot-sub" title="\${esc(dedMeta)}">\${esc(dedMeta)}</div>
        <div class="spot-shared">\${sharedLine}</div>
      </article>
    \`;
  }).join('');

  document.querySelectorAll('.spot-card').forEach((el) => {
    el.addEventListener('click', () => {
      const tk = el.getAttribute('data-tier');
      state.selectedTierKey = state.selectedTierKey === tk ? 'all' : tk;
      document.querySelectorAll('.spot-card').forEach((c) => c.classList.toggle('selected', c.getAttribute('data-tier') === state.selectedTierKey));
      loadOffers();
    });
  });

  // 4. Region comparison
  document.getElementById('region-table-wrap').innerHTML = (ov.officialRegionComparison || []).map((r) => \`
    <div style="padding:9px 0;border-bottom:1px solid var(--line);font-size:13px">
      <strong>\${esc(r.service)}</strong>（美区正价 \${esc(r.usOriginal)} ≈ ¥\${r.usCny}）：
      \${(r.lowRegions || []).map((lr) => \`<span class="tag-pill" style="margin:2px 4px">\${esc(lr.region)} 约 ¥\${lr.approxCny}</span>\`).join('')}
    </div>
  \`).join('');

  // 5. MIT Welfare free-credit stations
  const welfareList = ov.welfareSites || [];
  document.getElementById('welfare-grid').innerHTML = welfareList.length
    ? welfareList.map((w) => \`
        <article class="welfare-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong style="font-size:13.5px">\${esc(w.name)}</strong>
            <span class="score-badge \${w.apiOnline ? 'tier-stable' : 'tier-caution'}">\${w.apiOnline ? '近期在线' : '状态波动'}</span>
          </div>
          <div style="font-size:12px;color:var(--teal);font-weight:600;margin-bottom:5px">\${esc(w.creditSummary)}</div>
          <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px">\${esc(w.subtitle || '社区公益体验站')}</div>
          <a href="\${esc(w.homeUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600">前往体验 →</a>
        </article>
      \`).join('')
    : '<div style="font-size:12.5px;color:var(--muted);margin-top:10px">暂无在线福利体验站数据。</div>';

  // 6. Changelog
  document.getElementById('changelog-list').innerHTML = (ov.changelog || []).slice(0, 10).map((ev) => \`
    <article class="cl-item">
      <div class="cl-top">
        <span class="cl-badge \${ev.eventType === 'price_drop' ? 'drop' : ''}">\${ev.eventType === 'price_drop' ? '价格下调' : '新模型上线'} · \${esc(ev.vendor)}</span>
        <span class="cl-date">\${esc(ev.publishedAt)}</span>
      </div>
      <div class="cl-model">\${esc(ev.modelName)}</div>
      <p class="cl-sum">\${esc(ev.summary)}</p>
    </article>
  \`).join('');
}

function renderProbeBars(points) {
  if (!points || !points.length) return '';
  return '<div class="probe-bars" title="近期在线监测">' + points.slice(-10).map((p) => {
    const h = p.ok ? Math.max(6, Math.min(14, 14 - Math.floor((p.latencyMs || 500) / 900))) : 12;
    return \`<span class="probe-bar \${p.ok ? '' : 'err'}" style="height:\${h}px"></span>\`;
  }).join('') + '</div>';
}

async function loadMerchants() {
  const [relayRes, cardRes] = await Promise.all([
    fetch('/api/merchants?kind=relay').then((r) => r.json()),
    fetch('/api/merchants?kind=cardshop').then((r) => r.json()),
  ]);

  document.getElementById('relay-merchant-grid').innerHTML = (relayRes.merchants || []).map((m) => {
    const sel = state.selectedRelayProvider === m.id ? 'selected' : '';
    const statusTxt = m.lastStatus === 'ok' ? '正常在线' : '通道波动';
    return \`
      <article class="merchant-card \${sel}" data-provider="\${esc(m.id)}">
        <div class="mc-top">
          <div>
            <div class="mc-name">\${esc(m.name)}</div>
            <div class="mc-meta">\${statusTxt} · \${esc((m.paymentMethods || []).join(' / '))}</div>
          </div>
          <span class="score-badge \${tierBadgeClass(m.stabilityTier)}">\${m.stabilityScore}分</span>
        </div>
        <div class="mc-bottom">
          <span>\${m.activeItemCount} 个可用模型</span>
          \${renderProbeBars(m.probePoints)}
          <a href="\${esc(m.homepage)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">官网 →</a>
        </div>
      </article>
    \`;
  }).join('');

  document.querySelectorAll('#relay-merchant-grid .merchant-card').forEach((el) => {
    el.addEventListener('click', () => {
      const pid = el.getAttribute('data-provider');
      state.selectedRelayProvider = state.selectedRelayProvider === pid ? 'all' : pid;
      document.querySelectorAll('#relay-merchant-grid .merchant-card').forEach((c) => c.classList.toggle('selected', c.getAttribute('data-provider') === state.selectedRelayProvider));
      loadRelayModels();
    });
  });

  document.getElementById('cardshop-merchant-grid').innerHTML = (cardRes.merchants || []).map((m) => \`
    <article class="merchant-card" onclick="window.open('\${esc(m.homepage)}','_blank','noopener')">
      <div class="mc-top">
        <div>
          <div class="mc-name">\${esc(m.name)}</div>
          <div class="mc-meta">\${m.activeItemCount} 条清洗后在售 · \${esc((m.paymentMethods || []).join(' / '))}</div>
        </div>
        <span class="score-badge \${tierBadgeClass(m.stabilityTier)}">\${m.stabilityScore}分</span>
      </div>
      <div class="mc-bottom">
        <span>\${m.uptime7d !== null ? '近期在线 ' + m.uptime7d + '%' : '监测中'}</span>
        \${renderProbeBars(m.probePoints)}
      </div>
    </article>
  \`).join('');
}

async function loadOffers() {
  const qs = new URLSearchParams({
    vendor: state.offerVendor,
    tier_key: state.selectedTierKey,
    delivery_tier: state.offerDelivery,
    risk_tier: state.offerRiskTier,
    max_price: state.offerMaxPrice,
    sort: state.offerSort,
    q: state.offerQuery,
    include_noise: state.includeNoise ? '1' : '0',
    in_stock: '1',
  });
  const data = await fetch('/api/offers?' + qs.toString()).then((r) => r.json());
  const tbody = document.getElementById('offers-tbody');
  if (!data.offers || !data.offers.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:32px">当前筛选条件下暂无在售商品，可放宽价格上限或切换买法。</td></tr>';
    return;
  }
  tbody.innerHTML = data.offers.slice(0, 100).map((o) => {
    const dCls =
      o.deliveryTier === 'official_direct'
        ? 'tag-official'
        : o.deliveryTier === 'dedicated_topup'
          ? 'tag-topup'
          : o.deliveryTier === 'shared_pool'
            ? 'tag-shared'
            : !o.isCleanComparable
              ? 'tag-noise'
              : '';
    const devStr =
      o.priceDeviationPct !== null
        ? \`<div class="dev-note \${o.priceDeviationPct <= -45 && o.deliveryTier !== 'shared_pool' ? 'dev-warn' : ''}">比官价 \${o.priceDeviationPct > 0 ? '+' : ''}\${o.priceDeviationPct}%</div>\`
        : '';
    const reason = (o.riskReasons || [])[0] || o.warranty || '';
    return \`
      <tr>
        <td>
          <div style="font-weight:650;color:var(--ink)">\${esc(o.product)}</div>
          <div style="font-size:11.5px;color:var(--muted);max-width:300px">\${esc(o.title)}</div>
        </td>
        <td>
          <span class="tag-pill \${dCls}">\${esc(o.deliveryLabel)}</span>
          <div style="font-size:11px;color:var(--muted);margin-top:4px">\${esc(o.billingCycle)}\${o.region ? ' · ' + esc(o.region) : ''}</div>
        </td>
        <td>
          <div class="price-strong">¥\${o.priceCny}</div>
          \${devStr}
        </td>
        <td>
          <span class="score-badge \${tierBadgeClass(o.riskTier)}">\${o.riskScore}分 · \${tierBadgeText(o.riskTier)}</span>
          <div style="font-size:11.5px;color:var(--muted);max-width:230px;margin-top:4px">\${esc(reason)}</div>
        </td>
        <td>
          <div style="font-weight:600;font-size:12.5px">\${esc(o.merchantName)}</div>
          <div style="font-size:11.5px;color:var(--muted)">\${esc(o.payment)}</div>
        </td>
        <td>
          <div style="font-size:12px;color:var(--teal);font-weight:600">\${esc(o.stockText || '有货')}</div>
          \${o.url ? \`<a href="\${esc(o.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:650">去原站查看 →</a>\` : ''}
        </td>
      </tr>
    \`;
  }).join('');
}

async function loadRelayModels() {
  const qs = new URLSearchParams({
    family: state.relayFamily,
    provider: state.selectedRelayProvider,
    vendor: state.relayVendor,
    min_stability: state.relayMinStab,
    provider_kind: state.relayKind,
    q: state.relayQuery,
  });
  const data = await fetch('/api/relays/models?' + qs.toString()).then((r) => r.json());
  const isHuman = state.billMode === 'human';
  document.getElementById('th-bill-main').textContent = isHuman ? '普通人日常花费参考' : '综合单价 / 按次价 (CNY)';
  document.getElementById('th-bill-sub').textContent = isHuman ? '长文档 / 计费说明' : '输入 / 输出 (CNY / 1M)';

  const tbody = document.getElementById('relay-tbody');
  if (!data.models || !data.models.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:32px">当前筛选条件下暂无匹配模型，可点「重置筛选」查看全部。</td></tr>';
    return;
  }
  tbody.innerHTML = data.models.slice(0, 100).map((m) => {
    const isReq = m.perRequestCny !== null && m.blendedCnyPer1M === null;
    const devMain = isReq ? \`¥\${m.perRequestCny} / \${esc(m.unit)}\` : \`¥\${m.blendedCnyPer1M} / 1M\`;
    const devSub = isReq ? \`按\${esc(m.unit)}计费\` : \`输入 ¥\${m.inputCnyPer1M} / 输出 ¥\${m.outputCnyPer1M}\`;
    const mainCell = isHuman ? \`<div style="font-weight:700;color:var(--ink)">\${esc(m.humanBillShort)}</div>\` : \`<span class="price-strong">\${devMain}</span>\`;
    const subCell = isHuman
      ? \`<div style="font-size:12px;color:var(--muted)">\${esc(m.humanBillDetail || m.note)}</div>\`
      : \`<div class="mono" style="font-size:12px;color:var(--ink-soft)">\${devSub}</div>\`;
    const ctxLabel = m.contextWindow
      ? (m.contextWindow >= 1000000 ? '约 100 万字+' : \`约 \${Math.round(m.contextWindow / 1000)}K\`)
      : '标准长度';

    return \`
      <tr>
        <td>
          <div style="font-weight:650;color:var(--ink)">\${esc(m.model)}</div>
          <span class="tag-pill" style="margin-top:4px">\${esc(FAMILY_LABELS[m.modelFamily] || m.modelFamily)}</span>
        </td>
        <td>
          <div style="font-weight:600">\${esc(m.providerName)}</div>
          <span class="score-badge \${tierBadgeClass(m.providerStabilityTier)}" style="margin-top:4px;font-size:11px">\${m.providerKind === 'official' ? '官方直连' : m.providerStability + '分 · ' + tierBadgeText(m.providerStabilityTier)}</span>
        </td>
        <td>\${mainCell}</td>
        <td>\${subCell}</td>
        <td style="font-size:12px;color:var(--muted)">\${ctxLabel}</td>
        <td>\${m.homepage ? \`<a href="\${esc(m.homepage)}" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;font-weight:650">去官网 →</a>\` : '-'}</td>
      </tr>
    \`;
  }).join('');
}

async function loadSubmissions() {
  const data = await fetch('/api/submissions').then((r) => r.json());
  const box = document.getElementById('submissions-queue');
  if (!data.submissions || !data.submissions.length) {
    box.innerHTML = '<div style="font-size:12px;color:var(--muted)">暂无待审核申请，提交右侧表单后可在此查看实时受理进度。</div>';
    return;
  }
  box.innerHTML = data.submissions.slice(0, 6).map((s) => \`
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);font-size:12.5px">
      <div><strong>#\${s.id} \${esc(s.name)}</strong> <span class="tag-pill" style="margin-left:4px">\${s.kind === 'relay' ? '中转站' : '号商'}</span></div>
      <span class="score-badge \${s.status === 'approved' ? 'tier-stable' : 'tier-caution'}">\${s.status === 'approved' ? '已收录' : '审核中'}</span>
    </div>
  \`).join('');
}

/* Filter Wiring */
document.getElementById('vendor-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill-btn'); if (!btn) return;
  document.querySelectorAll('#vendor-tabs .pill-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  state.offerVendor = btn.getAttribute('data-vendor');
  state.selectedTierKey = 'all';
  document.querySelectorAll('.spot-card').forEach((c) => c.classList.remove('selected'));
  loadOffers();
});
document.getElementById('delivery-filter').addEventListener('change', (e) => { state.offerDelivery = e.target.value; loadOffers(); });
document.getElementById('risk-filter').addEventListener('change', (e) => { state.offerRiskTier = e.target.value; loadOffers(); });
document.getElementById('budget-filter').addEventListener('change', (e) => { state.offerMaxPrice = e.target.value; loadOffers(); });
document.getElementById('offer-sort').addEventListener('change', (e) => { state.offerSort = e.target.value; loadOffers(); });
document.getElementById('offer-search').addEventListener('input', (e) => { state.offerQuery = e.target.value; loadOffers(); });
document.getElementById('show-noise').addEventListener('change', (e) => { state.includeNoise = e.target.checked; loadOffers(); });

document.getElementById('bill-mode-switch').addEventListener('click', (e) => {
  const btn = e.target.closest('.mode-btn'); if (!btn) return;
  document.querySelectorAll('#bill-mode-switch .mode-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  state.billMode = btn.getAttribute('data-mode');
  loadRelayModels();
});
document.getElementById('relay-vendor-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill-btn'); if (!btn) return;
  document.querySelectorAll('#relay-vendor-tabs .pill-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  state.relayVendor = btn.getAttribute('data-rv');
  loadRelayModels();
});
document.getElementById('family-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill-btn'); if (!btn) return;
  document.querySelectorAll('#family-tabs .pill-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  state.relayFamily = btn.getAttribute('data-family');
  loadRelayModels();
});
document.getElementById('relay-stab-filter').addEventListener('change', (e) => { state.relayMinStab = e.target.value; loadRelayModels(); });
document.getElementById('relay-kind-filter').addEventListener('change', (e) => { state.relayKind = e.target.value; loadRelayModels(); });
document.getElementById('relay-search').addEventListener('input', (e) => { state.relayQuery = e.target.value; loadRelayModels(); });
document.getElementById('relay-reset-btn').addEventListener('click', () => {
  state.selectedRelayProvider = 'all'; state.relayVendor = 'all'; state.relayFamily = 'all';
  state.relayMinStab = ''; state.relayKind = ''; state.relayQuery = '';
  document.getElementById('relay-search').value = '';
  document.getElementById('relay-stab-filter').value = '';
  document.getElementById('relay-kind-filter').value = '';
  document.querySelectorAll('#relay-merchant-grid .merchant-card').forEach((c) => c.classList.remove('selected'));
  document.querySelectorAll('#relay-vendor-tabs .pill-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-rv') === 'all'));
  document.querySelectorAll('#family-tabs .pill-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-family') === 'all'));
  loadRelayModels();
});

document.getElementById('btn-sync-now').addEventListener('click', async () => {
  const btn = document.getElementById('btn-sync-now');
  btn.disabled = true; btn.textContent = '正在刷新全网最新报价...';
  try {
    await fetch('/api/sync', { method: 'POST' });
    const ov = await fetch('/api/overview').then((r) => r.json());
    renderOverview(ov);
    await Promise.all([loadMerchants(), loadOffers(), loadRelayModels()]);
  } finally {
    btn.disabled = false; btn.textContent = '刷新全网最新报价';
  }
});

document.getElementById('submission-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-submit-form');
  const fb = document.getElementById('form-feedback');
  btn.disabled = true; fb.className = 'form-feedback';
  try {
    const res = await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: document.getElementById('sub-kind').value,
        name: document.getElementById('sub-name').value,
        homepage: document.getElementById('sub-homepage').value,
        pricingEndpoint: document.getElementById('sub-endpoint').value,
        paymentMethods: document.getElementById('sub-payment').value,
        warrantyPolicy: document.getElementById('sub-warranty').value,
        contact: document.getElementById('sub-contact').value,
        notes: document.getElementById('sub-notes').value,
      }),
    });
    const out = await res.json();
    if (!res.ok || !out.ok) {
      fb.className = 'form-feedback err';
      fb.textContent = out.error || '提交失败，请检查填写内容。';
    } else {
      fb.className = 'form-feedback ok';
      fb.textContent = \`已受理申请 #\${out.id}！\${out.message}\`;
      e.target.reset();
      loadSubmissions();
    }
  } catch (err) {
    fb.className = 'form-feedback err';
    fb.textContent = '提交出错：' + (err.message || err);
  } finally {
    btn.disabled = false;
  }
});

/* Initial Hydrate */
renderOverview(state.overview);
Promise.all([loadMerchants(), loadOffers(), loadRelayModels(), loadSubmissions()]);
</script>
</body>
</html>`
}

export function renderPriceRadarHtml(snapshotOrState) {
  if (snapshotOrState && snapshotOrState.overview) return renderNavigationAppHtml(snapshotOrState)
  return renderNavigationAppHtml({ overview: snapshotOrState || {}, scheduler: { intervalMinutes: 60 } })
}
