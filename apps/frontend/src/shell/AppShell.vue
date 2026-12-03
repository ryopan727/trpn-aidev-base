<script setup lang="ts">
import { VApp, VIcon } from 'vuetify/components'
import { mdiLayersTripleOutline } from '@mdi/js'
</script>

<template>
  <VApp class="workspace">
    <header class="topbar">
      <div class="bar-inner">
        <RouterLink class="brand" :to="{ name: 'tasks-list' }" aria-label="タスク一覧へ">
          <span class="brand-mark"
            ><VIcon :icon="mdiLayersTripleOutline" size="21" /></span
          >TRPN
        </RouterLink>
        <span class="divider"></span
        ><span class="workspace-name">ワークスペース</span>
      </div>
    </header>

    <slot />
  </VApp>
</template>

<style scoped>
.workspace {
  color: #203432;
  font-family: system-ui, 'Hiragino Sans', 'Yu Gothic', sans-serif;
}
.topbar {
  background: #183c38;
  color: white;
}
.bar-inner {
  width: min(100% - 48px, 1080px);
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 18px;
  min-height: 64px;
}
.brand {
  color: inherit;
  text-decoration: none;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 20px;
  font-weight: 750;
  letter-spacing: 0.06em;
}
.brand-mark {
  display: grid;
  place-items: center;
  border-radius: 9px;
}
.brand-mark {
  background: #d7ede5;
  color: #16564d;
  width: 32px;
  height: 32px;
}
.divider {
  width: 1px;
  height: 19px;
  background: #52706a;
}
.workspace-name {
  color: #deebe8;
  font-size: 13px;
}
@media (max-width: 650px) {
  .bar-inner {
    width: calc(100% - 32px);
  }
}
</style>
