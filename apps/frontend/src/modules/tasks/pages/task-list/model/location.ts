import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

export function taskLocation(page: number): RouteLocationRaw {
  return { name: 'tasks-list', query: page === 1 ? {} : { page: String(page) } }
}

export function normalizeTaskLocation(to: RouteLocationNormalized) {
  const page = to.query.page
  if (page === undefined) return
  if (
    typeof page !== 'string' ||
    !/^[1-9]\d*$/.test(page) ||
    !Number.isSafeInteger(Number(page)) ||
    page === '1'
  ) {
    return { name: 'tasks-list', query: {}, replace: true }
  }
}
