#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRadarDb } from '../src/db.mjs'
import { runFullSyncToDb } from '../src/syncService.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const CONFIG_PATH = path.join(ROOT, 'config', 'sources.json')
const DB_PATH = process.env.RADAR_DB_PATH || path.join(ROOT, 'data', 'radar.db')
const LEGACY_SNAPSHOT = path.join(ROOT, 'data', 'snapshot.json')
const BENCH_JSON = path.resolve(ROOT, '..', 'absurd-bench', 'results', 'leaderboard.json')

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'))
  const db = openRadarDb(DB_PATH)
  const overview = await runFullSyncToDb({
    db,
    config,
    legacySnapshotPath: LEGACY_SNAPSHOT,
    benchJsonPath: BENCH_JSON,
  })

  console.log('SQLite Sync Complete:', JSON.stringify(overview.summary, null, 2))
  console.log('\nClean Spotlights (Dedicated vs Shared):')
  for (const sp of overview.spotlights) {
    console.log(
      `  ${sp.label.padEnd(24)} | 独享最低: ${sp.dedicatedLowestCny !== null ? `¥${sp.dedicatedLowestCny} (${sp.dedicatedForm}, ${sp.dedicatedMerchant})` : '暂无'} | 拼车参考: ${sp.sharedLowestCny !== null ? `¥${sp.sharedLowestCny}` : '-'}`
    )
  }
  console.log('\n8-Dim SOTA Matrix:')
  for (const s of overview.sotaMatrix) {
    console.log(`  [${s.dimension}] ${s.modelName} (${s.metric}) -> ${s.bestChannelText}`)
  }
  db.close()
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : String(err))
  process.exit(1)
})
