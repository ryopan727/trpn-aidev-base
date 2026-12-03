import { defineStore } from 'pinia'
import { pageSize, tasks, type ScreenState } from './fixtures'

type PageResult = { items: typeof tasks; total: number }
type PageEntry =
  | { state: 'ready'; result: PageResult }
  | { state: 'loading' | 'failed' }

function samplePage(page: number, empty: boolean): PageResult {
  const start = (page - 1) * pageSize
  return empty
    ? { items: [], total: 0 }
    : { items: tasks.slice(start, start + pageSize), total: tasks.length }
}

export const useTaskListStore = defineStore('tasks/list', {
  state: () => ({
    pages: {} as Record<number, PageEntry>,
    empty: false,
  }),
  actions: {
    seed(scenario: ScreenState, initialPage: number) {
      this.empty = scenario === 'empty'
      this.pages[initialPage] =
        scenario === 'failed' || scenario === 'loading'
          ? { state: scenario }
          : { state: 'ready', result: samplePage(initialPage, this.empty) }
    },
    async load(page: number, retry = false) {
      const entry = this.pages[page]
      if (entry && !(retry && entry.state === 'failed')) return
      this.pages[page] = { state: 'loading' }
      await new Promise((resolve) => setTimeout(resolve, 320))
      this.pages[page] = {
        state: 'ready',
        result: samplePage(page, this.empty),
      }
    },
  },
})
