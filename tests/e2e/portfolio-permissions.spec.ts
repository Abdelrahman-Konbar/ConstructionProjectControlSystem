import { expect, test } from '@playwright/test'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })
test.skip(process.env.MASAR_PRODUCT_AUDIT !== '1' || !process.env.MASAR_DEMO_ADMIN_PASSWORD || !process.env.MASAR_DEMO_USER_PASSWORD, 'Requires isolated demo credentials')

test('administrative views and restricted actions', async ({ page, request }) => {
  const base = 'http://localhost:5000/api/v1'
  const login = async (email: string, password: string) => {
    const result = await request.post(`${base}/auth/login`, { data: { email, password } })
    expect(result.ok()).toBeTruthy()
    return (await result.json()).accessToken as string
  }
  const admin = await login('admin@masar-demo.test', process.env.MASAR_DEMO_ADMIN_PASSWORD!)
  const site = await login('site_engineer@masar-demo.test', process.env.MASAR_DEMO_USER_PASSWORD!)
  const adminHeaders = { Authorization: `Bearer ${admin}` }
  const siteHeaders = { Authorization: `Bearer ${site}` }
  const teamResponse = await request.get(`${base}/team`, { headers: adminHeaders })
  expect(teamResponse.ok()).toBeTruthy()
  const member = (await teamResponse.json()).find((entry: { user: { email: string } }) => entry.user.email === 'site_engineer@masar-demo.test')
  expect(member).toBeTruthy()
  const currentSettingsResponse = await request.get(`${base}/settings/company`, { headers: adminHeaders })
  expect(currentSettingsResponse.status()).toBe(200)
  const currentSettings = await currentSettingsResponse.json()
  const unchanged = await request.patch(`${base}/settings/company`, { headers: adminHeaders, data: { name: currentSettings.name, ...(currentSettings.settings ? { settings: currentSettings.settings } : {}) } })
  expect(unchanged.status(), await unchanged.text()).toBe(200)
  expect((await request.get(`${base}/settings/company`, { headers: siteHeaders })).status()).toBe(403)
  const settingsWrite = await request.patch(`${base}/settings/company`, { headers: siteHeaders, data: { name: 'Unauthorized' } })
  expect(settingsWrite.status(), await settingsWrite.text()).toBe(403)
  expect((await request.get(`${base}/audit-events`, { headers: siteHeaders })).status()).toBe(403)
  expect((await request.patch(`${base}/team/${member.id}`, { headers: siteHeaders, data: { role: 'ADMIN' } })).status()).toBe(403)
  await page.goto('/login')
  await page.locator('input[name=email]').fill('site_engineer@masar-demo.test')
  await page.locator('input[name=password]').fill(process.env.MASAR_DEMO_USER_PASSWORD!)
  await page.locator('form button[type=submit], form button:not([type])').first().click()
  await expect(page).toHaveURL(/dashboard/)
  await expect(page.getByRole('button', { name: /Settings|الإعدادات/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Audit Log|سجل التدقيق/ })).toHaveCount(0)
})
