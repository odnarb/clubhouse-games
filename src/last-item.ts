// Android 12 shipped with WebView 91, before Array.prototype.at.
export function lastItem<T>(items: readonly T[] | undefined): T | undefined {
  return items?.[items.length - 1];
}
