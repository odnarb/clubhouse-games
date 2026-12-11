/** Use the club member's first name, or their handle when no name is public. */
export function defaultTableName(handle: string, displayName = '') {
  const nickname = handle.trim().replace(/^@/, '')
  if (!nickname) return 'My table'
  const first = displayName.trim().split(/\s+/)[0]
  const owner = first && !first.startsWith('@') && first.length <= 20 ? first : nickname
  return `${owner.slice(0, 20)}'s table`
}
