import { defineStore } from 'pinia'
import { tasks } from '../tasks/fixtures'

export type CreateScenario =
  | 'default'
  | 'filled'
  | 'invalid'
  | 'submitting'
  | 'server-rejected'
  | 'result-unknown'
  | 'discard-confirmation'
  | 'flow'
  | 'empty-list'
  | 'list-loading'
  | 'list-failed'
  | 'list-out-of-range'
  | 'success-list-failed'

// Design-only data. No API calls or persistent storage.
export const useCreatePreview = defineStore('preview/task-create', {
  state: () => ({
    scenario: 'default' as CreateScenario,
    formInitialized: false,
    rows: tasks.map((task) => ({ ...task })),
    notice: '',
    listState: 'ready' as 'ready' | 'loading' | 'failed',
  }),
  actions: {
    seed(scenario: CreateScenario) {
      this.$reset()
      this.scenario = scenario
      if (scenario === 'empty-list') this.rows = []
      if (scenario === 'list-loading') this.listState = 'loading'
      if (scenario === 'list-failed' || scenario === 'success-list-failed')
        this.listState = 'failed'
      if (scenario === 'success-list-failed')
        this.notice = 'タスクを登録しました'
    },
    register(title: string) {
      this.rows.unshift({
        id: crypto.randomUUID(),
        title,
        status: 'pending',
        created_at: '2026-12-05T03:00:00.000Z',
      })
      this.listState = 'ready'
      this.notice = 'タスクを登録しました'
    },
  },
})
