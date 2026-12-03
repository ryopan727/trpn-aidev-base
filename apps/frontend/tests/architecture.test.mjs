import { expect, it } from 'vitest'
import {
  boundaryError,
  checkArchitecture,
} from '../scripts/check-architecture.mjs'

it('checks the production graph', () => {
  expect(checkArchitecture()).toBeGreaterThan(0)
})
it.each([
  ['src/shell/router.ts', 'src/modules/tasks/index.ts', false],
  ['src/shell/router.ts', 'src/modules/tasks/pages/list/model.ts', true],
  [
    'src/modules/tasks/pages/list/ui/Page.vue',
    'src/modules/tasks/pages/list/model/store.ts',
    false,
  ],
  [
    'src/modules/tasks/pages/list/ui/Page.vue',
    'src/modules/tasks/entities/task/index.ts',
    false,
  ],
  [
    'src/modules/tasks/pages/list/ui/Page.vue',
    'src/modules/tasks/entities/task/model/store.ts',
    true,
  ],
  [
    'src/modules/tasks/pages/list/ui/Page.vue',
    'src/modules/tasks/pages/detail/index.ts',
    true,
  ],
  [
    'src/modules/tasks/entities/task/model/store.ts',
    'src/modules/tasks/pages/list/index.ts',
    true,
  ],
  ['src/modules/tasks/index.ts', 'src/modules/other/index.ts', true],
  ['src/modules/tasks/index.ts', 'stories/tasks/fixtures.ts', true],
])('validates %s -> %s', (from, to, denied) => {
  expect(Boolean(boundaryError(from, to))).toBe(denied)
})
