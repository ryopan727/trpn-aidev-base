<script setup lang="ts">
import { computed, onBeforeUnmount, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { VAlert } from 'vuetify/components'
import CreatePreview from './CreatePreview.vue'
import RegistrationListView from '../../src/modules/tasks/pages/task-list/ui/TaskListView.vue'
import { useCreatePreview } from './scenario'
import { listLocation, pageNumber } from './router'
const store = useCreatePreview()
const route = useRoute()
const router = useRouter()
const preview = ref<HTMLElement>()
const open = ref(
  ![
    'flow',
    'empty-list',
    'list-loading',
    'list-failed',
    'list-out-of-range',
    'success-list-failed',
  ].includes(store.scenario),
)
async function closeModal() {
  open.value = false
  await nextTick()
  preview.value?.querySelector<HTMLButtonElement>('.create-button')?.focus()
}
async function showFirstPage() {
  await closeModal()
  await router.replace(listLocation())
}
const page = computed(() => pageNumber(route.query.page))
const result = computed(() => ({
  items: store.rows.slice((page.value - 1) * 5, page.value * 5),
  total: store.rows.length,
  page: page.value,
  page_size: 5,
}))
onBeforeUnmount(() => {
  store.notice = ''
})
</script>
<template>
  <div ref="preview">
    <div v-if="store.notice" :inert="open" class="notice">
      <VAlert type="success" variant="tonal" role="status">{{
        store.notice
      }}</VAlert>
    </div>
    <RegistrationListView
      :inert="open"
      :page="page"
      :state="store.listState"
      :result="result"
      @navigate="router.push(listLocation($event))"
      @retry="store.listState = 'ready'"
      @create="open = true"
    />
    <CreatePreview
      v-if="open"
      @close="closeModal"
      @registered="showFirstPage"
      @check-list="showFirstPage"
    />
  </div>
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
