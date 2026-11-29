// Local-only observation aid. No text, selectors, form values, credentials or query strings are recorded.
const { chromium } = require('@playwright/test')
const fs = require('node:fs/promises')
const path = require('node:path')
const readline = require('node:readline')

const tasks = new Set(['T01', 'T02', 'T03', 'T04', 'T05'])
const allowed = new Set(['login', 'dashboard', 'projects', 'boq', 'cost-control', 'expenses', 'material-requests', 'rfqs', 'compare', 'purchase-orders', 'goods-receiving', 'goods-receipts', 'approvals', 'reports', 'suppliers', 'documents', 'progress'])
function routeName(url) {
  const u = new URL(url)
  if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.port !== '8443') return 'outside-study'
  return '/' + u.pathname.split('/').filter(Boolean).map((part) => allowed.has(part) ? part : ':id').join('/')
}
function makeRecorder({ session, mode }) {
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(session)) throw new Error('Use an anonymous session code of 1–32 letters, numbers, _ or -.')
  if (!['human', 'technical_pilot'].includes(mode)) throw new Error('Explicit session mode is required.')
  let active = null
  const events = []
  function record(kind, extra = {}) { if (active) events.push({ task: active, at: new Date().toISOString(), kind, ...extra }) }
  return {
    session, mode, events,
    start(task) { if (active || !tasks.has(task)) throw new Error('Invalid task or a task is already running.'); active = task; record('task_start') },
    end() { if (!active) throw new Error('No task is running.'); record('task_end'); active = null },
    record,
    export() { if (active) throw new Error('End the active task before export.'); return { schema_version: 1, session_id: session, mode, events } },
  }
}
async function attach(context, recorder) {
  await context.exposeBinding('__masarUxEvent', (source, kind) => {
    if (!['activation', 'field_change', 'invalid', 'navigation'].includes(kind)) return
    const route = routeName(source.page.url())
    if (route !== 'outside-study') recorder.record(kind, { route })
  })
  await context.addInitScript(() => {
    const secret = (target) => target instanceof Element && Boolean(target.closest('input[type="password"], input[type="email"]'))
    document.addEventListener('click', (event) => { if (event.isTrusted && !secret(event.target)) window.__masarUxEvent('activation') }, true)
    document.addEventListener('change', (event) => { if (event.isTrusted && !secret(event.target)) window.__masarUxEvent('field_change') }, true)
    document.addEventListener('invalid', (event) => { if (event.isTrusted && !secret(event.target)) window.__masarUxEvent('invalid') }, true)
    for (const key of ['pushState', 'replaceState']) {
      const original = history[key]
      history[key] = function (...args) { const result = original.apply(this, args); window.__masarUxEvent('navigation'); return result }
    }
    window.addEventListener('popstate', () => window.__masarUxEvent('navigation'))
  })
  context.on('page', (page) => page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) recorder.record('navigation', { route: routeName(frame.url()) }) }))
}
async function main() {
  if (process.env.MASAR_UX_CONFIRM_ISOLATED !== 'masar-demo-only') throw new Error('Verify the API targets the isolated demo, then set MASAR_UX_CONFIRM_ISOLATED=masar-demo-only.')
  const session = process.argv[2]
  const recorder = makeRecorder({ session, mode: process.env.MASAR_UX_MODE ?? 'human' })
  const browser = await chromium.launch({ headless: false, channel: 'chromium' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.route('**/*', (route) => { const u = new URL(route.request().url()); return ['localhost', '127.0.0.1'].includes(u.hostname) && ['8443', '5000'].includes(u.port) ? route.continue() : route.abort() })
  await attach(context, recorder)
  const page = await context.newPage()
  await page.goto('http://localhost:8443')
  console.log('Use start T01 ... start T05, end, then export. Enter credentials only in the browser. Do not type participant names here.')
  const input = readline.createInterface({ input: process.stdin, output: process.stdout })
  for await (const line of input) {
    const [command, task] = line.trim().split(/\s+/)
    try {
      if (command === 'start') { recorder.start(task); console.log(`Started ${task}`) }
      else if (command === 'end') { recorder.end(); console.log('Task ended') }
      else if (command === 'export') {
        const dir = path.resolve('ux-research-output'); await fs.mkdir(dir, { recursive: true })
        const file = path.join(dir, `${session}.json`)
        await fs.writeFile(file, JSON.stringify(recorder.export(), null, 2), { flag: 'wx', mode: 0o600 })
        console.log(`Saved ${file}`); break
      } else console.log('Commands: start T01, end, export')
    } catch (error) { console.error(error.message) }
  }
  input.close(); await browser.close()
}
if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1 })
module.exports = { makeRecorder, attach, routeName }
