<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTaskListStore } from '../model/listStore'
import { taskLocation } from '../model/location'
import TaskListView from './TaskListView.vue'

const route = useRoute()
const router = useRouter()
const store = useTaskListStore()
const page = computed(() => Number(route.query.page ?? 1))
const entry = computed(() => store.pages[page.value])
const result = computed(() =>
  entry.value?.state === 'ready' ? entry.value.result : undefined,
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
  <TaskListView
    :page="page"
    :state="entry?.state ?? 'loading'"
    :result="result"
    @navigate="router.push(taskLocation($event))"
    @retry="store.load(page, true)"
  />
</template>
