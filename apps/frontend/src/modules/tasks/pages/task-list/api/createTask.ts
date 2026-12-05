import type { Task } from './listTasks'

export type CreateResult =
  | { state: 'created'; task: Task }
  | { state: 'rejected'; field: 'title' | 'form' }
  | { state: 'unknown' }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function isCreatedTask(value: unknown, title: string): value is Task {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.id,
    ) &&
    value.title === title &&
    value.status === 'pending' &&
    typeof value.created_at === 'string' &&
    Number.isFinite(Date.parse(value.created_at))
  )
}

export async function createTask(title: string): Promise<CreateResult> {
  try {
    const response = await fetch('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    })
    const body: unknown = await response.json().catch(() => null)
    if (response.status === 400) {
      const error = record(body) && record(body.error) ? body.error : undefined
      if (!error || typeof error.code !== 'string') return { state: 'unknown' }
      const titleError =
        error?.code === 'INVALID_TASK_TITLE' ||
        (error?.code === 'VALIDATION_ERROR' &&
          Array.isArray(error.details) &&
          error.details.some(
            (detail) =>
              record(detail) &&
              Array.isArray(detail.location) &&
              detail.location[0] === 'body' &&
              detail.location[1] === 'title',
          ))
      return { state: 'rejected', field: titleError ? 'title' : 'form' }
    }
    if (response.status === 201 && isCreatedTask(body, title)) {
      return { state: 'created', task: body }
    }
  } catch {
    // A lost response cannot establish whether the server committed the write.
  }
  return { state: 'unknown' }
}
