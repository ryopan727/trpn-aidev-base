import {
  createRouter,
  createWebHashHistory,
  createMemoryHistory,
} from 'vue-router'
import type { CreateScenario } from './scenario'

export function pageNumber(value: unknown) {
  return typeof value === 'string' &&
    /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value))
    ? Number(value)
    : 1
}
export function listLocation(page = 1) {
  return { name: 'tasks-list', query: page === 1 ? {} : { page: String(page) } }
}
export async function createRegistrationRouter(scenario: CreateScenario) {
  const history =
    window.parent === window ? createWebHashHistory() : createMemoryHistory()
  const router = createRouter({
    history,
    routes: [
      {
        path: '/tasks',
        name: 'tasks-list',
        component: () => import('./ListPreview.vue'),
      },
      { path: '/:pathMatch(.*)*', redirect: listLocation() },
    ],
  })
  router.beforeEach((to) => {
    const key = 'page'
    const value = to.query[key]
    if (
      value !== undefined &&
      (pageNumber(value) === 1 || typeof value !== 'string')
    ) {
      return { name: to.name!, query: {}, replace: true }
    }
  })
  const initial = listLocation(
    scenario === 'flow' ? 2 : scenario === 'list-out-of-range' ? 3 : 1,
  )
  await router.replace(
    !history.location || history.location === '/' ? initial : history.location,
  )
  return router
}
