#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRadarDb } from '../src/db.mjs'
import { buildOverviewPayload } from '../src/syncService.mjs'
import { renderNavigationAppHtml } from '../src/htmlTemplate.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

async function main() {
  const dbPath = process.env.RADAR_DB_PATH || path.join(ROOT, 'data', 'radar.db')
  const benchJson = path.resolve(ROOT, '..', 'absurd-bench', 'results', 'leaderboard.json')
  const db = openRadarDb(dbPath)
  const overview = buildOverviewPayload(db, benchJson)
  db.close()

  const webDir = path.join(ROOT, 'web')
  await fs.mkdir(webDir, { recursive: true })
  const outPath = path.join(webDir, 'index.html')
  await fs.writeFile(outPath, renderNavigationAppHtml({ overview, scheduler: { intervalMinutes: 60 } }), 'utf8')
  console.log(`Built ${outPath}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
