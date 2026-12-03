import {
  createRouter,
  createWebHashHistory,
  createMemoryHistory,
} from 'vue-router'
import type { ScreenState } from './fixtures'

export function startingPage(scenario: ScreenState) {
  if (scenario === 'failed') return 2
  if (scenario === 'out-of-range') return 3
  return 1
}

export function taskLocation(page: number) {
  return { name: 'tasks-list', query: page === 1 ? {} : { page: String(page) } }
}

export async function createStoryRouter(initialPage: number) {
  // The manager owns the outer URL. A standalone Canvas has its own browser history.
  const history =
    window.parent === window ? createWebHashHistory() : createMemoryHistory()
  const router = createRouter({
    history,
    routes: [
      {
        path: '/tasks',
        name: 'tasks-list',
        component: () => import('./TaskListScreen.vue'),
      },
      { path: '/:pathMatch(.*)*', redirect: taskLocation(1) },
    ],
  })
  router.beforeEach((to) => {
    const page = to.query.page
    if (page === undefined) return
    if (
      typeof page !== 'string' ||
      !/^[1-9]\d*$/.test(page) ||
      !Number.isSafeInteger(Number(page)) ||
      page === '1'
    ) {
      return taskLocation(1)
    }
  })
  const path = history.location
  await router.replace(!path || path === '/' ? taskLocation(initialPage) : path)
  return router
}
