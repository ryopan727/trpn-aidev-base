import { setup, type Preview } from '@storybook/vue3-vite'
import { createPinia } from 'pinia'
import { createUi } from '../src/platform/ui'
import { createStoryRouter, startingPage } from '../stories/tasks/storyRouter'
import { useTaskListStore } from '../stories/tasks/listStore'
import type { ScreenState } from '../stories/tasks/fixtures'
import { createRegistrationRouter } from '../stories/task-create/router'
import {
  useCreatePreview,
  type CreateScenario,
} from '../stories/task-create/scenario'

setup(async (app, context) => {
  const pinia = createPinia()
  app.use(createUi()).use(pinia)
  const createScenario: CreateScenario | undefined =
    context?.parameters.taskCreateScenario
  if (createScenario) {
    useCreatePreview(pinia).seed(createScenario)
    app.use(await createRegistrationRouter(createScenario))
  }
  const scenario: ScreenState | undefined = context?.parameters.taskListScenario
  if (scenario) {
    const page = startingPage(scenario)
    useTaskListStore(pinia).seed(scenario, page)
    app.use(await createStoryRouter(page))
  }
})

export default { parameters: { layout: 'fullscreen' } } satisfies Preview
