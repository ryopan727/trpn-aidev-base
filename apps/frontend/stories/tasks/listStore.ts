import { defineStore } from 'pinia'
import { pageSize, tasks, type ScreenState } from './fixtures'

type PageResult = { items: typeof tasks; total: number }
type PageEntry =
  | { state: 'ready'; result: PageResult }
  | { state: 'loading' | 'failed' }

function samplePage(page: number, empty: boolean, rows = tasks): PageResult {
  const start = (page - 1) * pageSize
  return empty
    ? { items: [], total: 0 }
    : { items: rows.slice(start, start + pageSize), total: rows.length }
}

export const useTaskListStore = defineStore('tasks/list', {
  state: () => ({
    pages: {} as Record<number, PageEntry>,
    empty: false,
    rows: tasks.map((task) => ({ ...task })),
    notice: '',
  }),
  actions: {
    async create(title: string) {
      await new Promise((resolve) => setTimeout(resolve, 700))
      const task = {
        id: crypto.randomUUID(),
        title,
        status: 'pending' as const,
        created_at: '2026-12-05T03:00:00.000Z',
      }
      if (this.empty) this.rows = []
      this.empty = false
      this.rows.unshift(task)
      this.invalidate()
      this.notice = 'タスクを登録しました'
      return { state: 'created' as const, task }
    },
    invalidate() {
      this.pages = {}
    },
    seed(scenario: ScreenState, initialPage: number) {
      this.empty = scenario === 'empty'
      this.pages[initialPage] =
        scenario === 'failed' || scenario === 'loading'
          ? { state: scenario }
          : {
              state: 'ready',
              result: samplePage(initialPage, this.empty, this.rows),
            }
    },
    async load(page: number, retry = false) {
      const entry = this.pages[page]
      if (entry && !(retry && entry.state === 'failed')) return
      this.pages[page] = { state: 'loading' }
      await new Promise((resolve) => setTimeout(resolve, 320))
      this.pages[page] = {
        state: 'ready',
        result: samplePage(page, this.empty, this.rows),
      }
    },
  },
})
