<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { VBtn, VIcon, VProgressLinear } from 'vuetify/components'
import {
  mdiCheck,
  mdiChevronLeft,
  mdiChevronRight,
  mdiCircleSmall,
  mdiClipboardListOutline,
  mdiInboxOutline,
  mdiRefresh,
  mdiAlertCircleOutline,
} from '@mdi/js'
import type { TaskList } from '../api/listTasks'

const props = defineProps<{
  page: number
  state: 'ready' | 'loading' | 'failed'
  result?: TaskList
}>()
const emit = defineEmits<{ navigate: [page: number]; retry: []; create: [] }>()
const rows = computed(() => props.result?.items ?? [])
const total = computed(() => props.result?.total ?? 0)
const start = computed(
  () =>
    ((props.result?.page ?? props.page) - 1) * (props.result?.page_size ?? 5),
)
const pageCount = computed(() =>
  Math.ceil(total.value / (props.result?.page_size ?? 5)),
)
const state = computed(() => {
  if (props.state !== 'ready') return props.state
  if (total.value === 0) return 'empty'
  return rows.value.length ? 'ready' : 'out-of-range'
})
const rangeSummary = ref<HTMLElement>()
watch([() => props.page, state], async () => {
  if (state.value === 'ready') {
    await nextTick()
    rangeSummary.value?.focus()
  }
})
const dateFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
</script>

<template>
  <main class="content">
    <div class="page-heading">
      <span class="section-icon"
        ><VIcon :icon="mdiClipboardListOutline" size="29"
      /></span>
      <h1>タスク一覧</h1>
      <VBtn
        class="create-button"
        color="primary"
        variant="flat"
        @click="emit('create')"
        >タスクを登録</VBtn
      >
    </div>

    <section class="panel" aria-label="タスク一覧の内容">
      <div class="panel-head">
        <h2>すべてのタスク</h2>
        <span
          v-if="['ready', 'out-of-range', 'empty'].includes(state)"
          class="count"
        >
          {{ total }} 件
        </span>
        <span v-if="state === 'ready'" class="order">作成日時の新しい順</span>
      </div>

      <template v-if="state === 'ready'">
        <table>
          <thead>
            <tr>
              <th scope="col">タスク名</th>
              <th scope="col">状態</th>
              <th scope="col" class="desktop-date">作成日時（日本時間）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td>
                <span class="task-title">{{ row.title }}</span
                ><time class="mobile-date" :datetime="row.created_at"
                  >{{ dateFormat.format(new Date(row.created_at)) }} JST</time
                >
              </td>
              <td>
                <span
                  class="status"
                  :class="{ done: row.status === 'completed' }"
                  ><VIcon
                    size="15"
                    :icon="
                      row.status === 'completed' ? mdiCheck : mdiCircleSmall
                    "
                  />{{ row.status === 'completed' ? '完了' : '未完了' }}</span
                >
              </td>
              <td class="desktop-date">
                <time :datetime="row.created_at">{{
                  dateFormat.format(new Date(row.created_at))
                }}</time>
              </td>
            </tr>
          </tbody>
        </table>
        <footer>
          <span ref="rangeSummary" tabindex="-1"
            >{{ total }} 件中
            <strong>{{ start + 1 }}–{{ start + rows.length }}</strong> 件</span
          >
          <nav aria-label="ページ移動">
            <VBtn
              icon
              variant="outlined"
              size="small"
              aria-label="前のページ"
              :disabled="page === 1"
              @click="emit('navigate', page - 1)"
              ><VIcon :icon="mdiChevronLeft"
            /></VBtn>
            <span>{{ page }} / {{ pageCount }}</span>
            <VBtn
              icon
              variant="outlined"
              size="small"
              aria-label="次のページ"
              :disabled="page === pageCount"
              @click="emit('navigate', page + 1)"
              ><VIcon :icon="mdiChevronRight"
            /></VBtn>
          </nav>
        </footer>
      </template>

      <div
        v-else
        class="state-view"
        :role="state === 'failed' ? 'alert' : 'status'"
      >
        <template v-if="state === 'loading'">
          <p>タスクを読み込んでいます</p>
          <VProgressLinear
            class="progress"
            indeterminate
            rounded
            color="primary"
            aria-label="読込中"
          />
        </template>
        <template v-else-if="state === 'failed'">
          <VIcon :icon="mdiAlertCircleOutline" size="34" color="#995128" />
          <p>タスクを取得できませんでした</p>
          <VBtn
            color="primary"
            variant="flat"
            :prepend-icon="mdiRefresh"
            @click="emit('retry')"
            >再試行</VBtn
          >
        </template>
        <template v-else>
          <VIcon :icon="mdiInboxOutline" size="34" />
          <p>
            {{
              state === 'empty'
                ? 'タスクはまだありません'
                : 'このページにはタスクがありません'
            }}
          </p>
          <VBtn
            v-if="state === 'out-of-range'"
            color="primary"
            variant="flat"
            @click="emit('navigate', 1)"
            >先頭ページへ戻る</VBtn
          >
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
.content {
  width: min(100% - 48px, 1080px);
  margin: 0 auto;
}
.section-icon {
  display: grid;
  place-items: center;
  border-radius: 9px;
}

.bar-inner,
.content {
  width: min(100% - 48px, 1080px);
  margin: 0 auto;
}
.content {
  padding: 58px 0;
}
.page-heading,
.panel-head,
footer,
nav {
  display: flex;
  align-items: center;
}
.create-button {
  margin-left: auto;
}
.page-heading {
  flex-wrap: wrap;
  gap: 15px;
  margin-bottom: 30px;
}
.section-icon {
  width: 46px;
  height: 46px;
  color: #276458;
  background: #dcece4;
}
h1 {
  font-size: clamp(25px, 3vw, 34px);
  letter-spacing: 0.02em;
  line-height: 1.35;
}
.panel {
  overflow: hidden;
  background: #fff;
  border: 1px solid #d6dfda;
  border-radius: 14px;
  box-shadow: 0 3px 12px #193d3310;
}
.panel-head {
  gap: 10px;
  padding: 22px 26px;
}
h2 {
  font-size: 16px;
}
.count {
  padding: 2px 9px;
  border-radius: 12px;
  background: #eef3f0;
  color: #426055;
  font-size: 12px;
}
.order {
  margin-left: auto;
  font-size: 12px;
  color: #54675f;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}
th,
td {
  padding: 16px 14px;
  border-top: 1px solid #e2e8e4;
}
th:first-child,
td:first-child {
  padding-left: 26px;
}
th {
  background: #f5f8f6;
  font-size: 12px;
  color: #52685d;
  font-weight: 600;
}
td {
  font-size: 14px;
}
td:first-child {
  width: 55%;
}
.task-title {
  font-weight: 550;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
time,
footer {
  font-variant-numeric: tabular-nums;
  color: #506059;
}
time {
  font-size: 13px;
  white-space: nowrap;
}
.mobile-date {
  display: none;
}
.status {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  padding: 3px 10px 3px 6px;
  border-radius: 20px;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  background: #fbf0d9;
  color: #79570e;
}
.done {
  background: #e0f0e7;
  color: #256246;
}
footer {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 16px 26px;
  border-top: 1px solid #dfe7e1;
  font-size: 13px;
}
nav {
  gap: 14px;
}
nav .v-btn {
  border-color: #b9cac0;
  border-radius: 8px;
}
.state-view {
  min-height: 285px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: center;
  justify-content: center;
  text-align: center;
  border-top: 1px solid #e2e8e4;
  padding: 24px;
  color: #485f54;
}
.state-view p {
  font-weight: 600;
}
.progress {
  max-width: 140px;
}
@media (max-width: 650px) {
  .content {
    width: calc(100% - 32px);
  }
  .content {
    padding: 32px 0;
  }
  .page-heading {
    margin-bottom: 22px;
  }
  .panel-head,
  footer {
    padding: 16px;
  }
  .panel-head {
    flex-wrap: wrap;
  }
  .order {
    font-size: 11px;
  }
  th,
  td {
    padding: 13px 12px 13px 4px;
  }
  td:first-child,
  th:first-child {
    padding-left: 16px;
  }
  td:first-child {
    width: auto;
  }
  .desktop-date {
    display: none;
  }
  .mobile-date {
    display: block;
    font-size: 11px;
    margin-top: 4px;
  }
  nav {
    gap: 8px;
  }
}
</style>
