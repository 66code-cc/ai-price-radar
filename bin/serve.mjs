#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRadarDb } from '../src/db.mjs'
import { createRadarServer } from '../src/server.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const BENCH_WEB = path.resolve(ROOT, '..', 'absurd-bench', 'web')
const BENCH_JSON = path.resolve(ROOT, '..', 'absurd-bench', 'results', 'leaderboard.json')
const CONFIG_PATH = path.join(ROOT, 'config', 'sources.json')
const LEGACY_SNAPSHOT = path.join(ROOT, 'data', 'snapshot.json')
const DB_PATH = process.env.RADAR_DB_PATH || path.join(ROOT, 'data', 'radar.db')
const PORT = Number(process.env.PORT) || 4173
const HOST = process.env.HOST || '127.0.0.1'
const SYNC_INTERVAL_MIN = Number(process.env.SYNC_INTERVAL_MIN ?? 60)

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'))
  const db = openRadarDb(DB_PATH)

  const { server, triggerSync, startScheduler } = createRadarServer({
    db,
    config,
    benchWebDir: BENCH_WEB,
    benchJsonPath: BENCH_JSON,
    legacySnapshotPath: LEGACY_SNAPSHOT,
    syncIntervalMinutes: SYNC_INTERVAL_MIN,
  })

  // Auto-bootstrap database on first start if empty
  const existingMerchants = db.prepare('SELECT COUNT(*) AS c FROM merchants').get()?.c || 0
  if (existingMerchants === 0) {
    console.log('SQLite database empty — running initial live sync...')
    await triggerSync()
  }

  startScheduler()

  server.listen(PORT, HOST, () => {
    console.log(`AI Navigation & Price Radar v3 (SQLite Backend) running at: http://${HOST}:${PORT}/`)
    console.log(`Everyday Feel Index v4 subpage running at:                  http://${HOST}:${PORT}/bench/`)
    console.log(`SQLite DB: ${DB_PATH} | Auto-sync interval: every ${SYNC_INTERVAL_MIN} min`)
  })
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : String(err))
  process.exit(1)
})
