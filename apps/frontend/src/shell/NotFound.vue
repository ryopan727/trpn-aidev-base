<template>
  <main class="not-found">
    <h1>ページが見つかりません</h1>
    <RouterLink :to="{ name: 'tasks-list' }">タスク一覧へ戻る</RouterLink>
  </main>
</template>

<style scoped>
.not-found {
  padding: 48px 24px;
}
</style>
