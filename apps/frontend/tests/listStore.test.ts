import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTaskListStore } from '../src/modules/tasks/pages/task-list/model/listStore'
import {
  listTasks,
  type TaskList,
} from '../src/modules/tasks/pages/task-list/api/listTasks'

vi.mock('../src/modules/tasks/pages/task-list/api/listTasks', () => ({
  listTasks: vi.fn(),
}))
const result = (page: number): TaskList => ({
  items: [],
  total: 7,
  page,
  page_size: 5,
})
function deferred() {
  let resolve!: (value: TaskList) => void
  const promise = new Promise<TaskList>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
})

describe('page request consistency', () => {
  it('shares in-flight requests and keeps results for revisits', async () => {
    const pending = deferred()
    vi.mocked(listTasks).mockReturnValue(pending.promise)
    const store = useTaskListStore()
    const first = store.load(1)
    const second = store.load(1)
    expect(listTasks).toHaveBeenCalledTimes(1)
    pending.resolve(result(1))
    await Promise.all([first, second])
    await store.load(1)
    expect(listTasks).toHaveBeenCalledTimes(1)
    expect(store.pages[1]).toEqual({ state: 'ready', result: result(1) })
  })
  it('keeps overlapping pages independent when responses arrive backwards', async () => {
    const first = deferred()
    const second = deferred()
    vi.mocked(listTasks)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useTaskListStore()
    const a = store.load(1)
    const b = store.load(2)
    second.resolve(result(2))
    await b
    first.resolve(result(1))
    await a
    expect(store.pages[1]).toEqual({ state: 'ready', result: result(1) })
    expect(store.pages[2]).toEqual({ state: 'ready', result: result(2) })
  })
  it('retries failures on the same page', async () => {
    vi.mocked(listTasks)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(result(2))
    const store = useTaskListStore()
    await store.load(2)
    expect(store.pages[2]).toEqual({ state: 'failed' })
    await store.load(2, true)
    expect(listTasks).toHaveBeenLastCalledWith(2)
    expect(store.pages[2]).toEqual({ state: 'ready', result: result(2) })
  })
  it('rejects responses from before reset and keeps the newer request pending', async () => {
    const old = deferred()
    const fresh = deferred()
    vi.mocked(listTasks)
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise)
    const store = useTaskListStore()
    const first = store.load(1)
    store.$reset()
    const next = store.load(1)
    old.resolve(result(1))
    await first
    expect(store.pages[1]).toEqual({ state: 'loading' })
    const same = store.load(1)
    expect(listTasks).toHaveBeenCalledTimes(2)
    fresh.resolve(result(1))
    await Promise.all([next, same])
    expect(store.pages[1]).toEqual({ state: 'ready', result: result(1) })
  })
})

// Creation changes every offset-based page, including pages already in flight.
vi.mock('../src/modules/tasks/pages/task-list/api/createTask', () => ({
  createTask: vi.fn(),
}))
import {
  createTask,
  type CreateResult,
} from '../src/modules/tasks/pages/task-list/api/createTask'
describe('TASK-AC-014/016/017: creation and list invalidation', () => {
  it('shares submission and invalidates cached and in-flight pages on success', async () => {
    const old = deferred()
    vi.mocked(listTasks)
      .mockResolvedValueOnce(result(1))
      .mockReturnValueOnce(old.promise)
    const store = useTaskListStore()
    await store.load(1)
    const previous = store.load(2)
    let finish!: (value: CreateResult) => void
    vi.mocked(createTask).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const first = store.create('new')
    const duplicate = store.create('new')
    expect(createTask).toHaveBeenCalledTimes(1)
    finish({
      state: 'created',
      task: {
        id: 'id',
        title: 'new',
        status: 'pending',
        created_at: '2026-12-05T03:00:00Z',
      },
    })
    await Promise.all([first, duplicate])
    expect(store.pages).toEqual({})
    expect(store.notice).toBe('タスクを登録しました')
    old.resolve(result(2))
    await previous
    expect(store.pages).toEqual({})
    vi.mocked(listTasks).mockResolvedValue(result(1))
    await store.load(1)
    expect(listTasks).toHaveBeenCalledTimes(3)
  })
  it('preserves the background on rejection/unknown until an explicit invalidation', async () => {
    const store = useTaskListStore()
    vi.mocked(listTasks).mockResolvedValue(result(1))
    await store.load(1)
    vi.mocked(createTask)
      .mockResolvedValueOnce({ state: 'rejected', field: 'title' })
      .mockResolvedValueOnce({ state: 'unknown' })
    await store.create('one')
    await store.create('two')
    expect(store.pages[1]?.state).toBe('ready')
    expect(store.notice).toBe('')
    store.invalidate()
    expect(store.pages).toEqual({})
  })
})
