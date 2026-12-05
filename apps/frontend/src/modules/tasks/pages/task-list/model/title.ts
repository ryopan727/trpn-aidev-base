// Match Python str.strip(), used by the existing task domain rule.
const whitespaceOnly =
  /^[\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/u
export function titleLength(title: string) {
  return Array.from(title).length
}
export function titleError(title: string) {
  if (!title) return 'タイトルを入力してください'
  if (whitespaceOnly.test(title)) return '空白以外の文字を入力してください'
  if (titleLength(title) > 100) return 'タイトルは100文字以内で入力してください'
  return ''
}
