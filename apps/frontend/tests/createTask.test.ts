import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTask } from '../src/modules/tasks/pages/task-list/api/createTask'
import {
  titleError,
  titleLength,
} from '../src/modules/tasks/pages/task-list/model/title'
const task = {
  id: '9ae7049c-1070-4c9e-a07b-33e3094176e5',
  title: '  😀仕事  ',
  status: 'pending',
  created_at: '2026-12-05T03:00:00Z',
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('TASK-AC-015: title contract', () => {
  it.each(['', ' ', '\t\n', '\u3000', '\u0085', '\u001c', '\u00a0\u2003'])(
    'rejects empty or whitespace-only %j',
    (value) => {
      expect(titleError(value)).not.toBe('')
    },
  )
  it('counts code points and accepts edge lengths without trimming', () => {
    expect(titleError('a')).toBe('')
    expect(titleLength('😀'.repeat(100))).toBe(100)
    expect(titleError('😀'.repeat(100))).toBe('')
    expect(titleError('😀'.repeat(101))).not.toBe('')
    expect(titleError(task.title)).toBe('')
    // FEFF is not Python whitespace; a JS trim() check would reject it incorrectly.
    expect(titleError('\ufeff')).toBe('')
  })
})
describe('TASK-AC-016: creation outcomes', () => {
  it('sends the exact title once and validates the 201 result', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(task), { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    expect(await createTask(task.title)).toEqual({ state: 'created', task })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/tasks',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ title: task.title }),
        redirect: 'error',
      }),
    )
  })
  it.each([
    [{ error: { code: 'INVALID_TASK_TITLE' } }, 'title'],
    [
      {
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ location: ['body', 'title'] }],
        },
      },
      'title',
    ],
    [
      {
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ location: ['query', 'extra'] }],
        },
      },
      'form',
    ],
    [
      { error: { code: 'INVALID_JSON', message: 'private internal details' } },
      'form',
    ],
  ])(
    'maps a rejected input to a local error without exposing the server message',
    async (body, field) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify(body), { status: 400 }),
          ),
      )
      expect(await createTask(task.title)).toEqual({ state: 'rejected', field })
    },
  )
  it.each([
    [500, { error: { code: 'INTERNAL_ERROR' } }],
    [200, task],
    [201, {}],
    [201, { ...task, title: 'changed' }],
    [201, { ...task, status: 'completed' }],
    [201, { ...task, created_at: 'invalid' }],
    [201, { ...task, id: 'invalid' }],
    [400, null],
  ])('treats %i / %j as unknown and never retries', async (status, body) => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', fetch)
    expect(await createTask(task.title)).toEqual({ state: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('treats network and body-read errors as unknown', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(new Response('broken json', { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    expect(await createTask(task.title)).toEqual({ state: 'unknown' })
    expect(await createTask(task.title)).toEqual({ state: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('bounds the request including body reads to 15 seconds', async () => {
    const controller = new AbortController()
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(controller.signal)
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url, options) =>
          new Promise((_resolve, reject) =>
            options.signal.addEventListener('abort', () =>
              reject(new DOMException('Timed out', 'TimeoutError')),
            ),
          ),
      ),
    )
    const pending = createTask(task.title)
    controller.abort()
    expect(await pending).toEqual({ state: 'unknown' })
    expect(timeout).toHaveBeenCalledWith(15000)
  })
})
