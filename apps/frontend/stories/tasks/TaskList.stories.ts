import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { RouterView } from 'vue-router'

const meta = {
  id: 'tasks-list',
  title: 'Tasks/タスク一覧',
  render: () => ({ components: { RouterView }, template: '<RouterView />' }),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  name: '通常',
  parameters: { taskListScenario: 'ready' },
}
export const Loading: Story = {
  name: '読込中',
  parameters: { taskListScenario: 'loading' },
}
export const Empty: Story = {
  name: '0件',
  parameters: { taskListScenario: 'empty' },
}
export const Failed: Story = {
  name: '取得失敗',
  parameters: { taskListScenario: 'failed' },
}
export const OutOfRange: Story = {
  name: '範囲外',
  parameters: { taskListScenario: 'out-of-range' },
}
