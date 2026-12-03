import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type RouteRecordRaw,
} from 'vue-router'
import { taskRoutes } from '../modules/tasks'

declare module 'vue-router' {
  interface RouteMeta {
    normalizeLocation?: (
      to: RouteLocationNormalized,
    ) => RouteLocationRaw | undefined
  }
}

export function checkRoutes(routes: RouteRecordRaw[]) {
  const paths = new Set<string>()
  const names = new Set<string | symbol>()
  for (const route of routes) {
    if (paths.has(route.path) || (route.name && names.has(route.name))) {
      throw new Error('Duplicate route: ' + route.path)
    }
    paths.add(route.path)
    if (route.name) names.add(route.name)
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: { name: 'tasks-list' } },
  ...taskRoutes,
  { path: '/:pathMatch(.*)*', component: () => import('./NotFound.vue') },
]
checkRoutes(routes)

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
router.beforeEach((to) => to.meta.normalizeLocation?.(to))
