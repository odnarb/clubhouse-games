/** Only seats still waiting for an opponent or playing belong in My tables. */
export function isActiveTable(table: { status: string }) {
  return table.status === 'waiting' || table.status === 'playing'
}
