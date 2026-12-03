import type { RouteRecordRaw } from 'vue-router'
import { normalizeTaskLocation } from './model/location'

export const taskListRoute: RouteRecordRaw = {
  path: '/tasks',
  name: 'tasks-list',
  component: () => import('./ui/TaskListPage.vue'),
  meta: { normalizeLocation: normalizeTaskLocation },
}
