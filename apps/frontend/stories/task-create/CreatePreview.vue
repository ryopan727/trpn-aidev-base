<script setup lang="ts">
import TaskCreateDialog from '../../src/modules/tasks/pages/task-list/ui/TaskCreateDialog.vue'
import { useCreatePreview } from './scenario'
import type { CreateResult } from '../../src/modules/tasks/pages/task-list/api/createTask'
const store = useCreatePreview()
const emit = defineEmits<{ close: []; registered: []; 'check-list': [] }>()
const scenario = store.formInitialized ? 'default' : store.scenario
store.formInitialized = true
const title = [
  'filled',
  'submitting',
  'server-rejected',
  'result-unknown',
  'discard-confirmation',
].includes(scenario)
  ? '次回の打ち合わせ資料を準備する'
  : ''
const initialState =
  scenario === 'submitting'
    ? 'sending'
    : scenario === 'invalid'
      ? 'invalid'
      : scenario === 'server-rejected'
        ? 'rejected'
        : scenario === 'result-unknown'
          ? 'unknown'
          : 'idle'
async function submitTask(title: string): Promise<CreateResult> {
  await new Promise((resolve) => setTimeout(resolve, 700))
  store.register(title)
  return { state: 'created', task: store.rows[0] }
}
</script>
<template>
  <TaskCreateDialog
    :submit-task="submitTask"
    :initial-title="title"
    :initial-state="initialState"
    :initial-discard="scenario === 'discard-confirmation'"
    @close="emit('close')"
    @registered="emit('registered')"
    @check-list="emit('check-list')"
    @invalidate="store.listState = 'ready'"
  />
</template>
