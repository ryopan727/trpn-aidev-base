export type ScreenState =
  | 'ready'
  | 'loading'
  | 'empty'
  | 'failed'
  | 'out-of-range'

const titles = [
  'タスク一覧の画面デザインを確認する',
  'APIのレスポンス項目を整理する',
  'モバイル表示のレイアウトを調整する',
  '開発環境の起動手順を更新する',
  'レビューコメントを設計書に反映する',
  '画面の受入条件をまとめる',
  'プロジェクトの初期設定を確認する',
]

export const pageSize = 5
export const tasks = titles.map((title, index) => ({
  id: 'b11d4000-00aa-4000-8000-' + String(index + 1).padStart(12, '0'),
  title,
  status: [1, 3, 6].includes(index)
    ? ('completed' as const)
    : ('pending' as const),
  created_at: new Date(Date.UTC(2026, 10, 29 - index, 1, 30)).toISOString(),
}))
