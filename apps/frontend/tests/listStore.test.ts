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
