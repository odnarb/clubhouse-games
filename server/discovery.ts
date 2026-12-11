import type { Filter, Reader, Query } from "./store";

/** Apply the result limit after visibility checks. Timestamps can tie across pages. */
export async function visibleRecent<T extends { id: string; updatedAt: string }>(
  reader: Reader,
  collection: string,
  filters: Filter[],
  limit: number,
  visible: (doc: T) => Promise<boolean>,
  direction: "desc" | "asc" = "desc",
): Promise<T[]> {
  const results: T[] = [];
  let afterSort: Query["afterSort"];
  const pageSize = 100;
  for (;;) {
    const page = await reader.list<T>(collection, {
      filters,
      orderBy: "updatedAt",
      direction,
      limit: pageSize,
      afterSort,
    });
    for (const doc of page) {
      if (await visible(doc)) results.push(doc);
      if (results.length === limit) return results;
    }
    if (page.length < pageSize) return results;
    const last = page[page.length - 1];
    afterSort = { value: last.updatedAt, id: last.id };
  }
}
