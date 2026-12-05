import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { RouterView } from 'vue-router'
import AppShell from '../../src/shell/AppShell.vue'

const meta = {
  id: 'tasks-create',
  title: 'Tasks/タスク登録モーダル',
  render: () => ({
    components: { AppShell, RouterView },
    template: '<AppShell><RouterView /></AppShell>',
  }),
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {
  name: '初期入力',
  parameters: { taskCreateScenario: 'default' },
}
export const Filled: Story = {
  name: '入力済み・登録操作',
  parameters: { taskCreateScenario: 'filled' },
}
export const Invalid: Story = {
  name: '入力エラー',
  parameters: { taskCreateScenario: 'invalid' },
}
export const Submitting: Story = {
  name: '登録中',
  parameters: { taskCreateScenario: 'submitting' },
}
export const ServerRejected: Story = {
  name: '入力拒否（400）',
  parameters: { taskCreateScenario: 'server-rejected' },
}
export const ResultUnknown: Story = {
  name: '登録結果不明',
  parameters: { taskCreateScenario: 'result-unknown' },
}
export const DiscardConfirmation: Story = {
  name: '入力の破棄確認',
  parameters: { taskCreateScenario: 'discard-confirmation' },
}
export const Flow: Story = {
  name: '一覧から登録モーダルを開く',
  parameters: { taskCreateScenario: 'flow' },
}
export const EmptyList: Story = {
  name: '0件から登録',
  parameters: { taskCreateScenario: 'empty-list' },
}
export const ListLoading: Story = {
  name: '一覧読込中の導線',
  parameters: { taskCreateScenario: 'list-loading' },
}
export const ListFailed: Story = {
  name: '一覧取得失敗時の導線',
  parameters: { taskCreateScenario: 'list-failed' },
}
export const ListOutOfRange: Story = {
  name: '範囲外の一覧から登録',
  parameters: { taskCreateScenario: 'list-out-of-range' },
}
export const SuccessListFailed: Story = {
  name: '登録成功・一覧取得失敗',
  parameters: { taskCreateScenario: 'success-list-failed' },
}
