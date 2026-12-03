<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '../../src/shell/AppShell.vue'
import TaskListView from '../../src/modules/tasks/pages/task-list/ui/TaskListView.vue'
import { pageSize } from './fixtures'
import { useTaskListStore } from './listStore'
import { taskLocation } from './storyRouter'

const router = useRouter()
const route = useRoute()
const store = useTaskListStore()
const page = computed(() => Number(route.query.page ?? 1))
const entry = computed(() => store.pages[page.value])
const result = computed(() =>
  entry.value?.state === 'ready'
    ? { ...entry.value.result, page: page.value, page_size: pageSize }
    : undefined,
)
watch(
  page,
  (target) => {
    void store.load(target)
  },
  { immediate: true },
)
</script>

<template>
  <AppShell>
    <TaskListView
      :page="page"
      :state="entry?.state ?? 'loading'"
      :result="result"
      @navigate="router.push(taskLocation($event))"
      @retry="store.load(page, true)"
    />
  </AppShell>
</template>
