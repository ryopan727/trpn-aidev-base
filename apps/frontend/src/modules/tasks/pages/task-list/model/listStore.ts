import { defineStore } from 'pinia'
import { ref } from 'vue'
import { listTasks, type TaskList } from '../api/listTasks'

type PageEntry =
  | { state: 'ready'; result: TaskList }
  | { state: 'loading' | 'failed' }

export const useTaskListStore = defineStore('tasks/list', () => {
  const pages = ref<Record<number, PageEntry>>({})
  const requests = new Map<number, Promise<void>>()
  let generation = 0

  function load(page: number, retry = false): Promise<void> {
    const pending = requests.get(page)
    if (pending) return pending
    const entry = pages.value[page]
    if (entry && !(retry && entry.state === 'failed')) return Promise.resolve()

    const requestGeneration = generation
    pages.value[page] = { state: 'loading' }
    const request = listTasks(page)
      .then((result) => {
        if (generation === requestGeneration)
          pages.value[page] = { state: 'ready', result }
      })
      .catch(() => {
        if (generation === requestGeneration)
          pages.value[page] = { state: 'failed' }
      })
      .finally(() => {
        if (generation === requestGeneration) requests.delete(page)
      })
    requests.set(page, request)
    return request
  }

  function $reset() {
    generation += 1
    requests.clear()
    pages.value = {}
  }

  return { pages, load, $reset }
})
