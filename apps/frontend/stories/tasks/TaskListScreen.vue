<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { VAlert } from 'vuetify/components'
import { useTaskListStore } from './listStore'
import { taskLocation } from './storyRouter'
import AppShell from '../../src/shell/AppShell.vue'
import TaskListView from '../../src/modules/tasks/pages/task-list/ui/TaskListView.vue'
import TaskCreateDialog from '../../src/modules/tasks/pages/task-list/ui/TaskCreateDialog.vue'

const route = useRoute()
const router = useRouter()
const store = useTaskListStore()
const root = ref<HTMLElement>()
const open = ref(false)
const page = computed(() => Number(route.query.page ?? 1))
const entry = computed(() => store.pages[page.value])
const result = computed(() =>
  entry.value?.state === 'ready'
    ? { ...entry.value.result, page: page.value, page_size: 5 }
    : undefined,
)
watch(
  page,
  (target) => {
    void store.load(target)
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  store.notice = ''
})
async function closeModal(reload = true) {
  open.value = false
  await nextTick()
  root.value?.querySelector<HTMLButtonElement>('.create-button')?.focus()
  if (reload) void store.load(page.value)
}
async function showFirstPage() {
  await closeModal(false)
  await router.replace(taskLocation(1))
  void store.load(1)
}
</script>

<template>
  <AppShell>
    <div ref="root">
      <div v-if="store.notice" :inert="open" class="notice">
        <VAlert type="success" variant="tonal" role="status">{{
          store.notice
        }}</VAlert>
      </div>
      <TaskListView
      :inert="open"
        :page="page"
        :state="entry?.state ?? 'loading'"
        :result="result"
        @navigate="router.push(taskLocation($event))"
        @retry="store.load(page, true)"
        @create="open = true"
      />
      <TaskCreateDialog
        v-if="open"
        :submit-task="store.create"
        @close="closeModal()"
        @registered="showFirstPage"
        @check-list="showFirstPage"
        @invalidate="store.invalidate()"
      />
    </div>
  </AppShell>
</template>
<style scoped>
.notice {
  width: min(100% - 48px, 1080px);
  margin: 24px auto -30px;
}
@media (max-width: 650px) {
  .notice {
    width: calc(100% - 32px);
    margin-bottom: 0;
  }
}
</style>
