<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import {
  VAlert,
  VBtn,
  VCard,
  VCardActions,
  VCardText,
  VCardTitle,
  VDialog,
  VIcon,
  VTextarea,
} from 'vuetify/components'
import { mdiClose, mdiClipboardPlusOutline } from '@mdi/js'
import type { CreateResult } from '../api/createTask'
import { titleLength, titleError } from '../model/title'

const props = withDefaults(
  defineProps<{
    submitTask: (title: string) => Promise<CreateResult>
    initialTitle?: string
    initialState?: 'idle' | 'invalid' | 'sending' | 'rejected' | 'unknown'
    initialDiscard?: boolean
  }>(),
  { initialTitle: '', initialState: 'idle', initialDiscard: false },
)
const emit = defineEmits<{
  close: []
  registered: []
  'check-list': []
  invalidate: []
}>()
const title = ref(props.initialTitle)
const touched = ref(props.initialState === 'invalid')
const sending = ref(props.initialState === 'sending')
const rejected = ref(props.initialState === 'rejected')
const uncertain = ref(props.initialState === 'unknown')
const serverTitleError = ref('')
const field = ref<InstanceType<typeof VTextarea>>()
const dialog = ref<'discard' | 'resend' | null>(null)
let settleDialog: ((accepted: boolean) => void) | undefined
let mounted = true
const count = computed(() => titleLength(title.value))
const error = computed(() => titleError(title.value) || serverTitleError.value)

function clearServerError() {
  rejected.value = false
  serverTitleError.value = ''
}

function confirm(kind: 'discard' | 'resend') {
  dialog.value = kind
  return new Promise<boolean>((resolve) => {
    settleDialog = resolve
  })
}
function answer(accepted: boolean) {
  dialog.value = null
  settleDialog?.(accepted)
  settleDialog = undefined
}
async function allowLeave() {
  if (sending.value) return false
  if (title.value && !(await confirm('discard'))) return false
  if (uncertain.value) emit('invalidate')
  title.value = ''
  return true
}
async function closeModal(checkList = false) {
  if (dialog.value || !(await allowLeave())) return
  if (checkList) emit('check-list')
  else emit('close')
}
async function leaveRoute() {
  if (dialog.value || !(await allowLeave())) return false
  emit('close')
  return true
}
onBeforeRouteLeave(leaveRoute)
onBeforeRouteUpdate(leaveRoute)
function beforeUnload(event: BeforeUnloadEvent) {
  if (title.value || sending.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  if (props.initialDiscard) void closeModal()
})
onBeforeUnmount(() => {
  mounted = false
  settleDialog?.(false)
  window.removeEventListener('beforeunload', beforeUnload)
})
async function submit() {
  if (sending.value || dialog.value) return
  touched.value = true
  rejected.value = false
  if (error.value) {
    await nextTick()
    field.value?.focus()
    return
  }
  if (uncertain.value && !(await confirm('resend'))) return
  sending.value = true
  let result: CreateResult
  try {
    result = await props.submitTask(title.value)
  } catch {
    result = { state: 'unknown' }
  }
  if (!mounted) return
  sending.value = false
  if (result.state === 'created') {
    title.value = ''
    uncertain.value = false
    emit('registered')
  } else if (result.state === 'rejected') {
    if (result.field === 'title') {
      serverTitleError.value = 'タイトルを確認してください'
      await nextTick()
      field.value?.focus()
    } else rejected.value = true
  } else uncertain.value = true
}
</script>

<template>
  <VDialog
    :model-value="true"
    persistent
    max-width="700"
    aria-labelledby="create-dialog-title"
    @after-enter="field?.focus()"
    @click:outside="closeModal()"
    @keydown.esc.stop.prevent="dialog ? answer(false) : closeModal()"
  >
    <VCard class="create-content">
      <div class="heading">
        <span class="section-icon"
          ><VIcon :icon="mdiClipboardPlusOutline" size="29"
        /></span>
        <div>
          <h2 id="create-dialog-title">タスクを登録</h2>
          <p>これから取り組む作業を追加します。</p>
        </div>
        <VBtn
          class="close-button"
          icon
          variant="text"
          aria-label="登録を閉じる"
          :disabled="sending"
          @click="closeModal()"
          ><VIcon :icon="mdiClose"
        /></VBtn>
      </div>
      <section class="form-panel" aria-label="タスク登録フォーム">
        <div class="panel-heading">
          <h3>タスクの内容</h3>
          <span class="initial-status">未完了で登録</span>
        </div>
        <form novalidate :aria-busy="sending" @submit.prevent="submit">
          <VAlert
            v-if="uncertain"
            class="message"
            type="warning"
            color="#79570e"
            variant="tonal"
            role="alert"
            title="登録結果を確認できませんでした"
          >
            登録済みの可能性があります。まず一覧で確認してください。もう一度登録すると、同じタスクが重複する場合があります。
          </VAlert>
          <VAlert
            v-if="rejected"
            class="message"
            type="error"
            variant="tonal"
            role="alert"
            >入力内容が受け付けられませんでした。タイトルを確認して、もう一度登録してください。</VAlert
          >
          <label id="task-title-label" class="title-label" for="task-title"
            >タイトル <span>必須</span></label
          >
          <p id="title-help" class="help">
            1〜100文字で入力してください。前後の空白もそのまま保存します。
          </p>
          <VTextarea
            id="task-title"
            ref="field"
            v-model="title"
            aria-label="タイトル"
            aria-required="true"
            aria-describedby="title-help title-count task-title-messages"
            variant="outlined"
            color="primary"
            rows="3"
            auto-grow
            placeholder="例：次回の打ち合わせ資料を準備する"
            :disabled="sending"
            :error-messages="touched && error ? [error] : []"
            @blur="touched = true"
            @update:model-value="clearServerError"
          />
          <div
            id="title-count"
            class="counter"
            :class="{ invalid: count > 100 }"
          >
            {{ count }} / 100文字
          </div>
          <p v-if="sending" class="sending" role="status">
            登録しています。このままお待ちください。
          </p>
          <div class="actions">
            <VBtn
              variant="outlined"
              :disabled="sending"
              @click="closeModal(uncertain)"
              >{{ uncertain ? '一覧で確認' : 'キャンセル' }}</VBtn
            >
            <VBtn
              type="submit"
              color="primary"
              variant="flat"
              :loading="sending"
              :disabled="sending"
              >{{ uncertain ? 'もう一度登録' : '登録する' }}</VBtn
            >
          </div>
        </form>
      </section>
      <VDialog
        :model-value="dialog !== null"
        persistent
        max-width="460"
        aria-labelledby="confirmation-title"
        @keydown.esc.stop.prevent="answer(false)"
      >
        <VCard>
          <VCardTitle id="confirmation-title" class="dialog-title">{{
            dialog === 'resend'
              ? 'もう一度登録しますか？'
              : '入力内容を破棄しますか？'
          }}</VCardTitle>
          <VCardText>{{
            dialog === 'resend'
              ? '前の登録が完了していた場合、同じタスクが重複します。一覧を確認したうえで操作してください。'
              : '入力したタイトルは保存されません。'
          }}</VCardText>
          <VCardActions class="dialog-actions"
            ><VBtn autofocus variant="text" @click="answer(false)">{{
              dialog === 'resend' ? '戻る' : '入力を続ける'
            }}</VBtn
            ><VBtn color="primary" variant="flat" @click="answer(true)">{{
              dialog === 'resend' ? '重複の可能性を理解して登録' : '破棄する'
            }}</VBtn></VCardActions
          >
        </VCard>
      </VDialog>
    </VCard>
  </VDialog>
</template>

<style scoped>
.create-content {
  max-height: 90dvh;
  overflow-y: auto;
  border-radius: 14px;
  color: #203432;
}
.close-button {
  margin-left: auto;
  flex-shrink: 0;
}
.heading {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 24px 24px 20px;
}
.section-icon {
  display: grid;
  place-items: center;
  border-radius: 9px;
  flex: 0 0 46px;
  height: 46px;
  color: #276458;
  background: #dcece4;
}
h2 {
  font-size: clamp(22px, 3vw, 28px);
  line-height: 1.35;
  letter-spacing: 0.02em;
}
.heading p {
  margin-top: 8px;
  font-size: 14px;
  color: #54675f;
}
.form-panel {
  background: #fff;
  border-top: 1px solid #d6dfda;
  overflow: hidden;
}
.panel-heading {
  padding: 22px 28px;
  border-bottom: 1px solid #e2e8e4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
h3 {
  font-size: 16px;
}
.initial-status {
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 12px;
  background: #fbf0d9;
  color: #79570e;
  white-space: nowrap;
}
form {
  padding: 28px;
}
.title-label {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  font-weight: 650;
}
.title-label span {
  color: #8b4635;
  background: #faf0eb;
  font-size: 11px;
  border-radius: 4px;
  padding: 2px 6px;
}
.help {
  margin: 8px 0 18px;
  color: #54675f;
  font-size: 13px;
}
.counter {
  text-align: right;
  color: #54675f;
  font-size: 12px;
}
.counter.invalid {
  color: #b00020;
}
.actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
  border-top: 1px solid #e2e8e4;
  padding-top: 24px;
}
.message {
  margin-bottom: 24px;
  font-size: 14px;
}
.sending {
  color: #426055;
  margin-top: 16px;
  font-size: 14px;
}
.dialog-title {
  white-space: normal;
}
.dialog-actions {
  flex-wrap: wrap;
  padding: 8px 16px 16px;
}
@media (max-width: 650px) {
  .create-content {
    max-height: 90dvh;
  }
  .panel-heading,
  form {
    padding: 20px 16px;
  }
  .heading {
    padding: 20px 16px;
    gap: 10px;
  }
  .actions > * {
    flex: 1;
  }
}
</style>
