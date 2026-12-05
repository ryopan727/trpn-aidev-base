import { test, expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'

test.beforeEach(() => {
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
const field = (page: Page) => page.getByRole('textbox', { name: /^タイトル/ })
const modal = (page: Page) =>
  page.getByRole('dialog', { name: 'タスクを登録', exact: true })
const opener = (page: Page) =>
  page.getByRole('button', { name: 'タスクを登録', exact: true })
const submit = (page: Page) =>
  page.getByRole('button', { name: '登録する', exact: true })
async function open(page: Page) {
  await opener(page).click()
  await expect(modal(page)).toBeVisible()
  await expect(field(page)).toBeFocused()
}

test('TASK-AC-014/017: real registration updates all cached pages and preserves the exact title', async ({
  page,
  request,
}) => {
  for (let i = 0; i < 7; i++)
    expect(
      (
        await request.post('/api/v1/tasks', { data: { title: '既存 ' + i } })
      ).status(),
    ).toBe(201)
  const reads: string[] = [],
    writes: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/v1/tasks'))
      (req.method() === 'POST' ? writes : reads).push(req.url())
  })
  await page.goto('/tasks')
  await expect(page.locator('.task-title')).toHaveCount(5)
  await page.getByRole('button', { name: '次のページ' }).click()
  await expect(page.locator('.task-title')).toHaveCount(2)
  const history = await page.evaluate(() => window.history.length)
  await open(page)
  await expect(page).toHaveURL(/page=2$/)
  const title = ' ' + '😀'.repeat(98) + ' '
  await field(page).fill(title)
  await expect(page.getByText('100 / 100文字', { exact: true })).toBeVisible()
  await submit(page).click()
  await expect(modal(page)).toBeHidden()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.locator('.task-title').first()).toHaveText(title)
  await expect(page.locator('.status').first()).toHaveText('未完了')
  await expect(page.getByRole('status')).toContainText('タスクを登録しました')
  expect(await page.evaluate(() => window.history.length)).toBe(history)
  expect(writes).toHaveLength(1)
  expect(reads.filter((url) => url.includes('page=1&'))).toHaveLength(2)
  await page.getByRole('button', { name: '次のページ' }).click()
  await expect(page.locator('.task-title')).toHaveCount(3)
  expect(reads.filter((url) => url.includes('page=2&'))).toHaveLength(2)
  const body = await (
    await request.get('/api/v1/tasks?page=1&page_size=5')
  ).json()
  expect(body.total).toBe(8)
  expect(body.items[0]).toMatchObject({ title, status: 'pending' })
  await page.reload()
  await expect(page.getByText('タスクを登録しました')).toBeHidden()
  await open(page)
  await expect(field(page)).toHaveValue('')
})

test('TASK-AC-015/017/018: validation, keyboard, dismissals and unchanged list history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let writes = 0
  page.on('request', (req) => {
    if (req.method() === 'POST') writes++
  })
  await page.goto('/tasks')
  await expect(page.getByText('タスクはまだありません')).toBeVisible()
  const history = await page.evaluate(() => window.history.length)
  await open(page)
  await submit(page).click()
  await expect(
    page.getByText('タイトルを入力してください', { exact: true }),
  ).toBeVisible()
  await expect(field(page)).toBeFocused()
  await field(page).fill('　\n\u0085')
  await expect(page.getByText('空白以外の文字を入力してください')).toBeVisible()
  await field(page).fill('😀'.repeat(101))
  await submit(page).click()
  await expect(
    page.getByText('タイトルは100文字以内で入力してください'),
  ).toBeVisible()
  expect(writes).toBe(0)
  await field(page).fill('途中')
  await field(page).press('Enter')
  await field(page).dispatchEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    isComposing: true,
  })
  expect(writes).toBe(0)
  await page.getByRole('button', { name: '登録を閉じる' }).click()
  await expect(
    page.getByRole('dialog', { name: '入力内容を破棄しますか？' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(field(page)).toHaveValue('途中\n')
  await field(page).focus()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '破棄する', exact: true }).click()
  await expect(modal(page)).toBeHidden()
  await expect(opener(page)).toBeFocused()
  await open(page)
  await expect(field(page)).toHaveValue('')
  await page.mouse.click(2, 2)
  await expect(modal(page)).toBeHidden()
  expect(await page.evaluate(() => window.history.length)).toBe(history)
  await expect(page).toHaveURL(/\/tasks$/)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  await open(page)
  // Tab must remain in the modal rather than reaching the background list.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(
      await modal(page).evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true)
  }
  await field(page).fill('未保存')
  page.on('dialog', (dialog) => dialog.accept())
  await page.reload()
  await expect(modal(page)).toBeHidden()
  await open(page)
  await expect(field(page)).toHaveValue('')
})

test('TASK-AC-016: 400 keeps input and maps title/form errors without exposing details', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/api/v1/tasks', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    attempts++
    if (attempts > 2) return route.continue()
    await route.fulfill({
      status: 400,
      json: {
        error: {
          code: attempts === 1 ? 'INVALID_TASK_TITLE' : 'INVALID_JSON',
          message: 'PRIVATE INTERNAL ERROR',
          details: [],
        },
      },
    })
  })
  await page.goto('/tasks')
  await open(page)
  await field(page).fill('登録内容')
  await submit(page).click()
  await expect(
    page.getByText('タイトルを確認してください', { exact: true }),
  ).toBeVisible()
  await expect(field(page)).toHaveValue('登録内容')
  await expect(page.getByText('PRIVATE INTERNAL ERROR')).toBeHidden()
  await field(page).fill('修正内容')
  await submit(page).click()
  await expect(
    page.getByText(
      '入力内容が受け付けられませんでした。タイトルを確認して、もう一度登録してください。',
    ),
  ).toBeVisible()
  await expect(field(page)).toHaveValue('修正内容')
  await submit(page).click()
  await expect(modal(page)).toBeHidden()
  await expect(page.locator('.task-title')).toHaveText('修正内容')
  expect(attempts).toBe(3)
})

for (const failure of ['500', 'network', 'timeout'] as const) {
  test(`TASK-AC-016: ${failure} is unknown; submission lock and explicit retry`, async ({
    page,
  }) => {
    let attempts = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/v1/tasks', async (route) => {
      attempts++
      if (attempts > 1) return route.continue()
      if (failure === 'timeout') return // Browser AbortSignal ends the held request after 15s.
      await gate
      if (failure === 'network') await route.abort('failed')
      else
        await route.fulfill({
          status: 500,
          json: { error: { code: 'INTERNAL_ERROR' } },
        })
    })
    await page.goto('/tasks')
    await open(page)
    await field(page).fill('再送を確認する')
    await submit(page).click()
    await expect(modal(page).getByRole('status')).toContainText('登録しています')
    await expect(field(page)).toBeDisabled()
    await expect(
      page.getByRole('button', { name: '登録を閉じる' }),
    ).toBeDisabled()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await page.mouse.click(2, 2)
    await expect(modal(page)).toBeVisible()
    expect(attempts).toBe(1)
    release()
    await expect(
      page.getByText('登録結果を確認できませんでした', { exact: true }),
    ).toBeVisible({ timeout: 20000 })
    await expect(field(page)).toHaveValue('再送を確認する')
    expect(attempts).toBe(1)
    await page
      .getByRole('button', { name: 'もう一度登録', exact: true })
      .click()
    await page.getByRole('button', { name: '戻る', exact: true }).click()
    expect(attempts).toBe(1)
    await page
      .getByRole('button', { name: 'もう一度登録', exact: true })
      .click()
    await page
      .getByRole('button', { name: '重複の可能性を理解して登録' })
      .click()
    await expect(modal(page)).toBeHidden()
    await expect(page.locator('.task-title')).toHaveText('再送を確認する')
    expect(attempts).toBe(2)
  })
}

test('TASK-AC-016/017: saved but lost response is recovered by GET without another POST', async ({
  page,
  request,
}) => {
  let writes = 0
  await page.route('**/api/v1/tasks', async (route) => {
    writes++
    const response = await route.fetch()
    expect(response.status()).toBe(201)
    await route.abort('failed')
  })
  await page.goto('/tasks')
  await expect(page.getByText('タスクはまだありません')).toBeVisible()
  await open(page)
  await field(page).fill('応答だけ失ったタスク')
  await submit(page).click()
  await expect(
    page.getByText('登録結果を確認できませんでした', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: '一覧で確認', exact: true }).click()
  await page.getByRole('button', { name: '破棄する', exact: true }).click()
  await expect(modal(page)).toBeHidden()
  await expect(page.locator('.task-title')).toHaveText('応答だけ失ったタスク')
  expect(writes).toBe(1)
  expect((await (await request.get('/api/v1/tasks')).json()).total).toBe(1)
})

test('TASK-AC-014: success remains success when list reload fails; retry only fetches', async ({
  page,
}) => {
  let created = false,
    reads = 0,
    writes = 0
  await page.route('**/api/v1/tasks?*', async (route) => {
    reads++
    if (created) return route.fulfill({ status: 500, json: {} })
    await route.continue()
  })
  page.on('response', (response) => {
    if (response.request().method() === 'POST') {
      writes++
      created = true
    }
  })
  await page.goto('/tasks')
  await expect(page.getByText('タスクはまだありません')).toBeVisible()
  await open(page)
  await field(page).fill('保存成功')
  await submit(page).click()
  await expect(modal(page)).toBeHidden()
  await expect(page.getByRole('status')).toContainText('タスクを登録しました')
  await expect(page.getByText('タスクを取得できませんでした')).toBeVisible()
  created = false
  await page.getByRole('button', { name: '再試行', exact: true }).click()
  await expect(page.locator('.task-title')).toHaveText('保存成功')
  expect(writes).toBe(1)
  expect(reads).toBe(3)
})

test('TASK-AC-017: browser history respects draft confirmation and clears the form', async ({
  page,
  request,
}) => {
  for (let i = 0; i < 6; i++)
    await request.post('/api/v1/tasks', { data: { title: '既存 ' + i } })
  await page.goto('/tasks')
  await page.getByRole('button', { name: '次のページ' }).click()
  await expect(page).toHaveURL(/page=2$/)
  await open(page)
  await field(page).fill('下書き')
  await page.goBack()
  await expect(
    page.getByRole('dialog', { name: '入力内容を破棄しますか？' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '入力を続ける' }).click()
  await expect(page).toHaveURL(/page=2$/)
  await expect(field(page)).toHaveValue('下書き')
  await page.goBack()
  await page.getByRole('button', { name: '破棄する', exact: true }).click()
  await expect(modal(page)).toBeHidden()
  await expect(page).toHaveURL(/\/tasks$/)
  await page.goForward()
  await expect(page).toHaveURL(/page=2$/)
  await open(page)
  await expect(field(page)).toHaveValue('')
})
