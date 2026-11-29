import { expect, test } from '@playwright/test'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })
test.skip(process.env.MASAR_ADMIN_VERIFY !== '1' || !process.env.MASAR_DEMO_ADMIN_PASSWORD, 'Requires an explicitly supplied demo admin password')

test('demo admin can authenticate via API and browser', async ({ page, request }) => {
  const password = process.env.MASAR_DEMO_ADMIN_PASSWORD!
  const response = await request.post('http://localhost:5000/api/v1/auth/login', { data: { email: 'admin@masar-demo.test', password } })
  expect(response.status()).toBe(201)
  const body = await response.json()
  expect(body.user.email).toBe('admin@masar-demo.test')
  expect(body.user.role).toBe('ADMIN')
  await page.goto('/login')
  await page.locator('input[name=email]').fill('admin@masar-demo.test')
  await page.locator('input[name=password]').fill(password)
  await page.locator('form button[type=submit], form button:not([type])').first().click()
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.locator('main')).toBeVisible()
})
