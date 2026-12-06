# AI 渠道导航与实时比价雷达 v3（独立 SQLite 后端版）

集 **8 维 SOTA 模型速览、API 中转站实时导航、严格清洗后的号商/订阅比价、7 日探活稳定性监测、模型发布动态与商家在线申请收录** 于一体的开源平台。基于 Node.js 24 原生 `node:sqlite`（WAL 模式），零外部依赖即可独立运行完整后端 API、定时抓取调度器与前端界面。

## 核心架构升级（v3）

1. **独立 SQLite 数据库与定时调度器（`src/db.mjs` + `src/server.mjs`）**
   - 自动维护 `data/radar.db`，持久化 7 张核心表：`merchants`（商家名录与稳健分）、`account_offers`（清洗后号商 SKU）、`relay_models`（全网 API 模型价目）、`probe_logs`（7 日探活在线率与延迟日志）、`price_history`（历史价格曲线）、`merchant_submissions`（商家入驻审核队列）、`model_changelog`（模型发布与降价动态）。
   - 内置定时抓取调度器（默认每 `60` 分钟自动同步，可通过环境变量 `SYNC_INTERVAL_MIN` 调整），也支持前端一键触发 `POST /api/sync`。
2. **脏数据隔离与交付形态硬分层（`src/cleanerAndRisk.mjs`）**
   - 自动识别并隔离短信接码（如 ¥2.28 接码）、空白普号、日抛/1 天体验卡、非月付年包与异常低价 SKU，彻底杜绝混排污染主比价池。
   - 严格区分 **官方直购 / 独享代充 / 独享成品 / 卡密 CDK / 合租拼车**，主档位卡片分别呈现「独享最低价」与「合租拼车参考价」。
3. **客观稳健度与风控评分（0–100 分）**
   - 完全基于可核验技术与口径信号计算：近 7 日探活在线率与响应延迟（35 分）+ 定价与接口透明度（25 分）+ 交付形态与售后明晰度（25 分）+ 支付方式与有效货源深度（15 分）。
4. **多源实抓 API 与模型生态**
   - 已内置实抓：`OpenRouter`、`胜算云 Router`、`APIYI (API易)`、`AiCore API (XTY)`、`DeerAPI`、`AIGCBest`、`派欧算力云 PPIO`、`66code`、`models.dev` 官方基准库（8 大官方厂商价目与发布时间线）以及 14 家公开无验证墙发卡站。
   - 自动联动 `../absurd-bench/results/leaderboard.json`（Everyday Feel Index v4），在首页展示 8 维 SOTA 模型并一键跳转至对应渠道比价。

## REST API 接口一览

| 接口 | 说明 |
| :--- | :--- |
| `GET /` | 渲染 AI 渠道导航与比价雷达主站（支持联动 `/bench/` 实测榜单子页） |
| `GET /api/overview` | 汇总 KPI、8 维 SOTA 矩阵、清洗后档位底价卡、模型硬动态与调度状态 |
| `GET /api/merchants?kind=relay\|cardshop` | 查询商家稳健度名录与近 7 日探活柱状点序列 |
| `GET /api/offers?category=&delivery_tier=&include_noise=0` | 查询清洗后在售订阅/号商报价与逐条风控提示 |
| `GET /api/relays/models?family=&provider=&q=` | 按模型分类/关键字跨中转站对比真实人民币单价 |
| `GET /api/history?entity_type=&entity_key=` | 查询历史价格曲线或商家 7 日探活明细 |
| `POST /api/submissions` | 商家在线申请收录（提交时自动非破坏性探活预览并写入审核队列） |
| `POST /api/admin/submissions/:id/review` | 管理员审核入驻申请（支持 `RADAR_ADMIN_TOKEN` 鉴权） |
| `POST /api/sync` | 手动触发一次全网实时同步 |

## 快速启动

```bash
# 1. 运行全量单元测试与 SQLite/HTTP 接口集成测试
npm test

# 2. 手动执行一次全量实时同步入库（生成 data/radar.db）
npm run sync

# 3. 启动独立后端与前端服务（默认监听 http://127.0.0.1:4173/）
# 可选环境变量：PORT=4173 SYNC_INTERVAL_MIN=60 RADAR_ADMIN_TOKEN=your-secret
npm run serve
```
