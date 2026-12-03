export type Task = {
  id: string
  title: string
  status: 'pending' | 'completed'
  created_at: string
}
export type TaskList = {
  items: Task[]
  page: number
  page_size: number
  total: number
}

export async function listTasks(page: number): Promise<TaskList> {
  const query = new URLSearchParams({ page: String(page), page_size: '5' })
  const response = await fetch('/api/v1/tasks?' + query, {
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error('タスクを取得できませんでした')
  return response.json()
}
