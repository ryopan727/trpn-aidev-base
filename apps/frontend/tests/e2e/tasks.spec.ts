import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'

test.beforeEach(async () => {
  const compose: string[] = JSON.parse(process.env.E2E_COMPOSE_ARGS!)
  execFileSync(
    'docker',
    [
      ...compose,
      'exec',
      '-T',
      'db-test',
      'psql',
      '-U',
      'frontend_test',
      '-d',
      'frontend_test',
      '-c',
      'TRUNCATE TABLE tasks',
    ],
    { stdio: 'pipe' },
  )
})

test('TASK-AC-011: real API, fixed order, paging, history, cache and reload', async ({
  page,
  request,
}) => {
  const titles = []
  for (let i = 1; i <= 7; i++) {
    const title = 'タスク ' + i
    titles.unshift(title)
    const created = await request.post('/api/v1/tasks', { data: { title } })
    expect(created.status()).toBe(201)
    if (i === 7) {
      const body = await created.json()
      expect(
        (
          await request.patch('/api/v1/tasks/' + body.id, {
            data: { status: 'completed' },
          })
        ).status(),
      ).toBe(200)
    }
  }
  let reads = 0
  page.on('request', (req) => {
    if (req.method() === 'GET' && req.url().includes('/api/v1/tasks?')) reads++
  })
  await page.goto('/tasks')
  await expect(page.locator('.task-title')).toHaveText(titles.slice(0, 5))
  await expect(page.locator('.status').first()).toContainText('完了')
  await page.getByRole('button', { name: '次のページ' }).click()
  await expect(page).toHaveURL(/\/tasks\?page=2$/)
  await expect(page.locator('.task-title')).toHaveText(titles.slice(5))
  await expect(page.getByRole('button', { name: '次のページ' })).toBeDisabled()
  await page.goBack()
  await expect(page.locator('.task-title')).toHaveText(titles.slice(0, 5))
  await page.goForward()
  await expect(page.locator('.task-title')).toHaveText(titles.slice(5))
  expect(reads).toBe(2)
  await page.reload()
  await expect(page.locator('.task-title')).toHaveText(titles.slice(5))
  expect(reads).toBe(3)
})

test('TASK-AC-012: loading, failure and retry on the same URL', async ({
  page,
}) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/tasks?*', async (route) => {
    await gate
    await route.fulfill({
      status: 500,
      json: { error: { code: 'INTERNAL_ERROR' } },
    })
  })
  await page.goto('/tasks?page=2')
  await expect(page.getByText('タスクを読み込んでいます')).toBeVisible()
  release()
  await expect(page.getByRole('alert')).toContainText(
    'タスクを取得できませんでした',
  )
  const length = await page.evaluate(() => history.length)
  await page.unroute('**/api/v1/tasks?*')
  await page.getByRole('button', { name: '再試行' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('タスクはまだありません')).toBeVisible()
  await expect(page).toHaveURL(/page=2$/)
  expect(await page.evaluate(() => history.length)).toBe(length)
})

test('TASK-AC-012/013: out of range recovery, narrow screen and long title', async ({
  page,
  request,
}) => {
  const title = '非常に長いタスク名'.repeat(10)
  expect(
    (await request.post('/api/v1/tasks', { data: { title } })).status(),
  ).toBe(201)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/tasks?page=3')
  await expect(page.getByText('このページにはタスクがありません')).toBeVisible()
  await page.getByRole('button', { name: '先頭ページへ戻る' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.task-title')).toHaveText(title)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  await expect(page.locator('.mobile-date')).toBeVisible()
})

test('normalizes invalid page and handles unknown routes', async ({ page }) => {
  for (const query of [
    'page=0',
    'page=-1',
    'page=1.5',
    'page=1&page=2',
    'page=abc',
  ]) {
    await page.goto('/tasks?' + query)
    await expect(page).toHaveURL(/\/tasks$/)
    await expect(page.getByText('タスクはまだありません')).toBeVisible()
  }
  await page.goto('/missing')
  await expect(
    page.getByRole('heading', { name: 'ページが見つかりません' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'タスク一覧へ戻る' }).click()
  await expect(
    page.getByRole('heading', { name: 'タスク一覧', exact: true }),
  ).toBeVisible()
})
