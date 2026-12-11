/** An effective public name can already be the handle. Show a second line only when it adds information. */
export function secondaryHandle(member: { displayName: string; handle: string }): string | undefined {
  const handle = member.handle.replace(/^@/, '')
  if (!handle || member.displayName.trim().toLowerCase() === '@' + handle.toLowerCase()) return undefined
  return '@' + handle
}

export function avatarInitials(name: string): string {
  const value = name.trim()
  if (value.startsWith('@')) return value.slice(1, 3).toUpperCase() || '?'
  return value.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || '?'
}
