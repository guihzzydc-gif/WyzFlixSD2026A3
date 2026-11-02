export function getCatalogWindow(count: number, width: number, viewportWidth: number, viewportHeight: number, scrollTop: number) {
  const columns = viewportWidth >= 1024 ? 6 : viewportWidth >= 768 ? 5 : viewportWidth >= 640 ? 4 : viewportWidth >= 480 ? 3 : 2;
  const gap = viewportWidth >= 768 ? 24 : viewportWidth >= 640 ? 16 : 12;
  const rowHeight = Math.max(1, (width - gap * (columns - 1)) / columns) * 1.5 + gap;
  const rows = Math.ceil(count / columns);
  const start = Math.min(rows, Math.max(0, Math.floor(scrollTop / rowHeight) - 2));
  const end = Math.min(rows, Math.max(start, Math.ceil((scrollTop + viewportHeight) / rowHeight) + 2));
  return { columns, gap, rowHeight, start, end, height: Math.max(0, rows * rowHeight - gap) };
}
