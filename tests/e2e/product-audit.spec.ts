import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

test.use({ trace: 'off', screenshot: 'off', video: 'off', viewport: { width: 1440, height: 900 } })
test.skip(process.env.MASAR_PRODUCT_AUDIT !== '1' || !process.env.MASAR_DEMO_ADMIN_PASSWORD, 'Requires isolated demo and explicit credentials')

test('inspect running demo modules', async ({ page }) => {
  test.setTimeout(180000)
  const findings: Array<Record<string, unknown>> = []
  const failures: string[] = []
  const interruptedRequests: string[] = []
  const dir = 'docs/product-audit-evidence'
  await mkdir(dir, { recursive: true })
  page.on('pageerror', (error) => failures.push(`runtime: ${error.message}`))
  page.on('console', (message) => { if (message.type() === 'error') failures.push(`console: ${message.text()}`) })
  page.on('requestfailed', (request) => { if (request.url().includes('/api/v1/')) { const description = `${new URL(request.url()).pathname} ${request.failure()?.errorText ?? ''}`; if (request.failure()?.errorText === 'net::ERR_ABORTED') interruptedRequests.push(description); else failures.push(`request failed: ${description}`) } })
  page.on('response', (response) => { if (response.url().includes('/api/v1/') && response.status() >= 400) failures.push(`${response.status()} ${new URL(response.url()).pathname}`) })
  await page.goto('/login')
  await page.locator('input[name=email]').fill('admin@masar-demo.test')
  await page.locator('input[name=password]').fill(process.env.MASAR_DEMO_ADMIN_PASSWORD!)
  await page.locator('form button[type=submit], form button:not([type])').first().click()
  await expect(page).toHaveURL(/dashboard/)
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Demo residential project/ }).click()
  const projectPath = new URL(page.url()).pathname
  const entries = [
    ['dashboard', '/dashboard'], ['projects', '/projects'], ['project', projectPath], ['boq', `${projectPath}/boq`],
    ['cost-control', `${projectPath}/cost-control`], ['expenses', `${projectPath}/expenses`], ['material-requests', `${projectPath}/material-requests`],
    ['rfqs', `${projectPath}/rfqs`], ['comparison-entry', `${projectPath}/rfqs?comparison=1`], ['purchase-orders', `${projectPath}/purchase-orders`],
    ['goods-receiving', `${projectPath}/goods-receiving`], ['progress', `${projectPath}/progress`], ['suppliers', '/suppliers'],
    ['subcontractors', '/subcontractors'], ['approvals', '/approvals'], ['documents', '/documents'], ['team', '/team'],
    ['notifications', '/notifications'], ['reports', '/reports'], ['settings', '/settings'], ['audit-log', '/audit-log'],
  ]
  for (const [name, route] of entries) {
    console.log(`Inspecting route: ${name}`)
    const before = failures.length
    await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 15000 })
    await expect(page.locator('main')).toBeVisible()
    await page.waitForTimeout(500)
    if (await page.getByRole('button', { name: 'EN', exact: true }).isVisible()) await page.getByRole('button', { name: 'EN', exact: true }).click()
    await page.waitForTimeout(250)
    const main = page.locator('main')
    const text = (await main.innerText()).slice(0, 4500)
    const buttons = await main.getByRole('button').allTextContents()
    const selectCount = await main.locator('select').count()
    const screenshot = `${dir}/${name}.png`
    await page.screenshot({ path: screenshot, fullPage: true })
    findings.push({ name, route: new URL(page.url()).pathname, text, buttons, selectCount, errors: failures.slice(before), screenshot })
  }
  await writeFile(`${dir}/observations.json`, JSON.stringify({ findings, failures, interruptedRequests }, null, 2))
  expect(findings).toHaveLength(entries.length)
  expect(failures).toEqual([])
})

test('inspect primary forms, comparison and bilingual navigation', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/login')
  await page.locator('input[name=email]').fill('admin@masar-demo.test')
  await page.locator('input[name=password]').fill(process.env.MASAR_DEMO_ADMIN_PASSWORD!)
  await page.locator('form button[type=submit], form button:not([type])').first().click()
  await expect(page).toHaveURL(/dashboard/)
  await expect(page.locator('[dir=rtl]').first()).toBeVisible()
  await page.screenshot({ path: 'docs/product-audit-evidence/dashboard-ar.png', fullPage: true })
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Demo residential project/ }).click()
  await page.getByRole('button', { name: 'Material Requests', exact: true }).click()
  await page.getByPlaceholder('Search requests').fill('reinforcement for upper floors')
  await expect(page.getByText('DEMO STORY - reinforcement for upper floors')).toBeVisible()
  await expect(page.locator('tr').filter({ hasText: 'DEMO STORY - reinforcement for upper floors' })).toContainText('Demo residential project')
  await expect(page.getByText('DEMO STORY - masonry supplies draft')).toHaveCount(0)
  await page.getByPlaceholder('Search requests').clear()
  await page.getByRole('button', { name: /New request/ }).click()
  await expect(page.locator('input[name=purpose]')).toBeVisible()
  await expect(page.locator('select[name=costCodeId] option')).not.toHaveCount(0)
  await page.getByRole('button', { name: /New request/ }).click()
  await page.getByRole('button', { name: 'RFQs', exact: true }).click()
  await page.getByRole('button', { name: /New RFQ/ }).click()
  await expect(page.locator('input[name=title]')).toBeVisible()
  await expect(page.getByLabel('Demo steel supplier')).toBeVisible()
  await page.getByLabel('Demo steel supplier').check()
  await expect(page.getByLabel('Demo steel supplier')).toBeChecked()
  await page.getByRole('button', { name: /New RFQ/ }).click()
  await page.getByText('DEMO STORY - compare electrical cable offers').click()
  await expect(page.getByRole('heading', { name: 'Demo steel supplier' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Demo materials supplier' })).toBeVisible()
  await page.screenshot({ path: 'docs/product-audit-evidence/comparison.png', fullPage: true })
  await page.getByRole('button', { name: 'Expenses', exact: true }).click()
  await page.getByRole('button', { name: /Add expense/ }).click()
  await expect(page.locator('select[name=costCodeId]')).toBeVisible()
  await page.locator('select[name=costCodeId]').selectOption({ label: 'CIVIL · Civil works' })
  await page.getByRole('button', { name: /Add expense/ }).click()
  await page.getByRole('button', { name: 'Purchase Orders', exact: true }).click()
  await expect(page.getByText('Demo steel supplier').first()).toBeVisible()
  await page.screenshot({ path: 'docs/product-audit-evidence/purchase-orders-after.png', fullPage: true })
  await page.getByRole('button', { name: 'Goods Receiving', exact: true }).click()
  await expect(page.getByText('Demo steel supplier').first()).toBeVisible()
  await page.screenshot({ path: 'docs/product-audit-evidence/goods-receiving-after.png', fullPage: true })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.screenshot({ path: 'docs/product-audit-evidence/laptop-receipts.png', fullPage: true })
})
